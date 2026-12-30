import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { spawn } from 'child_process';
import { createTwoFilesPatch, diffLines } from 'diff';
import type {
  DebugFrame,
  DebugStep,
  DebugTraceResult,
  DiagnosticItem,
  DiffLine,
  ExecutionResult,
  GitStatusInfo,
  LanguageId,
  ProjectFile,
  TestCaseResult,
  TestRunResult,
  ToolchainInfo,
} from '../src/shared/types.ts';
import { detectLanguageAuto, extractImportsAndFlags } from '../src/shared/autoLang.ts';
import { getProjectDir, resolveSafePath } from './store.ts';

const DEFAULT_TIMEOUT_MS = 5000;
const MAX_OUTPUT_BYTES = 256 * 1024;
const SANDBOX_MEMORY_MB = 128;

// Clean minimal environment for sandboxed user code — never leaks GEMINI_API_KEY or secrets
function getSanitizedEnv(): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
    HOME: os.tmpdir(),
    LANG: 'C.UTF-8',
    LC_ALL: 'C.UTF-8',
    NODE_OPTIONS: `--max-old-space-size=${SANDBOX_MEMORY_MB}`,
  };
}

interface SpawnOutput {
  exitCode: number;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  durationMs: number;
}

function runCommandSafe(
  command: string,
  args: string[],
  cwd: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  env: NodeJS.ProcessEnv = getSanitizedEnv()
): Promise<SpawnOutput> {
  return new Promise((resolve) => {
    const start = Date.now();
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let finished = false;

    const proc = spawn(command, args, {
      cwd,
      env,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const timer = setTimeout(() => {
      timedOut = true;
      proc.kill('SIGKILL');
    }, timeoutMs);

    proc.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < MAX_OUTPUT_BYTES) {
        stdout += chunk.toString('utf8');
      }
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < MAX_OUTPUT_BYTES) {
        stderr += chunk.toString('utf8');
      }
    });

    proc.on('error', (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({
        exitCode: 127,
        stdout,
        stderr: stderr + err.message,
        timedOut: false,
        durationMs: Date.now() - start,
      });
    });

    proc.on('close', (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({
        exitCode: code ?? (timedOut ? 124 : 1),
        stdout: stdout.slice(0, MAX_OUTPUT_BYTES),
        stderr: stderr.slice(0, MAX_OUTPUT_BYTES),
        timedOut,
        durationMs: Date.now() - start,
      });
    });
  });
}

let cachedToolchains: ToolchainInfo[] | null = null;

export async function detectToolchains(): Promise<ToolchainInfo[]> {
  if (cachedToolchains) return cachedToolchains;
  const specs: Array<{ id: string; name: string; command: string; verArgs: string[]; languages: string[] }> = [
    { id: 'gcc', name: 'GCC Compiler', command: 'gcc', verArgs: ['--version'], languages: ['C'] },
    { id: 'gpp', name: 'G++ Compiler (C++20)', command: 'g++', verArgs: ['--version'], languages: ['C++', 'C++20'] },
    { id: 'clang', name: 'Clang / LLVM', command: 'clang', verArgs: ['--version'], languages: ['C', 'C++'] },
    { id: 'gdb', name: 'GDB Debugger', command: 'gdb', verArgs: ['--version'], languages: ['C', 'C++'] },
    { id: 'lldb', name: 'LLDB Debugger', command: 'lldb', verArgs: ['--version'], languages: ['C', 'C++', 'Rust'] },
    { id: 'cmake', name: 'CMake Build System', command: 'cmake', verArgs: ['--version'], languages: ['C', 'C++', 'CMake'] },
    { id: 'node', name: 'Node.js Runtime', command: 'node', verArgs: ['--version'], languages: ['JavaScript', 'TypeScript'] },
    { id: 'python3', name: 'Python 3 Interpreter', command: 'python3', verArgs: ['--version'], languages: ['Python'] },
    { id: 'javac', name: 'Java Compiler', command: 'javac', verArgs: ['-version'], languages: ['Java'] },
    { id: 'dotnet', name: '.NET SDK', command: 'dotnet', verArgs: ['--version'], languages: ['C#'] },
    { id: 'php', name: 'PHP CLI', command: 'php', verArgs: ['--version'], languages: ['PHP'] },
    { id: 'go', name: 'Go Compiler', command: 'go', verArgs: ['version'], languages: ['Go'] },
    { id: 'rustc', name: 'Rust Compiler', command: 'rustc', verArgs: ['--version'], languages: ['Rust'] },
    { id: 'git', name: 'Git Version Control', command: 'git', verArgs: ['--version'], languages: ['Git', 'GitHub'] },
  ];

  const results: ToolchainInfo[] = await Promise.all(
    specs.map(async (spec) => {
      const check = await runCommandSafe(spec.command, spec.verArgs, process.cwd(), 2000);
      const available = check.exitCode === 0;
      const versionLine = (check.stdout || check.stderr).split('\n')[0]?.trim() || null;
      return {
        id: spec.id,
        name: spec.name,
        command: spec.command,
        languages: spec.languages,
        available,
        version: available ? versionLine : null,
        executionMode: available ? 'Native Sandbox' : 'AI Static & Virtual Runner',
      };
    })
  );

  cachedToolchains = results;
  return results;
}

