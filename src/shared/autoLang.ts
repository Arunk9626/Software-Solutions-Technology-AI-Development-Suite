import {
  SUPPORTED_LANGUAGES,
  type AutoLangDetection,
  type DependencyItem,
  type LanguageId,
} from './types.ts';

const PYTHON_STDLIB = new Set([
  'os', 'sys', 're', 'json', 'math', 'time', 'datetime', 'pathlib', 'collections',
  'itertools', 'functools', 'typing', 'dataclasses', 'unittest', 'subprocess',
  'threading', 'asyncio', 'io', 'csv', 'sqlite3', 'hashlib', 'hmac', 'secrets',
  'random', 'statistics', 'decimal', 'fractions', 'abc', 'enum', 'logging',
  'argparse', 'urllib', 'http', 'socket', 'ssl', 'struct', 'copy', 'heapq', 'bisect',
]);

const NODE_BUILTINS = new Set([
  'fs', 'path', 'os', 'http', 'https', 'url', 'util', 'crypto', 'stream', 'events',
  'buffer', 'child_process', 'assert', 'zlib', 'net', 'dns', 'tls', 'readline',
  'worker_threads', 'perf_hooks', 'querystring', 'timers',
]);

const TEST_FRAMEWORKS: Record<LanguageId, string> = {
  c: 'C assert.h (GCC)',
  c23: 'C23 assert.h (GCC)',
  cpp: 'C++ <cassert> / GoogleTest',
  cpp20: 'C++20 <cassert> / GoogleTest',
  cpp23: 'C++23 <cassert> / GoogleTest',
  javascript: 'node:assert / node:test',
  typescript: 'node:assert / tsx',
  python: 'unittest / pytest',
  java: 'JUnit 5',
  csharp: 'xUnit / NUnit',
  php: 'PHPUnit',
  html: 'HTML5 Validator',
  css: 'Stylelint / CSS Check',
  sql: 'SQL Assertion Script',
  go: 'testing package',
  rust: 'cargo test (#[test])',
  cmake: 'CTest',
  json: 'JSON Schema Check',
  text: 'Manual Check',
};

function getExt(filePath?: string): string {
  if (!filePath) return '';
  const lower = filePath.toLowerCase();
  if (lower.endsWith('cmakelists.txt')) return '.cmake';
  const dot = lower.lastIndexOf('.');
  return dot >= 0 ? lower.slice(dot) : '';
}

function languageFromExtension(filePath?: string): LanguageId | null {
  if (!filePath) return null;
  const lower = filePath.toLowerCase();
  if (lower.endsWith('cmakelists.txt') || lower.endsWith('.cmake')) return 'cmake';
  if (lower.endsWith('.cpp') || lower.endsWith('.cc') || lower.endsWith('.cxx') || lower.endsWith('.hpp')) return 'cpp23';
  if (lower.endsWith('.c') || lower.endsWith('.h')) return 'c23';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs') || lower.endsWith('.jsx')) return 'javascript';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.cs')) return 'csharp';
  if (lower.endsWith('.php')) return 'php';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.go')) return 'go';
  if (lower.endsWith('.rs')) return 'rust';
  if (lower.endsWith('.json')) return 'json';
  return null;
}

function isSameLanguageFamily(a: LanguageId, b: LanguageId): boolean {
  if (a === b) return true;
  const cppFam = new Set<LanguageId>(['cpp', 'cpp20', 'cpp23']);
  const cFam = new Set<LanguageId>(['c', 'c23']);
  if (cppFam.has(a) && cppFam.has(b)) return true;
  if (cFam.has(a) && cFam.has(b)) return true;
  return false;
}

export function buildAutoRenamePath(currentPath: string, targetLanguage: LanguageId): string {
  const meta = SUPPORTED_LANGUAGES.find((l) => l.id === targetLanguage);
  const ext = meta?.extension || '.txt';
  if (targetLanguage === 'cmake') {
    const slash = currentPath.lastIndexOf('/');
    return slash >= 0 ? `${currentPath.slice(0, slash + 1)}CMakeLists.txt` : 'CMakeLists.txt';
  }
  const dot = currentPath.lastIndexOf('.');
  const base = dot > currentPath.lastIndexOf('/') ? currentPath.slice(0, dot) : currentPath;
  return `${base}${ext}`;
}

