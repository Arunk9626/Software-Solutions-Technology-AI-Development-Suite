import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  appendDebugHistory,
  appendErrorLogs,
  clearErrorLogs,
  createBackup,
  createProject,
  deleteProjectFile,
  ensureWorkspaceSeeded,
  getProject,
  inferLanguage,
  listBackups,
  listDebugHistory,
  listErrorLogs,
  listProjects,
  renameProjectFile,
  restoreBackup,
  saveProjectFile,
  updateDebugHistoryStatus,
  updateProjectDependencies,
  updateProjectGithubRepo,
} from './server/store.ts';
import { detectLanguageAuto } from './src/shared/autoLang.ts';
import {
  buildDiffPayload,
  buildStaticQuickDiagnostics,
  commitGitRepo,
  detectToolchains,
  getGitStatus,
  initGitRepo,
  runApprovedTerminalCommand,
  runInSandbox,
  runTestsInSandbox,
  setGitRemote,
  tracePythonExecution,
} from './server/sandbox.ts';
import { formatGeminiError, generateStructuredJson, generateText } from './server/gemini.ts';
import {
  decryptAllBlocksInCode,
  encryptText,
  isPersistentVaultConfigured,
  wrapAsEncryptedComment,
} from './server/vault.ts';
import type {
  DebugTraceResult,
  DiagnosticItem,
  LanguageId,
  ProposedPatch,
} from './src/shared/types.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '2mb' }));

// Seed workspace on startup
ensureWorkspaceSeeded();

// --- Toolchains ---
app.get('/api/toolchains', async (_req, res) => {
  try {
    const toolchains = await detectToolchains();
    res.json({ toolchains });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to detect toolchains' });
  }
});

// --- Projects & Files ---
app.get('/api/projects', (_req, res) => {
  res.json({ projects: listProjects() });
});

app.get('/api/projects/:id', (req, res) => {
  const project = getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  res.json({ project });
});

const createProjectSchema = z.object({
  name: z.string().min(1).max(80),
  description: z.string().max(300).optional().default(''),
  primaryLanguage: z.string().min(1).max(20),
  starterFileName: z.string().min(1).max(120),
  starterContent: z.string().max(200_000).optional().default(''),
});

app.post('/api/projects', (req, res) => {
  const parsed = createProjectSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid project details.' });
  }
  try {
    const project = createProject({
      ...parsed.data,
      primaryLanguage: parsed.data.primaryLanguage as LanguageId,
    });
    res.status(201).json({ project });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create project.' });
  }
});

const saveFileSchema = z.object({
  path: z.string().min(1).max(200),
  content: z.string().max(500_000),
  approved: z.boolean().optional(),
  createPreBackup: z.boolean().optional(),
  backupLabel: z.string().max(120).optional(),
});

app.put('/api/projects/:id/files', (req, res) => {
  const parsed = saveFileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid file payload.' });
  }
  try {
    let backupId: string | undefined;
    if (parsed.data.createPreBackup) {
      const bk = createBackup(
        req.params.id,
        parsed.data.backupLabel || `Before updating ${parsed.data.path}`,
        'pre-patch',
        parsed.data.path
      );
      backupId = bk.id;
    }
    const file = saveProjectFile(req.params.id, parsed.data.path, parsed.data.content);
    const quickDiagnostics = buildStaticQuickDiagnostics(file);
    res.json({ file, backupId, quickDiagnostics });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save file.' });
  }
});

app.delete('/api/projects/:id/files', (req, res) => {
  const relPath = typeof req.query.path === 'string' ? req.query.path : '';
  if (!relPath) return res.status(400).json({ error: 'File path is required.' });
  try {
    createBackup(req.params.id, `Before deleting ${relPath}`, 'pre-patch', relPath);
    deleteProjectFile(req.params.id, relPath);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete file.' });
  }
});

const renameFileSchema = z.object({
  oldPath: z.string().min(1).max(200),
  newPath: z.string().min(1).max(200),
});

app.post('/api/projects/:id/files/rename', (req, res) => {
  const parsed = renameFileSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid rename payload.' });
  try {
    createBackup(req.params.id, `Before renaming ${parsed.data.oldPath}`, 'pre-patch', parsed.data.oldPath);
    const file = renameProjectFile(req.params.id, parsed.data.oldPath, parsed.data.newPath);
    res.json({ file });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to rename file.' });
  }
});