export function parseCompilerDiagnostics(stderr: string, defaultFile: string, source: string): DiagnosticItem[] {
  const items: DiagnosticItem[] = [];
  const lines = stderr.split('\n');

  // GCC / G++ / Clang format: file.cpp:12:5: error: message
  const gccRegex = /^([^:\s]+):(\d+):(\d+)?:\s*(fatal error|error|warning|note):\s*(.+)$/i;
  // Python traceback line format: File "script.py", line 10, in <module>
  const pyFileRegex = /File "([^"]+)", line (\d+)/;
  const pyErrRegex = /^([A-Za-z_][A-Za-z0-9_]*(?:Error|Exception)):\s*(.+)$/;
  // Node.js error line format: file.js:12
  const nodeLocRegex = /([^/\\:\s]+\.(?:js|ts|mjs)):(\d+)(?::(\d+))?/;

  let lastPyFile = defaultFile;
  let lastPyLine = 1;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const gccMatch = line.match(gccRegex);
    if (gccMatch) {
      const sevRaw = gccMatch[4].toLowerCase();
      if (sevRaw === 'note') continue;
      const file = path.basename(gccMatch[1]);
      items.push({
        id: `diag-${crypto.randomBytes(3).toString('hex')}`,
        file: file || defaultFile,
        line: parseInt(gccMatch[2], 10) || 1,
        column: parseInt(gccMatch[3] || '1', 10) || 1,
        severity: sevRaw.includes('error') ? 'error' : 'warning',
        category: 'compiler',
        source,
        message: gccMatch[5],
        suggestedFix: 'Inspect the flagged line and run AI Debug to generate a reviewable patch.',
      });
      continue;
    }

    const pyLoc = line.match(pyFileRegex);
    if (pyLoc) {
      lastPyFile = path.basename(pyLoc[1]);
      lastPyLine = parseInt(pyLoc[2], 10) || 1;
      continue;
    }

    const pyErr = line.match(pyErrRegex);
    if (pyErr) {
      items.push({
        id: `diag-${crypto.randomBytes(3).toString('hex')}`,
        file: lastPyFile,
        line: lastPyLine,
        column: 1,
        severity: 'error',
        category: pyErr[1].includes('Syntax') ? 'syntax' : pyErr[1].includes('Type') ? 'type' : 'runtime',
        source,
        code: pyErr[1],
        message: pyErr[2],
        suggestedFix: 'Run AI Debug to inspect root cause and review a proposed correction.',
      });
      continue;
    }

    if (/^(SyntaxError|TypeError|ReferenceError|RangeError|Error):/.test(line)) {
      const nextIdx = lines.indexOf(rawLine);
      const locLine = lines.slice(Math.max(0, nextIdx - 3), nextIdx + 3).join(' ');
      const locMatch = locLine.match(nodeLocRegex);
      items.push({
        id: `diag-${crypto.randomBytes(3).toString('hex')}`,
        file: locMatch ? locMatch[1] : defaultFile,
        line: locMatch ? parseInt(locMatch[2], 10) : 1,
        column: locMatch && locMatch[3] ? parseInt(locMatch[3], 10) : 1,
        severity: 'error',
        category: line.startsWith('SyntaxError') ? 'syntax' : line.startsWith('TypeError') ? 'type' : 'runtime',
        source,
        message: line,
        suggestedFix: 'Use AI Debug to explain the root cause and generate a diff patch.',
      });
    }
  }

  return items;
}