export function extractImportsAndFlags(language: LanguageId, code: string): {
  compilerFlags: string[];
  linkerFlags: string[];
  detectedImports: Array<{ name: string; ecosystem: DependencyItem['ecosystem']; isStdlib: boolean }>;
} {
  const compilerFlags: string[] = [];
  const linkerFlags: string[] = [];
  const detectedImports: Array<{ name: string; ecosystem: DependencyItem['ecosystem']; isStdlib: boolean }> = [];
  const seen = new Set<string>();

  const pushImp = (name: string, ecosystem: DependencyItem['ecosystem'], isStdlib: boolean) => {
    const key = `${ecosystem}:${name}`;
    if (!name || seen.has(key)) return;
    seen.add(key);
    detectedImports.push({ name, ecosystem, isStdlib });
  };

  if (language === 'c' || language === 'c23') {
    compilerFlags.push(language === 'c23' ? '-std=c2x' : '-std=c17', '-Wall', '-Wextra');
    if (/#include\s*<math\.h>/.test(code)) linkerFlags.push('-lm');
    if (/#include\s*<pthread\.h>/.test(code)) linkerFlags.push('-pthread');
    const incMatches = code.matchAll(/#include\s*<([^>]+)>/g);
    for (const m of incMatches) pushImp(m[1], 'system', true);
  } else if (language === 'cpp' || language === 'cpp20' || language === 'cpp23') {
    const flag = language === 'cpp23' ? '-std=c++2b' : language === 'cpp20' ? '-std=c++20' : '-std=c++17';
    compilerFlags.push(flag, '-Wall', '-Wextra');
    if (/#include\s*<(?:thread|mutex|future|condition_variable|jthread|semaphore|barrier|latch)>/.test(code)) {
      linkerFlags.push('-pthread');
    }
    if (/#include\s*<cmath>/.test(code)) {
      linkerFlags.push('-lm');
    }
    const incMatches = code.matchAll(/#include\s*<([^>]+)>/g);
    for (const m of incMatches) pushImp(m[1], 'system', true);
  } else if (language === 'python') {
    const matches = code.matchAll(/^\s*(?:from\s+([A-Za-z_][A-Za-z0-9_]*)|import\s+([A-Za-z_][A-Za-z0-9_]*))/gm);
    for (const m of matches) {
      const mod = m[1] || m[2];
      pushImp(mod, 'pip', PYTHON_STDLIB.has(mod));
    }
  } else if (language === 'javascript' || language === 'typescript') {
    const esmMatches = code.matchAll(/(?:import\s+(?:.+?\s+from\s+)?|require\s*\(\s*)['"]([^'"]+)['"]/g);
    for (const m of esmMatches) {
      const spec = m[1];
      if (spec.startsWith('.') || spec.startsWith('/')) continue;
      const clean = spec.replace(/^node:/, '').split('/')[0].startsWith('@')
        ? spec.replace(/^node:/, '').split('/').slice(0, 2).join('/')
        : spec.replace(/^node:/, '').split('/')[0];
      const isNode = spec.startsWith('node:') || NODE_BUILTINS.has(clean);
      pushImp(clean, isNode ? 'system' : 'npm', isNode);
    }
    if (language === 'typescript') {
      compilerFlags.push('--target=ES2025', '--strict');
    }
  } else if (language === 'rust') {
    compilerFlags.push('--edition=2024');
    const crates = code.matchAll(/\buse\s+([a-z_][a-z0-9_]*)::/g);
    for (const m of crates) {
      const c = m[1];
      pushImp(c, 'system', c === 'std' || c === 'core' || c === 'alloc');
    }
  } else if (language === 'go') {
    const imports = code.matchAll(/^\s*(?:import\s+)?"([^"]+)"/gm);
    for (const m of imports) {
      const p = m[1];
      pushImp(p, 'system', !p.includes('.'));
    }
  }

  return { compilerFlags, linkerFlags, detectedImports };
}

export function detectLanguageAuto(code: string, filePath?: string): AutoLangDetection {
  const sample = code.slice(0, 12_000);
  const firstLine = sample.split('\n')[0]?.trim() || '';
  const extLang = languageFromExtension(filePath);
  const scores = new Map<LanguageId, { score: number; signals: string[] }>();

  const add = (lang: LanguageId, pts: number, signal: string) => {
    const curr = scores.get(lang) || { score: 0, signals: [] };
    curr.score += pts;
    if (!curr.signals.includes(signal)) curr.signals.push(signal);
    scores.set(lang, curr);
  };

  // 1. Shebang check (highest confidence)
  let shebangLang: LanguageId | null = null;
  if (firstLine.startsWith('#!')) {
    if (/python/.test(firstLine)) {
      shebangLang = 'python';
      add('python', 95, `Shebang: ${firstLine}`);
    } else if (/node|bun|deno/.test(firstLine)) {
      shebangLang = 'javascript';
      add('javascript', 90, `Shebang: ${firstLine}`);
    } else if (/php/.test(firstLine)) {
      shebangLang = 'php';
      add('php', 95, `Shebang: ${firstLine}`);
    }
  }

  // 2. Content pattern scoring across all 14+ languages
  if (/<\?php\b/.test(sample)) add('php', 95, 'PHP opening tag <?php');
  if (/echo\s+["']|\$[a-zA-Z_]\w*\s*=|declare\s*\(\s*strict_types\s*=/.test(sample) && /\b(function|echo|return)\b/.test(sample)) {
    add('php', 30, 'PHP variable/strict syntax');
  }

  if (/cmake_minimum_required\s*\(|add_executable\s*\(|target_link_libraries\s*\(/i.test(sample)) {
    add('cmake', 95, 'CMake build directive');
  }

  if (/^\s*<!doctype\s+html/i.test(sample) || /<html\b|<head\b|<body\b|<\/div>|<\/section>/i.test(sample)) {
    add('html', 85, 'HTML5 document/markup tags');
  }

  if (/^\s*(?:@media|@import|@theme|:root|\.[\w-]+|\#[\w-]+|body|html|main)\s*\{[^}]*:[^;]+;/m.test(sample) && !/function\b|class\s+\w+\s*\{/.test(sample)) {
    add('css', 80, 'CSS selector & declaration block');
  }

  if (/^\s*(?:SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|WITH\s+\w+\s+AS)\b/im.test(sample) && /\b(?:FROM|WHERE|JOIN|GROUP\s+BY|ORDER\s+BY|VALUES)\b/i.test(sample)) {
    add('sql', 85, 'SQL query structure');
  }

  if (/\bpackage\s+main\b|\bfunc\s+\w+\s*\(|\bfmt\.Print/.test(sample)) {
    add('go', /package\s+\w+/.test(sample) ? 80 : 40, 'Go package/func syntax');
  }

  if (/\bfn\s+main\s*\(|\bprintln!\s*\(|\blet\s+mut\s+|\bpub\s+fn\s+|\bimpl\s+\w+/.test(sample)) {
    add('rust', 80, 'Rust fn/macro/mut syntax');
  }

  if (/\bpublic\s+class\s+\w+|\bSystem\.out\.print|\bpublic\s+static\s+void\s+main\s*\(/.test(sample)) {
    add('java', 85, 'Java class/main signature');
  }

  if (/\busing\s+System\s*;|\bConsole\.Write(Line)?\s*\(|\bnamespace\s+[\w.]+/.test(sample)) {
    add('csharp', 85, 'C# System/Console/namespace');
  }

  if (/\bdef\s+\w+\s*\([^)]*\)\s*:|\bif\s+__name__\s*==\s*["']__main__["']|\bimport\s+\w+|\bfrom\s+\w+\s+import\b/.test(sample)) {
    add('python', 75, 'Python def/import/main pattern');
  }
  if (/\bprint\s*\(|\bself\.|\belif\b|\bexcept\b/.test(sample)) {
    add('python', 25, 'Python builtins/keywords');
  }

  // C++ / C++20 / C++23 vs C / C23
  const hasCppHeaders = /#include\s*<(?:iostream|vector|string|algorithm|memory|map|unordered_map|ranges|concepts|span|format|expected|print|thread|numeric|cassert)>/.test(sample);
  const hasCpp23 = /#include\s*<(?:expected|print|mdspan|generator|flat_map)>|\bstd::(?:print|println|expected|unreachable|byteswap)\b/.test(sample);
  const hasCpp20 = /#include\s*<(?:ranges|concepts|span|format|coroutine|jthread|numbers|semaphore)>|\b(?:co_await|co_return|co_yield|consteval|constinit|requires\s*\(|std::ranges|std::views|std::span)\b/.test(sample);
  const hasCppSyntax = /\bstd::|\bcout\b|\btemplate\s*<|\bnamespace\b|\bnullptr\b|\bauto\s+\w+\s*=/.test(sample);

  if (hasCpp23) {
    add('cpp23', 96, 'C++23 library/feature detected');
  } else if (hasCpp20) {
    add('cpp20', 92, 'C++20 library/feature detected');
  } else if (hasCppHeaders || hasCppSyntax) {
    add('cpp23', 82, 'C++ headers/syntax (defaulting to C++23 latest)');
  }

  if (/#include\s*<(?:stdio\.h|stdlib\.h|string\.h|math\.h|stdbool\.h|stdint\.h|pthread\.h)>|\bprintf\s*\(|\bint\s+main\s*\(\s*void\s*\)/.test(sample) && !hasCppHeaders && !hasCppSyntax) {
    const hasC23 = /\bnullptr\b|\bconstexpr\b|\btypeof\b|#include\s*<stdbit\.h>|\bbool\s+\w+\s*=/.test(sample);
    add(hasC23 ? 'c23' : 'c23', 85, hasC23 ? 'ISO C23 syntax detected' : 'C standard headers/printf');
  }

  // TypeScript vs JavaScript
  const hasTsTypes = /\binterface\s+\w+\s*\{|\btype\s+\w+\s*=|\b:\s*(?:string|number|boolean|unknown|any|void|Record<|Array<|Promise<)|\bexport\s+interface\b|\bas\s+const\b/.test(sample);
  const hasJsSyntax = /\bconst\s+|\blet\s+|\bfunction\s+\w+\s*\(|console\.log\s*\(|\bexport\s+(?:default|function|const)\b/.test(sample);
  if (hasTsTypes) {
    add('typescript', 85, 'TypeScript type annotations/interfaces');
  } else if (hasJsSyntax && !/def\s+\w+\s*\(/.test(sample)) {
    add('javascript', 70, 'Modern JavaScript (ES2025) syntax');
  }

  // Valid JSON check
  const trimmed = sample.trim();
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      JSON.parse(trimmed);
      add('json', 95, 'Valid JSON structure');
    } catch {
      // ignore invalid JSON
    }
  }

  // Pick top content match
  let bestLang: LanguageId | null = null;
  let bestScore = 0;
  let bestSignals: string[] = [];

  for (const [lang, entry] of scores.entries()) {
    if (entry.score > bestScore) {
      bestLang = lang;
      bestScore = entry.score;
      bestSignals = entry.signals;
    }
  }

  let finalLang: LanguageId;
  let source: AutoLangDetection['source'];
  let confidence: number;
  let signals: string[] = bestSignals;

  if (shebangLang) {
    finalLang = shebangLang;
    source = 'shebang';
    confidence = 99;
  } else if (bestLang && bestScore >= 40) {
    finalLang = bestLang;
    source = 'content';
    confidence = Math.min(99, Math.round(bestScore));
  } else if (extLang) {
    finalLang = extLang;
    source = 'extension';
    confidence = 75;
    signals = [`Matched file extension ${getExt(filePath) || filePath}`];
  } else {
    finalLang = 'text';
    source = 'fallback';
    confidence = 40;
    signals = ['No strong language signature detected yet'];
  }

  const meta = SUPPORTED_LANGUAGES.find((l) => l.id === finalLang) || SUPPORTED_LANGUAGES[SUPPORTED_LANGUAGES.length - 1];
  const currentExt = getExt(filePath);
  const extensionMismatch = Boolean(
    filePath &&
      finalLang !== 'text' &&
      confidence >= 70 &&
      ((extLang && !isSameLanguageFamily(extLang, finalLang)) || !extLang || currentExt === '.txt')
  );

  const { compilerFlags, linkerFlags, detectedImports } = extractImportsAndFlags(finalLang, code);

  return {
    language: finalLang,
    label: meta.label,
    latestStandard: meta.latestStandard,
    confidence,
    source,
    signals,
    recommendedExtension: meta.extension,
    extensionMismatch,
    recommendedRenamePath: extensionMismatch && filePath ? buildAutoRenamePath(filePath, finalLang) : null,
    compilerFlags,
    linkerFlags,
    detectedImports,
    testFramework: TEST_FRAMEWORKS[finalLang],
  };
}