// --- Auto-Language Detection & Requirements ---
const autoDetectSchema = z.object({
  content: z.string().max(500_000),
  filePath: z.string().max(200).optional(),
});

app.post('/api/auto-lang/detect', async (req, res) => {
  const parsed = autoDetectSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid auto-detect payload.' });
  try {
    const detection = detectLanguageAuto(parsed.data.content, parsed.data.filePath);
    const toolchains = await detectToolchains();
    const matchedToolchain = toolchains.find((tc) => {
      if (detection.language === 'c' || detection.language === 'c23') return tc.id === 'gcc';
      if (detection.language === 'cpp' || detection.language === 'cpp20' || detection.language === 'cpp23') return tc.id === 'gpp';
      if (detection.language === 'python') return tc.id === 'python3';
      if (detection.language === 'javascript' || detection.language === 'typescript') return tc.id === 'node';
      if (detection.language === 'java') return tc.id === 'javac';
      if (detection.language === 'csharp') return tc.id === 'dotnet';
      if (detection.language === 'php') return tc.id === 'php';
      if (detection.language === 'go') return tc.id === 'go';
      if (detection.language === 'rust') return tc.id === 'rustc';
      if (detection.language === 'cmake') return tc.id === 'cmake';
      return false;
    }) ?? null;
    res.json({ detection, toolchain: matchedToolchain });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Auto-language detection failed.' });
  }
});

// --- Build & Run in Isolated Sandbox ---
const executeSchema = z.object({
  entryFile: z.string().min(1).max(200),
  language: z.string().min(1).max(20).optional(),
  autoLang: z.boolean().optional().default(true),
  compileOnly: z.boolean().optional().default(false),
  overrideContent: z.string().max(500_000).optional(),
});

app.post('/api/projects/:id/execute', async (req, res) => {
  const parsed = executeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid execution request.' });

  const project = getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  try {
    const files = project.files.map((f) =>
      f.path === parsed.data.entryFile && parsed.data.overrideContent !== undefined
        ? { ...f, content: parsed.data.overrideContent }
        : f
    );
    const target = files.find((f) => f.path === parsed.data.entryFile);
    if (!target) return res.status(404).json({ error: 'Entry file not found in project.' });

    const autoDetection = detectLanguageAuto(target.content, target.path);
    const lang = parsed.data.language
      ? (parsed.data.language as LanguageId)
      : parsed.data.autoLang && autoDetection.language !== 'text'
      ? autoDetection.language
      : target.language;
    const result = await runInSandbox(files, target.path, lang, parsed.data.compileOnly);
    const quickDiags = buildStaticQuickDiagnostics({ ...target, language: lang });
    const combinedDiags = [...result.diagnostics];
    for (const qd of quickDiags) {
      if (!combinedDiags.some((d) => d.line === qd.line && d.message === qd.message)) {
        combinedDiags.push(qd);
      }
    }
    result.diagnostics = combinedDiags;

    if (combinedDiags.length > 0) {
      appendErrorLogs(
        req.params.id,
        combinedDiags.map((d) => ({
          file: d.file,
          line: d.line,
          severity: d.severity,
          category: d.category,
          source: d.source,
          message: d.message,
        }))
      );
    }

    res.json({ result });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Execution failed.' });
  }
});

// --- Debugger Trace (Native Python sys.settrace + AI trace fallback for compiled/other langs) ---
const traceSchema = z.object({
  entryFile: z.string().min(1).max(200),
  breakpoints: z.array(z.number().int().positive()).max(50).optional().default([]),
});