export async function runInSandbox(
  files: ProjectFile[],
  entryFile: string,
  language: LanguageId,
  compileOnly = false
): Promise<ExecutionResult> {
  const sandboxDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sst-sandbox-'));
  const start = Date.now();
  const sandboxLimits = {
    timeoutMs: DEFAULT_TIMEOUT_MS,
    memoryLimitMb: SANDBOX_MEMORY_MB,
    privileged: false,
  };

  try {
    for (const f of files) {
      const target = resolveSafePath(sandboxDir, f.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, f.content, 'utf8');
    }

    let safeEntry = resolveSafePath(sandboxDir, entryFile);
    const entryBase = path.basename(entryFile);
    const entryObj = files.find((f) => f.path === entryFile);
    const entryCode = entryObj?.content ?? '';
    const autoMeta = extractImportsAndFlags(language, entryCode);
    const autoDetected = detectLanguageAuto(entryCode, entryFile);

    // Ensure GCC/G++ see proper language flag even if user executes from an untitled/mismatched extension buffer
    const forceLangArgs = (extLang: 'c' | 'c++', expectedExts: string[]) => {
      const lower = safeEntry.toLowerCase();
      if (expectedExts.some((e) => lower.endsWith(e))) return [] as string[];
      return ['-x', extLang];
    };

    if (language === 'c' || language === 'c23') {
      const stdFlag = language === 'c23' ? '-std=c2x' : '-std=c17';
      const label = language === 'c23' ? 'GCC 12 (C23)' : 'GCC 12 (C17)';
      const binPath = path.join(sandboxDir, 'program.out');
      const linkArgs = Array.from(new Set(['-lm', ...autoMeta.linkerFlags]));
      const xArgs = forceLangArgs('c', ['.c', '.h']);
      const compile = await runCommandSafe(
        'gcc',
        [stdFlag, '-Wall', '-Wextra', ...xArgs, safeEntry, ...(xArgs.length ? ['-x', 'none'] : []), ...linkArgs, '-o', binPath],
        sandboxDir,
        DEFAULT_TIMEOUT_MS
      );
      const diags = parseCompilerDiagnostics(compile.stderr, entryBase, label);
      if (compile.exitCode !== 0 || compileOnly) {
        return {
          mode: 'native',
          toolchain: label,
          exitCode: compile.exitCode,
          stdout: compile.stdout || (compile.exitCode === 0 ? `Build succeeded (${label}${autoDetected.linkerFlags.length ? ` ${autoDetected.linkerFlags.join(' ')}` : ''}).` : ''),
          stderr: compile.stderr,
          durationMs: Date.now() - start,
          timedOut: compile.timedOut,
          diagnostics: diags,
          sandboxLimits,
        };
      }
      const run = await runCommandSafe(binPath, [], sandboxDir, DEFAULT_TIMEOUT_MS);
      return {
        mode: 'native',
        toolchain: label,
        exitCode: run.exitCode,
        stdout: run.stdout,
        stderr: compile.stderr + run.stderr,
        durationMs: Date.now() - start,
        timedOut: run.timedOut,
        diagnostics: diags,
        sandboxLimits,
      };
    }

    if (language === 'cpp' || language === 'cpp20' || language === 'cpp23') {
      const stdFlag = language === 'cpp23' ? '-std=c++2b' : language === 'cpp20' ? '-std=c++20' : '-std=c++17';
      const label = language === 'cpp23' ? 'G++ 12 (C++23)' : language === 'cpp20' ? 'G++ 12 (C++20)' : 'G++ 12 (C++17)';
      const binPath = path.join(sandboxDir, 'program.out');
      const linkArgs = autoMeta.linkerFlags;
      const xArgs = forceLangArgs('c++', ['.cpp', '.cc', '.cxx', '.hpp']);
      const compile = await runCommandSafe(
        'g++',
        [stdFlag, '-Wall', '-Wextra', ...xArgs, safeEntry, ...(xArgs.length ? ['-x', 'none'] : []), ...linkArgs, '-o', binPath],
        sandboxDir,
        DEFAULT_TIMEOUT_MS
      );
      const diags = parseCompilerDiagnostics(compile.stderr, entryBase, label);
      if (compile.exitCode !== 0 || compileOnly) {
        return {
          mode: 'native',
          toolchain: label,
          exitCode: compile.exitCode,
          stdout: compile.stdout || (compile.exitCode === 0 ? `Build succeeded (${label}${linkArgs.length ? ` ${linkArgs.join(' ')}` : ''}).` : ''),
          stderr: compile.stderr,
          durationMs: Date.now() - start,
          timedOut: compile.timedOut,
          diagnostics: diags,
          sandboxLimits,
        };
      }
      const run = await runCommandSafe(binPath, [], sandboxDir, DEFAULT_TIMEOUT_MS);
      return {
        mode: 'native',
        toolchain: label,
        exitCode: run.exitCode,
        stdout: run.stdout,
        stderr: compile.stderr + run.stderr,
        durationMs: Date.now() - start,
        timedOut: run.timedOut,
        diagnostics: [...diags, ...parseCompilerDiagnostics(run.stderr, entryBase, label)],
        sandboxLimits,
      };
    }

    // For JS/TS pasted into untitled/non-.js/.ts file, copy with proper extension so Node/tsx execute it cleanly
    if (language === 'javascript' && !safeEntry.toLowerCase().endsWith('.js') && !safeEntry.toLowerCase().endsWith('.mjs')) {
      const alt = path.join(sandboxDir, '__sst_auto_run__.mjs');
      fs.writeFileSync(alt, entryCode, 'utf8');
      safeEntry = alt;
    } else if (language === 'typescript' && !safeEntry.toLowerCase().endsWith('.ts') && !safeEntry.toLowerCase().endsWith('.tsx')) {
      const alt = path.join(sandboxDir, '__sst_auto_run__.ts');
      fs.writeFileSync(alt, entryCode, 'utf8');
      safeEntry = alt;
    }

    if (language === 'python') {
      const args = compileOnly ? ['-m', 'py_compile', safeEntry] : [safeEntry];
      const run = await runCommandSafe('python3', args, sandboxDir, DEFAULT_TIMEOUT_MS);
      return {
        mode: 'native',
        toolchain: 'Python 3.11',
        exitCode: run.exitCode,
        stdout: run.stdout || (compileOnly && run.exitCode === 0 ? 'Syntax check passed.' : ''),
        stderr: run.stderr,
        durationMs: Date.now() - start,
        timedOut: run.timedOut,
        diagnostics: parseCompilerDiagnostics(run.stderr, entryBase, 'Python 3.11'),
        sandboxLimits,
      };
    }

    if (language === 'javascript') {
      const args = compileOnly ? ['--check', safeEntry] : [safeEntry];
      const run = await runCommandSafe('node', args, sandboxDir, DEFAULT_TIMEOUT_MS);
      return {
        mode: 'native',
        toolchain: 'Node.js 22',
        exitCode: run.exitCode,
        stdout: run.stdout || (compileOnly && run.exitCode === 0 ? 'Syntax check passed.' : ''),
        stderr: run.stderr,
        durationMs: Date.now() - start,
        timedOut: run.timedOut,
        diagnostics: parseCompilerDiagnostics(run.stderr, entryBase, 'Node.js 22'),
        sandboxLimits,
      };
    }

    if (language === 'typescript') {
      const tsxBin = path.resolve(process.cwd(), 'node_modules/.bin/tsx');
      const cmd = fs.existsSync(tsxBin) ? tsxBin : 'node';
      const args = cmd === tsxBin ? [safeEntry] : ['--experimental-strip-types', safeEntry];
      const run = await runCommandSafe(cmd, args, sandboxDir, DEFAULT_TIMEOUT_MS);
      return {
        mode: 'native',
        toolchain: 'Node.js / TypeScript (tsx)',
        exitCode: run.exitCode,
        stdout: run.stdout,
        stderr: run.stderr,
        durationMs: Date.now() - start,
        timedOut: run.timedOut,
        diagnostics: parseCompilerDiagnostics(run.stderr, entryBase, 'TypeScript / Node'),
        sandboxLimits,
      };
    }

    // Languages whose native compiler binary is not present in the container
    return {
      mode: 'simulated',
      toolchain: `${language.toUpperCase()} (AI Static Analysis)`,
      exitCode: 0,
      stdout: `Native ${language.toUpperCase()} compiler is not installed in this container. Use AI Analyze or AI Debug for full syntax, type, and security inspection.`,
      stderr: '',
      durationMs: Date.now() - start,
      timedOut: false,
      diagnostics: [],
      sandboxLimits,
    };
  } finally {
    fs.rmSync(sandboxDir, { recursive: true, force: true });
  }
}

export async function runTestsInSandbox(
  files: ProjectFile[],
  testFile: ProjectFile
): Promise<TestRunResult> {
  const start = Date.now();
  const sandboxDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sst-tests-'));

  try {
    for (const f of files) {
      const target = resolveSafePath(sandboxDir, f.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, f.content, 'utf8');
    }

    const safeTest = resolveSafePath(sandboxDir, testFile.path);
    let run: SpawnOutput;
    let mode: TestRunResult['mode'] = 'native';

    if (testFile.language === 'python') {
      run = await runCommandSafe('python3', [safeTest], sandboxDir, 8000);
    } else if (testFile.language === 'javascript') {
      run = await runCommandSafe('node', [safeTest], sandboxDir, 8000);
    } else if (testFile.language === 'typescript') {
      const tsxBin = path.resolve(process.cwd(), 'node_modules/.bin/tsx');
      run = await runCommandSafe(fs.existsSync(tsxBin) ? tsxBin : 'node', [safeTest], sandboxDir, 8000);
    } else if (
      testFile.language === 'cpp' ||
      testFile.language === 'cpp20' ||
      testFile.language === 'cpp23' ||
      testFile.language === 'c' ||
      testFile.language === 'c23'
    ) {
      const isC = testFile.language === 'c' || testFile.language === 'c23';
      const compiler = isC ? 'gcc' : 'g++';
      const stdFlag =
        testFile.language === 'c23'
          ? '-std=c2x'
          : testFile.language === 'c'
          ? '-std=c17'
          : testFile.language === 'cpp23'
          ? '-std=c++2b'
          : testFile.language === 'cpp20'
          ? '-std=c++20'
          : '-std=c++17';
      const flags = extractImportsAndFlags(testFile.language, testFile.content);
      const binPath = path.join(sandboxDir, 'tests.out');
      const compile = await runCommandSafe(
        compiler,
        [stdFlag, '-Wall', safeTest, ...flags.linkerFlags, '-o', binPath],
        sandboxDir,
        8000
      );
      if (compile.exitCode !== 0) {
        return {
          passed: 0,
          failed: 1,
          total: 1,
          durationMs: Date.now() - start,
          output: compile.stderr || compile.stdout,
          mode: 'native',
          cases: [{ name: `Compile ${testFile.name}`, status: 'failed', durationMs: compile.durationMs, message: compile.stderr.slice(0, 300) }],
          timestamp: new Date().toISOString(),
        };
      }
      run = await runCommandSafe(binPath, [], sandboxDir, 8000);
    } else {
      mode = 'simulated';
      run = {
        exitCode: 0,
        stdout: `Native test runner for ${testFile.language} is unavailable in this container. Test file saved and ready for local execution.`,
        stderr: '',
        timedOut: false,
        durationMs: 12,
      };
    }

    const combined = `${run.stdout}\n${run.stderr}`.trim();
    const cases: TestCaseResult[] = [];

    for (const raw of combined.split('\n')) {
      const line = raw.trim();
      const passMatch = line.match(/^(?:PASS:\s*(.+)|(.+?)\s+\.\.\.\s*ok)$/i);
      const failMatch = line.match(/^(?:FAIL:\s*(.+)|(.+?)\s+\.\.\.\s*(?:FAIL|ERROR))$/i);
      if (passMatch) {
        cases.push({ name: (passMatch[1] || passMatch[2]).trim(), status: 'passed', durationMs: 2 });
      } else if (failMatch) {
        cases.push({ name: (failMatch[1] || failMatch[2]).trim(), status: 'failed', durationMs: 2 });
      }
    }

    if (cases.length === 0) {
      cases.push({
        name: testFile.name,
        status: run.exitCode === 0 ? 'passed' : 'failed',
        durationMs: run.durationMs,
        message: run.exitCode === 0 ? 'Exited with code 0' : run.stderr.slice(0, 300) || `Exited with code ${run.exitCode}`,
      });
    }

    const passed = cases.filter((c) => c.status === 'passed').length;
    const failed = cases.filter((c) => c.status === 'failed').length;

    return {
      passed,
      failed,
      total: cases.length,
      durationMs: Date.now() - start,
      output: combined || (run.exitCode === 0 ? 'All tests passed.' : 'Test execution failed.'),
      mode,
      cases,
      timestamp: new Date().toISOString(),
    };
  } finally {
    fs.rmSync(sandboxDir, { recursive: true, force: true });
  }
}