app.post('/api/projects/:id/debug/trace', async (req, res) => {
  const parsed = traceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid debug request.' });

  const project = getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  const target = project.files.find((f) => f.path === parsed.data.entryFile);
  if (!target) return res.status(404).json({ error: 'File not found.' });

  try {
    if (target.language === 'python') {
      const trace = await tracePythonExecution(project.files, target.path, parsed.data.breakpoints);
      return res.json({ trace });
    }

    // For non-Python languages, run AI-driven step execution trace (or combine with real compiler stderr)
    const compileCheck = await runInSandbox(project.files, target.path, target.language, false);
    const traceData = await generateStructuredJson<{
      steps: Array<{
        stepIndex: number;
        line: number;
        event: 'line' | 'call' | 'return' | 'exception';
        outputSoFar: string;
        note: string;
        frames: Array<{
          name: string;
          line: number;
          locals: Array<{ name: string; value: string; type: string }>;
        }>;
      }>;
    }>({
      prompt: `Simulate a concise step-by-step debugger trace (8 to 16 key execution steps) for this ${target.language} file (${target.path}).
Include local variable values and call stack frames at each step.
Breakpoints requested at lines: ${parsed.data.breakpoints.join(', ') || 'none'}.
Actual compiler/runtime output observed:
STDOUT: ${compileCheck.stdout}
STDERR: ${compileCheck.stderr}

Source Code:
${target.content.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n')}`,
      systemInstruction:
        'You are a precision debugger engine for Software Solutions Technology IDE. Return accurate line numbers, realistic variable values, and concise call stack frames matching the source code.',
      schema: {
        type: 'object',
        properties: {
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                stepIndex: { type: 'integer' },
                line: { type: 'integer' },
                event: { type: 'string', enum: ['line', 'call', 'return', 'exception'] },
                outputSoFar: { type: 'string' },
                note: { type: 'string' },
                frames: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      line: { type: 'integer' },
                      locals: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            name: { type: 'string' },
                            value: { type: 'string' },
                            type: { type: 'string' },
                          },
                          required: ['name', 'value', 'type'],
                        },
                      },
                    },
                    required: ['name', 'line', 'locals'],
                  },
                },
              },
              required: ['stepIndex', 'line', 'event', 'outputSoFar', 'frames'],
            },
          },
        },
        required: ['steps'],
      },
      thinkingLevel: 'low',
    } as Parameters<typeof generateStructuredJson>[0]);

    const bpSet = new Set(parsed.data.breakpoints);
    const steps = traceData.steps.map((s, idx) => ({
      ...s,
      stepIndex: idx,
      file: target.path,
      frames: s.frames.map((fr) => ({ ...fr, file: target.path })),
    }));
    const trace: DebugTraceResult = {
      mode: 'ai-trace',
      engine: `${target.language.toUpperCase()} Virtual Debugger Trace`,
      steps,
      stdout: compileCheck.stdout,
      stderr: compileCheck.stderr,
      hitBreakpoints: Array.from(new Set(steps.filter((s) => bpSet.has(s.line)).map((s) => s.line))),
      error: compileCheck.exitCode !== 0 ? compileCheck.stderr : undefined,
    };
    res.json({ trace });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// --- Unit Tests ---
const runTestsSchema = z.object({
  testFile: z.string().min(1).max(200).optional(),
});

app.post('/api/projects/:id/tests/run', async (req, res) => {
  const parsed = runTestsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid test run request.' });

  const project = getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  const testFile =
    (parsed.data.testFile ? project.files.find((f) => f.path === parsed.data.testFile) : undefined) ||
    project.files.find((f) => f.isTest);

  if (!testFile) {
    return res.status(404).json({ error: 'No unit test file found. Generate unit tests first.' });
  }

  try {
    const testResult = await runTestsInSandbox(project.files, testFile);
    res.json({ testFile: testFile.path, result: testResult });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Test execution failed.' });
  }
});

// --- AI Diagnostics & Security Audit ---
const analyzeSchema = z.object({
  file: z.string().min(1).max(200),
  content: z.string().max(500_000),
  language: z.string().min(1).max(20),
});