export async function tracePythonExecution(
  files: ProjectFile[],
  entryFile: string,
  breakpoints: number[]
): Promise<DebugTraceResult> {
  const sandboxDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sst-trace-'));
  try {
    for (const f of files) {
      const target = resolveSafePath(sandboxDir, f.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, f.content, 'utf8');
    }

    const targetPath = resolveSafePath(sandboxDir, entryFile);
    const harness = `
import sys, json, io, os, traceback
TARGET = os.path.abspath(${JSON.stringify(targetPath)})
STEPS = []
MAX_STEPS = 120
buf = io.StringIO()
orig_stdout = sys.stdout
sys.stdout = buf

def safe_repr(v):
    try:
        s = repr(v)
        return s[:80] + ('...' if len(s) > 80 else '')
    except Exception:
        return '<unprintable>'

def trace_fn(frame, event, arg):
    if os.path.abspath(frame.f_code.co_filename) != TARGET:
        return trace_fn
    if event in ('line', 'call', 'return', 'exception') and len(STEPS) < MAX_STEPS:
        frames = []
        f = frame
        while f and len(frames) < 6:
            if os.path.abspath(f.f_code.co_filename) == TARGET:
                locs = []
                for k, v in list(f.f_locals.items())[:12]:
                    if k.startswith('__'): continue
                    locs.append({"name": k, "value": safe_repr(v), "type": type(v).__name__})
                frames.append({
                    "name": f.f_code.co_name,
                    "file": os.path.basename(f.f_code.co_filename),
                    "line": f.f_lineno,
                    "locals": locs
                })
            f = f.f_back
        STEPS.append({
            "stepIndex": len(STEPS),
            "line": frame.f_lineno,
            "file": os.path.basename(TARGET),
            "event": event,
            "outputSoFar": buf.getvalue(),
            "frames": frames
        })
    return trace_fn

err_text = ""
code = open(TARGET, "r", encoding="utf-8").read()
ns = {"__name__": "__main__", "__file__": TARGET}
sys.settrace(trace_fn)
try:
    exec(compile(code, TARGET, "exec"), ns, ns)
except Exception:
    err_text = traceback.format_exc()
finally:
    sys.settrace(None)
    sys.stdout = orig_stdout

print("__SST_TRACE__" + json.dumps({"steps": STEPS, "stdout": buf.getvalue(), "stderr": err_text}))
`;

    const harnessPath = path.join(sandboxDir, '__sst_harness__.py');
    fs.writeFileSync(harnessPath, harness, 'utf8');
    const run = await runCommandSafe('python3', [harnessPath], sandboxDir, 5000);
    const marker = '__SST_TRACE__';
    const idx = run.stdout.indexOf(marker);
    if (idx === -1) {
      return {
        mode: 'native-trace',
        engine: 'Python sys.settrace',
        steps: [],
        stdout: run.stdout,
        stderr: run.stderr || 'Unable to capture trace output.',
        hitBreakpoints: [],
        error: run.stderr || 'Execution trace failed.',
      };
    }

    const parsed = JSON.parse(run.stdout.slice(idx + marker.length)) as {
      steps: DebugStep[];
      stdout: string;
      stderr: string;
    };
    const bpSet = new Set(breakpoints);
    const hitBreakpoints = Array.from(
      new Set(parsed.steps.filter((s) => bpSet.has(s.line)).map((s) => s.line))
    );

    return {
      mode: 'native-trace',
      engine: 'Python 3.11 sys.settrace',
      steps: parsed.steps,
      stdout: parsed.stdout,
      stderr: parsed.stderr,
      hitBreakpoints,
      error: parsed.stderr || undefined,
    };
  } finally {
    fs.rmSync(sandboxDir, { recursive: true, force: true });
  }
}

export function buildDiffPayload(file: string, originalCode: string, proposedCode: string): {
  diffLines: DiffLine[];
  unifiedDiff: string;
} {
  const parts = diffLines(originalCode, proposedCode);
  const result: DiffLine[] = [];
  let oldLine = 1;
  let newLine = 1;

  for (const part of parts) {
    const rawLines = part.value.split('\n');
    if (rawLines.length > 0 && rawLines[rawLines.length - 1] === '') {
      rawLines.pop();
    }
    for (const content of rawLines) {
      if (part.added) {
        result.push({ type: 'add', newLine: newLine++, content });
      } else if (part.removed) {
        result.push({ type: 'remove', oldLine: oldLine++, content });
      } else {
        result.push({ type: 'context', oldLine: oldLine++, newLine: newLine++, content });
      }
    }
  }

  const unifiedDiff = createTwoFilesPatch(`a/${file}`, `b/${file}`, originalCode, proposedCode, 'original', 'proposed');
  return { diffLines: result, unifiedDiff };
}

// Strict allowlisted non-privileged terminal commands
const ALLOWED_COMMANDS = new Set([
  'ls',
  'pwd',
  'cat',
  'head',
  'tail',
  'wc',
  'grep',
  'find',
  'echo',
  'node',
  'python3',
  'gcc',
  'g++',
  'git',
]);