app.post('/api/ai/analyze', async (req, res) => {
  const parsed = analyzeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid analysis request.' });

  try {
    const numbered = parsed.data.content
      .split('\n')
      .map((line, i) => `${i + 1}: ${line}`)
      .join('\n');

    const result = await generateStructuredJson<{
      diagnostics: Array<{
        line: number;
        column: number;
        severity: 'error' | 'warning' | 'info';
        category: 'syntax' | 'compiler' | 'runtime' | 'logic' | 'type' | 'security';
        message: string;
        rootCause: string;
        suggestedFix: string;
      }>;
    }>({
      prompt: `Perform a thorough static analysis of this ${parsed.data.language} file (${parsed.data.file}).
Detect ALL syntax errors, compiler errors, runtime errors, logic issues (e.g., off-by-one, division by zero, null deref), type errors, and security vulnerabilities (injection, buffer overflow, XSS, hardcoded secrets).
Return an empty diagnostics array if the code is completely clean.

Code:
${numbered}`,
      systemInstruction:
        'You are the static diagnostics and security analyzer inside Software Solutions Technology IDE. Report exact 1-based line numbers and actionable fixes with zero fluff.',
      schema: {
        type: 'object',
        properties: {
          diagnostics: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                line: { type: 'integer' },
                column: { type: 'integer' },
                severity: { type: 'string', enum: ['error', 'warning', 'info'] },
                category: { type: 'string', enum: ['syntax', 'compiler', 'runtime', 'logic', 'type', 'security'] },
                message: { type: 'string' },
                rootCause: { type: 'string' },
                suggestedFix: { type: 'string' },
              },
              required: ['line', 'column', 'severity', 'category', 'message', 'rootCause', 'suggestedFix'],
            },
          },
        },
        required: ['diagnostics'],
      },
      thinkingLevel: 'medium',
    });

    const diagnostics: DiagnosticItem[] = result.diagnostics.map((d) => ({
      id: `ai-${crypto.randomBytes(3).toString('hex')}`,
      file: parsed.data.file,
      line: Math.max(1, d.line),
      column: Math.max(1, d.column || 1),
      severity: d.severity,
      category: d.category,
      source: 'AI Static Analyzer',
      message: d.message,
      rootCause: d.rootCause,
      suggestedFix: d.suggestedFix,
    }));

    res.json({ diagnostics });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// --- AI Debugging Engine (Produces Reviewable Diff Patch — NEVER auto-writes files) ---
const debugSchema = z.object({
  projectId: z.string().min(1),
  file: z.string().min(1).max(200),
  content: z.string().max(500_000),
  language: z.string().min(1).max(20),
  errorContext: z.string().max(20_000).optional().default(''),
});