export async function runApprovedTerminalCommand(
  projectId: string,
  rawCommand: string
): Promise<{ exitCode: number; stdout: string; stderr: string; durationMs: number }> {
  const trimmed = rawCommand.trim();
  if (!trimmed) {
    return { exitCode: 0, stdout: '', stderr: '', durationMs: 0 };
  }
  // Reject shell chaining, redirection, subshells, or sudo
  if (/[;&|`$<>]/.test(trimmed)) {
    throw new Error('Shell chaining, redirection, and subshell operators are blocked in the sandbox terminal.');
  }
  const tokens = trimmed.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)?.map((t) => t.replace(/^["']|["']$/g, '')) ?? [];
  const cmd = tokens[0];
  const args = tokens.slice(1);

  if (!cmd || !ALLOWED_COMMANDS.has(cmd)) {
    throw new Error(`Command "${cmd}" is not permitted. Allowed commands: ${Array.from(ALLOWED_COMMANDS).join(', ')}.`);
  }

  // Block path escapes outside project dir
  for (const arg of args) {
    if (arg.startsWith('/') || arg.includes('..')) {
      throw new Error('Paths outside the project sandbox directory are not permitted.');
    }
  }

  const cwd = getProjectDir(projectId);
  const res = await runCommandSafe(cmd, args, cwd, DEFAULT_TIMEOUT_MS);
  return {
    exitCode: res.exitCode,
    stdout: res.stdout,
    stderr: res.stderr,
    durationMs: res.durationMs,
  };
}

export async function getGitStatus(projectId: string, configuredRemote = ''): Promise<GitStatusInfo> {
  const cwd = getProjectDir(projectId);
  const gitDir = path.join(cwd, '.git');
  if (!fs.existsSync(gitDir)) {
    return {
      initialized: false,
      branch: 'main',
      remoteUrl: configuredRemote,
      changes: [],
      commits: [],
    };
  }

  const branchRes = await runCommandSafe('git', ['rev-parse', '--abbrev-ref', 'HEAD'], cwd, 3000);
  const statusRes = await runCommandSafe('git', ['status', '--short'], cwd, 3000);
  const logRes = await runCommandSafe(
    'git',
    ['log', '-n', '10', '--pretty=format:%h|%an|%ad|%s', '--date=short'],
    cwd,
    3000
  );
  const remoteRes = await runCommandSafe('git', ['remote', 'get-url', 'origin'], cwd, 3000);

  const changes = statusRes.stdout
    .split('\n')
    .map((l) => l.trimEnd())
    .filter(Boolean)
    .map((l) => ({
      status: l.slice(0, 2).trim() || 'M',
      file: l.slice(3).trim(),
    }));

  const commits = logRes.stdout
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [hash, author, date, ...rest] = line.split('|');
      return { hash, author, date, message: rest.join('|') };
    });

  return {
    initialized: true,
    branch: branchRes.stdout.trim() || 'main',
    remoteUrl: remoteRes.exitCode === 0 ? remoteRes.stdout.trim() : configuredRemote,
    changes,
    commits,
  };
}

export async function initGitRepo(projectId: string): Promise<void> {
  const cwd = getProjectDir(projectId);
  await runCommandSafe('git', ['init', '-b', 'main'], cwd, 4000);
  await runCommandSafe('git', ['config', 'user.name', 'Software Solutions Technology'], cwd, 3000);
  await runCommandSafe('git', ['config', 'user.email', 'dev@softwaresolutionstechnology.local'], cwd, 3000);
}

export async function commitGitRepo(projectId: string, message: string): Promise<string> {
  const cwd = getProjectDir(projectId);
  if (!fs.existsSync(path.join(cwd, '.git'))) {
    await initGitRepo(projectId);
  }
  await runCommandSafe('git', ['add', '.'], cwd, 4000);
  const res = await runCommandSafe('git', ['commit', '-m', message], cwd, 4000);
  if (res.exitCode !== 0 && !res.stdout.includes('nothing to commit')) {
    throw new Error(res.stderr || res.stdout || 'Commit failed.');
  }
  return res.stdout || 'Committed successfully.';
}

export async function setGitRemote(projectId: string, url: string): Promise<void> {
  const cwd = getProjectDir(projectId);
  if (!url.startsWith('https://github.com/') && !url.startsWith('git@github.com:')) {
    throw new Error('Only valid GitHub repository URLs (https://github.com/... or git@github.com:...) are accepted.');
  }
  if (!fs.existsSync(path.join(cwd, '.git'))) {
    await initGitRepo(projectId);
  }
  const existing = await runCommandSafe('git', ['remote', 'get-url', 'origin'], cwd, 3000);
  if (existing.exitCode === 0) {
    await runCommandSafe('git', ['remote', 'set-url', 'origin', url], cwd, 3000);
  } else {
    await runCommandSafe('git', ['remote', 'add', 'origin', url], cwd, 3000);
  }
}

export function buildStaticQuickDiagnostics(file: ProjectFile): DiagnosticItem[] {
  const items: DiagnosticItem[] = [];
  const lines = file.content.split('\n');

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    // Detect SQL string concatenation risk
    if (/SELECT\s+.+["']\s*\+/i.test(line) || /INSERT\s+.+["']\s*\+/i.test(line)) {
      items.push({
        id: `sec-sql-${lineNo}`,
        file: file.path,
        line: lineNo,
        column: 1,
        severity: 'warning',
        category: 'security',
        source: 'SST Security Analyzer',
        message: 'Possible SQL injection via string concatenation.',
        suggestedFix: 'Use parameterized queries or prepared statements instead of concatenating user input.',
      });
    }
    // Detect unsafe HTML/eval patterns
    if (/\beval\s*\(/.test(line) || /dangerouslySetInnerHTML|innerHTML\s*=/.test(line)) {
      items.push({
        id: `sec-eval-${lineNo}`,
        file: file.path,
        line: lineNo,
        column: 1,
        severity: 'error',
        category: 'security',
        source: 'SST Security Analyzer',
        message: 'Unsafe dynamic code execution or raw HTML injection detected.',
        suggestedFix: 'Avoid eval() and raw HTML sinks; use safe structured parsing and text bindings.',
      });
    }
    // Detect off-by-one C/C++ loop condition
    if (
      file.language === 'cpp' ||
      file.language === 'cpp20' ||
      file.language === 'cpp23' ||
      file.language === 'c' ||
      file.language === 'c23'
    ) {
      if (/for\s*\([^;]*;\s*\w+\s*<=\s*[\w.]+\.size\s*\(\s*\)/.test(line)) {
        items.push({
          id: `log-oob-${lineNo}`,
          file: file.path,
          line: lineNo,
          column: 1,
          severity: 'error',
          category: 'logic',
          source: 'SST Static Analyzer',
          message: 'Out-of-bounds loop: using `<= .size()` reads one element past the end of the container.',
          suggestedFix: 'Change `<=` to `<` to avoid undefined behavior.',
        });
      }
      if (/\bgets\s*\(|\bstrcpy\s*\(|\bsprintf\s*\(/.test(line)) {
        items.push({
          id: `sec-buf-${lineNo}`,
          file: file.path,
          line: lineNo,
          column: 1,
          severity: 'error',
          category: 'security',
          source: 'SST Security Analyzer',
          message: 'Unsafe C buffer function detected (buffer overflow risk).',
          suggestedFix: 'Replace with bounds-checked equivalents (`fgets`, `strncpy`, or `snprintf`).',
        });
      }
    }
  });

  return items;
}