app.post('/api/ai/debug', async (req, res) => {
  const parsed = debugSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid debug request.' });

  try {
    const numbered = parsed.data.content
      .split('\n')
      .map((line, i) => `${i + 1}: ${line}`)
      .join('\n');

    const aiResp = await generateStructuredJson<{
      title: string;
      targetLine: number;
      errorSummary: string;
      rootCause: string;
      explanation: string;
      correctedCode: string;
    }>({
      prompt: `Debug this ${parsed.data.language} file (${parsed.data.file}).
Error / diagnostic context:
${parsed.data.errorContext || 'Inspect for any syntax, compiler, runtime, logic, type, or security bugs.'}

Provide:
1. A concise title for the patch.
2. The primary 1-based line number affected.
3. A clear error summary.
4. Root cause explanation.
5. Explanation of the fix.
6. The FULL corrected source file code (no markdown fences, exact runnable code).

Source File:
${numbered}`,
      systemInstruction:
        'You are the intelligent AI Debugging Engine of Software Solutions Technology IDE. Preserve existing code style and unrelated lines. Return the complete corrected file so a precise diff can be reviewed and approved by the user.',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          targetLine: { type: 'integer' },
          errorSummary: { type: 'string' },
          rootCause: { type: 'string' },
          explanation: { type: 'string' },
          correctedCode: { type: 'string' },
        },
        required: ['title', 'targetLine', 'errorSummary', 'rootCause', 'explanation', 'correctedCode'],
      },
      thinkingLevel: 'medium',
    });

    const diffPayload = buildDiffPayload(parsed.data.file, parsed.data.content, aiResp.correctedCode);
    const patch: ProposedPatch = {
      id: `patch-${crypto.randomBytes(3).toString('hex')}`,
      file: parsed.data.file,
      language: parsed.data.language as LanguageId,
      title: aiResp.title,
      errorSummary: aiResp.errorSummary,
      rootCause: aiResp.rootCause,
      explanation: aiResp.explanation,
      originalCode: parsed.data.content,
      proposedCode: aiResp.correctedCode,
      diffLines: diffPayload.diffLines,
      unifiedDiff: diffPayload.unifiedDiff,
      targetLine: Math.max(1, aiResp.targetLine),
      autoRunTests: true,
      kind: 'debug-fix',
      createdAt: new Date().toISOString(),
    };

    const historyEntry = appendDebugHistory({
      projectId: parsed.data.projectId,
      file: parsed.data.file,
      line: patch.targetLine,
      errorSummary: patch.errorSummary,
      rootCause: patch.rootCause,
      status: 'proposed',
    });

    res.json({ patch, historyEntry });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// --- Apply Approved Patch + Auto Backup + Optional Rebuild & Test Run ---
const applyPatchSchema = z.object({
  historyId: z.string().optional(),
  file: z.string().min(1).max(200),
  proposedCode: z.string().max(500_000),
  title: z.string().max(200),
  rebuildAndTest: z.boolean().optional().default(true),
  language: z.string().optional(),
});

app.post('/api/projects/:id/patches/apply', async (req, res) => {
  const parsed = applyPatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid patch approval payload.' });

  const projectId = req.params.id;
  try {
    // 1. Always create a recovery backup before modifying source file
    const backup = createBackup(
      projectId,
      `Pre-patch: ${parsed.data.title}`,
      'pre-patch',
      parsed.data.file
    );

    // 2. Write approved code to file
    const savedFile = saveProjectFile(projectId, parsed.data.file, parsed.data.proposedCode);
    const updatedProject = getProject(projectId)!;

    let buildResult = null;
    let testResult = null;
    let testFilePath: string | null = null;
    let succeeded = true;

    if (parsed.data.rebuildAndTest) {
      const lang = (parsed.data.language as LanguageId) || savedFile.language;
      if (!savedFile.isTest) {
        buildResult = await runInSandbox(updatedProject.files, savedFile.path, lang, false);
        if (buildResult.exitCode !== 0) succeeded = false;
      }
      const testFile =
        savedFile.isTest
          ? savedFile
          : updatedProject.files.find((f) => f.isTest && f.language === lang) ||
            updatedProject.files.find((f) => f.isTest);
      if (testFile) {
        testFilePath = testFile.path;
        testResult = await runTestsInSandbox(updatedProject.files, testFile);
        if (testResult.failed > 0) succeeded = false;
      }
    }

    if (parsed.data.historyId) {
      updateDebugHistoryStatus(projectId, parsed.data.historyId, {
        status: parsed.data.rebuildAndTest
          ? succeeded
            ? 'applied-passed'
            : 'applied-failed'
          : 'applied',
        backupId: backup.id,
        testSummary: testResult
          ? `${testResult.passed}/${testResult.total} passed`
          : buildResult
          ? buildResult.exitCode === 0
            ? 'Build succeeded'
            : 'Build failed'
          : 'Saved with backup',
      });
    }

    res.json({
      file: savedFile,
      backup,
      buildResult,
      testResult,
      testFile: testFilePath,
      succeeded,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to apply patch.' });
  }
});

app.post('/api/projects/:id/patches/reject', (req, res) => {
  const historyId = typeof req.body?.historyId === 'string' ? req.body.historyId : '';
  if (historyId) {
    updateDebugHistoryStatus(req.params.id, historyId, { status: 'rejected' });
  }
  res.json({ ok: true });
});

// --- AI Code Generation & Refactor (Diff-gated) ---
const generateSchema = z.object({
  file: z.string().min(1).max(200),
  content: z.string().max(500_000),
  language: z.string().min(1).max(20),
  instruction: z.string().min(3).max(4000),
});

app.post('/api/ai/generate', async (req, res) => {
  const parsed = generateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid code generation request.' });

  try {
    const aiResp = await generateStructuredJson<{
      title: string;
      explanation: string;
      updatedCode: string;
    }>({
      prompt: `Modify or generate code for ${parsed.data.file} (${parsed.data.language}) according to this instruction:
"${parsed.data.instruction}"

Current file content:
${parsed.data.content}

Return the complete updated file content.`,
      systemInstruction:
        'You are the code generation engine of Software Solutions Technology IDE. Write clean, idiomatic, secure, production-quality code.',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          explanation: { type: 'string' },
          updatedCode: { type: 'string' },
        },
        required: ['title', 'explanation', 'updatedCode'],
      },
      thinkingLevel: 'low',
    });

    const diffPayload = buildDiffPayload(parsed.data.file, parsed.data.content, aiResp.updatedCode);
    const patch: ProposedPatch = {
      id: `gen-${crypto.randomBytes(3).toString('hex')}`,
      file: parsed.data.file,
      language: parsed.data.language as LanguageId,
      title: aiResp.title,
      errorSummary: `Requested: ${parsed.data.instruction}`,
      rootCause: 'User-initiated code generation / refactor',
      explanation: aiResp.explanation,
      originalCode: parsed.data.content,
      proposedCode: aiResp.updatedCode,
      diffLines: diffPayload.diffLines,
      unifiedDiff: diffPayload.unifiedDiff,
      autoRunTests: false,
      kind: 'generation',
      createdAt: new Date().toISOString(),
    };
    res.json({ patch });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// --- AI Inline Code Completion ---
const completeSchema = z.object({
  file: z.string().min(1).max(200),
  language: z.string().min(1).max(20),
  prefix: z.string().max(40_000),
  suffix: z.string().max(20_000),
});

app.post('/api/ai/complete', async (req, res) => {
  const parsed = completeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid completion request.' });

  try {
    const completion = await generateText({
      prompt: `Provide ONLY the immediate code completion to insert at <CURSOR> in this ${parsed.data.language} file (${parsed.data.file}). Do not wrap in markdown fences or explain.

${parsed.data.prefix.slice(-2500)}<CURSOR>${parsed.data.suffix.slice(0, 800)}`,
      systemInstruction:
        'You are a terse inline code completion engine. Return strictly the continuation code text to insert at <CURSOR>, max 6 lines, no backticks.',
      thinkingLevel: 'minimal',
    });

    const cleaned = completion.replace(/^```[a-zA-Z0-9]*\n?/, '').replace(/\n?```$/, '');
    res.json({ completion: cleaned });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// --- AI Upgrade / Modernize to Latest Language Standard ---
const upgradeSchema = z.object({
  file: z.string().min(1).max(200),
  content: z.string().max(500_000),
  language: z.string().min(1).max(20),
  targetStandard: z.string().min(1).max(80),
});

app.post('/api/ai/upgrade-standard', async (req, res) => {
  const parsed = upgradeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid upgrade request.' });

  try {
    const aiResp = await generateStructuredJson<{
      title: string;
      explanation: string;
      upgradedCode: string;
    }>({
      prompt: `Modernize this ${parsed.data.language} file (${parsed.data.file}) to follow the latest standard: ${parsed.data.targetStandard}.
Preserve exact behavior and output, improve safety and type-safety, remove deprecated patterns, and ensure it stays runnable on standard toolchains (for C++23 on GCC 12.2 prefer <iostream>/<ranges>/<span>/nullptr/constexpr over unimplemented <print>).

Current source code:
${parsed.data.content}`,
      systemInstruction:
        'You are the latest-standard code modernization engine inside Software Solutions Technology IDE. Return clean, complete, runnable upgraded code.',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          explanation: { type: 'string' },
          upgradedCode: { type: 'string' },
        },
        required: ['title', 'explanation', 'upgradedCode'],
      },
      thinkingLevel: 'medium',
    });

    const diffPayload = buildDiffPayload(parsed.data.file, parsed.data.content, aiResp.upgradedCode);
    const patch: ProposedPatch = {
      id: `upg-${crypto.randomBytes(3).toString('hex')}`,
      file: parsed.data.file,
      language: parsed.data.language as LanguageId,
      title: aiResp.title,
      errorSummary: `Modernize to ${parsed.data.targetStandard}`,
      rootCause: `Upgrade code syntax and safety to ${parsed.data.targetStandard}`,
      explanation: aiResp.explanation,
      originalCode: parsed.data.content,
      proposedCode: aiResp.upgradedCode,
      diffLines: diffPayload.diffLines,
      unifiedDiff: diffPayload.unifiedDiff,
      autoRunTests: true,
      kind: 'refactor',
      createdAt: new Date().toISOString(),
    };
    res.json({ patch });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// --- AI Unit Test Generation ---
const genTestSchema = z.object({
  file: z.string().min(1).max(200),
  content: z.string().max(500_000),
  language: z.string().min(1).max(20),
});

app.post('/api/ai/tests', async (req, res) => {
  const parsed = genTestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid test generation request.' });

  try {
    const baseName = path.basename(parsed.data.file, path.extname(parsed.data.file));
    const suggestedTestFile =
      parsed.data.language === 'python'
        ? `test_${baseName}.py`
        : parsed.data.language === 'cpp' || parsed.data.language === 'cpp20'
        ? `test_${baseName}.cpp`
        : parsed.data.language === 'c'
        ? `test_${baseName}.c`
        : parsed.data.language === 'typescript'
        ? `${baseName}.test.ts`
        : parsed.data.language === 'javascript'
        ? `${baseName}.test.js`
        : `${baseName}_test${path.extname(parsed.data.file)}`;

    const aiResp = await generateStructuredJson<{
      testFileName: string;
      explanation: string;
      testCode: string;
    }>({
      prompt: `Generate self-contained unit tests for this ${parsed.data.language} file (${parsed.data.file}).
Suggested filename: ${suggestedTestFile}.
Requirements:
- For C/C++/C++20: use standard <cassert>/<assert.h> with main() printing "PASS: <test_name>" lines (do NOT require external GoogleTest headers so g++ runs standalone!).
- For Python: use unittest with verbosity=2.
- For JS/TS: use node:assert/strict and print "PASS: <test_name>" lines.
- Include edge cases and error handling tests.

Source Code:
${parsed.data.content}`,
      systemInstruction:
        'You are a unit test generator for Software Solutions Technology IDE. Generate runnable, standalone test suites covering happy paths, edge cases, and boundary conditions.',
      schema: {
        type: 'object',
        properties: {
          testFileName: { type: 'string' },
          explanation: { type: 'string' },
          testCode: { type: 'string' },
        },
        required: ['testFileName', 'explanation', 'testCode'],
      },
      thinkingLevel: 'low',
    });

    const diffPayload = buildDiffPayload(aiResp.testFileName, '', aiResp.testCode);
    const patch: ProposedPatch = {
      id: `tst-${crypto.randomBytes(3).toString('hex')}`,
      file: aiResp.testFileName,
      language: inferLanguage(aiResp.testFileName),
      title: `Unit Tests for ${parsed.data.file}`,
      errorSummary: `Generate standalone test suite (${aiResp.testFileName})`,
      rootCause: 'Automated test coverage request',
      explanation: aiResp.explanation,
      originalCode: '',
      proposedCode: aiResp.testCode,
      diffLines: diffPayload.diffLines,
      unifiedDiff: diffPayload.unifiedDiff,
      autoRunTests: true,
      kind: 'unit-test',
      createdAt: new Date().toISOString(),
    };
    res.json({ patch });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// --- AI Chat Assistant ---
const chatSchema = z.object({
  message: z.string().min(1).max(4000),
  file: z.string().optional(),
  language: z.string().optional(),
  codeContext: z.string().max(40_000).optional(),
  diagnosticsContext: z.string().max(10_000).optional(),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() }))
    .max(12)
    .optional()
    .default([]),
});

app.post('/api/ai/chat', async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid chat message.' });

  try {
    const convo = parsed.data.history
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
      .join('\n\n');

    const prompt = `${convo ? `Recent conversation:\n${convo}\n\n` : ''}Active file: ${parsed.data.file || 'None'} (${parsed.data.language || 'text'})
${parsed.data.diagnosticsContext ? `Current diagnostics:\n${parsed.data.diagnosticsContext}\n\n` : ''}${parsed.data.codeContext ? `Code context:\n${parsed.data.codeContext.slice(0, 6000)}\n\n` : ''}User question: ${parsed.data.message}`;

    const reply = await generateText({
      prompt,
      systemInstruction:
        'You are the senior engineering assistant inside Software Solutions Technology IDE. Give concise, accurate, practical guidance on code architecture, debugging, compilers, security, and testing. Never invent fake telemetry or tool outputs.',
      thinkingLevel: 'low',
    });

    res.json({ reply });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// --- Backups, Error Logs & Debugging History ---
app.get('/api/projects/:id/backups', (req, res) => {
  try {
    res.json({ backups: listBackups(req.params.id) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to list backups.' });
  }
});

app.post('/api/projects/:id/backups', (req, res) => {
  const label = typeof req.body?.label === 'string' && req.body.label.trim()
    ? req.body.label.trim().slice(0, 100)
    : `Snapshot ${new Date().toLocaleString()}`;
  try {
    const backup = createBackup(req.params.id, label, 'manual');
    res.status(201).json({ backup });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create backup.' });
  }
});

app.post('/api/projects/:id/backups/:backupId/restore', (req, res) => {
  try {
    const project = restoreBackup(req.params.id, req.params.backupId);
    res.json({ project });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to restore backup.' });
  }
});

app.get('/api/projects/:id/logs', (req, res) => {
  res.json({ logs: listErrorLogs(req.params.id) });
});

app.delete('/api/projects/:id/logs', (req, res) => {
  clearErrorLogs(req.params.id);
  res.json({ ok: true });
});

app.get('/api/projects/:id/history', (req, res) => {
  res.json({ history: listDebugHistory(req.params.id) });
});

// --- Terminal (Explicit User Approval Required) ---
const terminalSchema = z.object({
  command: z.string().min(1).max(300),
  approved: z.boolean(),
});

app.post('/api/projects/:id/terminal', async (req, res) => {
  const parsed = terminalSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid terminal command.' });
  if (!parsed.data.approved) {
    return res.status(403).json({ error: 'User approval is required before executing shell commands.' });
  }
  try {
    const output = await runApprovedTerminalCommand(req.params.id, parsed.data.command);
    res.json(output);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Command blocked.' });
  }
});

// --- Source Control (Git / GitHub) ---
app.get('/api/projects/:id/git', async (req, res) => {
  const project = getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  try {
    const status = await getGitStatus(req.params.id, project.githubRepo || '');
    res.json({ status });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Git status failed.' });
  }
});

app.post('/api/projects/:id/git/init', async (req, res) => {
  try {
    await initGitRepo(req.params.id);
    const status = await getGitStatus(req.params.id);
    res.json({ status });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to initialize repository.' });
  }
});

app.post('/api/projects/:id/git/commit', async (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!message) return res.status(400).json({ error: 'Commit message is required.' });
  try {
    const output = await commitGitRepo(req.params.id, message.slice(0, 200));
    const status = await getGitStatus(req.params.id);
    res.json({ output, status });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Commit failed.' });
  }
});

app.post('/api/projects/:id/git/remote', async (req, res) => {
  const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  try {
    await setGitRemote(req.params.id, url);
    updateProjectGithubRepo(req.params.id, url);
    const status = await getGitStatus(req.params.id, url);
    res.json({ status });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update remote.' });
  }
});

// --- Dependency Management ---
const depsSchema = z.object({
  dependencies: z.array(
    z.object({
      name: z.string().min(1).max(80),
      version: z.string().min(1).max(40),
      ecosystem: z.enum(['npm', 'pip', 'cmake', 'system']),
      scope: z.enum(['runtime', 'dev']),
    })
  ),
});

app.put('/api/projects/:id/dependencies', (req, res) => {
  const parsed = depsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid dependency list.' });
  try {
    const dependencies = updateProjectDependencies(req.params.id, parsed.data.dependencies);
    res.json({ dependencies });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update dependencies.' });
  }
});

// --- Selective Inline Vault Encryption (AES-256-GCM) ---
const encryptSchema = z.object({
  text: z.string().min(1).max(100_000),
  language: z.string().min(1).max(20),
});

app.post('/api/vault/encrypt', (req, res) => {
  const parsed = encryptSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Select text to encrypt.' });
  try {
    const envelope = encryptText(parsed.data.text);
    const wrapped = wrapAsEncryptedComment(envelope, parsed.data.language as LanguageId);
    res.json({
      encrypted: wrapped,
      envelope,
      persistentKey: isPersistentVaultConfigured(),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Encryption failed.' });
  }
});

const decryptSchema = z.object({
  code: z.string().min(1).max(500_000),
});

app.post('/api/vault/decrypt', (req, res) => {
  const parsed = decryptSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid decrypt request.' });
  try {
    const result = decryptAllBlocksInCode(parsed.data.code);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Decryption failed.' });
  }
});

// --- Boot Server ---
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Software Solutions Technology IDE running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
