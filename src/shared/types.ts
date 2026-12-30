export type LanguageId =
  | 'c'
  | 'c23'
  | 'cpp'
  | 'cpp20'
  | 'cpp23'
  | 'javascript'
  | 'typescript'
  | 'python'
  | 'java'
  | 'csharp'
  | 'php'
  | 'html'
  | 'css'
  | 'sql'
  | 'go'
  | 'rust'
  | 'cmake'
  | 'json'
  | 'text';

export interface LanguageMeta {
  id: LanguageId;
  label: string;
  extension: string;
  toolchain: string;
  compilerFlag?: string;
  latestStandard: string;
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  { id: 'c23', label: 'C (C23)', extension: '.c', toolchain: 'GCC / Clang', compilerFlag: '-std=c2x', latestStandard: 'ISO C23 (-std=c2x)' },
  { id: 'c', label: 'C (C17)', extension: '.c', toolchain: 'GCC / Clang', compilerFlag: '-std=c17', latestStandard: 'ISO C17' },
  { id: 'cpp23', label: 'C++23', extension: '.cpp', toolchain: 'G++ / Clang++', compilerFlag: '-std=c++2b', latestStandard: 'ISO C++23 (-std=c++2b)' },
  { id: 'cpp20', label: 'C++20', extension: '.cpp', toolchain: 'G++ / Clang++', compilerFlag: '-std=c++20', latestStandard: 'ISO C++20' },
  { id: 'cpp', label: 'C++ (C++17)', extension: '.cpp', toolchain: 'G++ / Clang++', compilerFlag: '-std=c++17', latestStandard: 'ISO C++17' },
  { id: 'javascript', label: 'JavaScript', extension: '.js', toolchain: 'Node.js 22', latestStandard: 'ECMAScript 2025' },
  { id: 'typescript', label: 'TypeScript', extension: '.ts', toolchain: 'Node.js / TypeScript 7', latestStandard: 'TypeScript 7.0' },
  { id: 'python', label: 'Python', extension: '.py', toolchain: 'Python 3', latestStandard: 'Python 3.13 syntax (3.11 runtime)' },
  { id: 'java', label: 'Java', extension: '.java', toolchain: 'javac / JVM', latestStandard: 'Java 21 LTS' },
  { id: 'csharp', label: 'C#', extension: '.cs', toolchain: '.NET SDK', latestStandard: 'C# 13 / .NET 9' },
  { id: 'php', label: 'PHP', extension: '.php', toolchain: 'PHP CLI', latestStandard: 'PHP 8.4' },
  { id: 'html', label: 'HTML', extension: '.html', toolchain: 'HTML Validator', latestStandard: 'HTML5 Living Standard' },
  { id: 'css', label: 'CSS', extension: '.css', toolchain: 'CSS Analyzer', latestStandard: 'CSS4 / Modern CSS' },
  { id: 'sql', label: 'SQL', extension: '.sql', toolchain: 'SQL Analyzer', latestStandard: 'SQL:2023 / PostgreSQL' },
  { id: 'go', label: 'Go', extension: '.go', toolchain: 'Go Toolchain', latestStandard: 'Go 1.24' },
  { id: 'rust', label: 'Rust', extension: '.rs', toolchain: 'rustc / Cargo', latestStandard: 'Rust 2024 Edition' },
  { id: 'cmake', label: 'CMake', extension: '.cmake', toolchain: 'CMake', latestStandard: 'CMake 3.30+' },
  { id: 'json', label: 'JSON', extension: '.json', toolchain: 'JSON Validator', latestStandard: 'RFC 8259' },
  { id: 'text', label: 'Text', extension: '.txt', toolchain: 'Plain Text', latestStandard: 'UTF-8' },
];

export interface AutoLangDetection {
  language: LanguageId;
  label: string;
  latestStandard: string;
  confidence: number;
  source: 'content' | 'shebang' | 'extension' | 'fallback';
  signals: string[];
  recommendedExtension: string;
  extensionMismatch: boolean;
  recommendedRenamePath: string | null;
  compilerFlags: string[];
  linkerFlags: string[];
  detectedImports: Array<{ name: string; ecosystem: DependencyItem['ecosystem']; isStdlib: boolean }>;
  testFramework: string;
}

export interface ProjectFile {
  path: string;
  name: string;
  language: LanguageId;
  content: string;
  isTest?: boolean;
  updatedAt: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  description: string;
  primaryLanguage: LanguageId;
  fileCount: number;
  updatedAt: string;
  githubRepo?: string;
}

export interface Project extends ProjectSummary {
  files: ProjectFile[];
  dependencies: DependencyItem[];
}

export type DiagnosticSeverity = 'error' | 'warning' | 'info';
export type DiagnosticCategory =
  | 'syntax'
  | 'compiler'
  | 'runtime'
  | 'logic'
  | 'type'
  | 'security';

export interface DiagnosticItem {
  id: string;
  file: string;
  line: number;
  column: number;
  severity: DiagnosticSeverity;
  category: DiagnosticCategory;
  source: string;
  code?: string;
  message: string;
  rootCause?: string;
  suggestedFix?: string;
}

export interface DiffLine {
  type: 'context' | 'add' | 'remove';
  oldLine?: number;
  newLine?: number;
  content: string;
}

export interface ProposedPatch {
  id: string;
  file: string;
  language: LanguageId;
  title: string;
  errorSummary: string;
  rootCause: string;
  explanation: string;
  originalCode: string;
  proposedCode: string;
  diffLines: DiffLine[];
  unifiedDiff: string;
  targetLine?: number;
  autoRunTests?: boolean;
  kind: 'debug-fix' | 'generation' | 'unit-test' | 'refactor';
  createdAt: string;
}

export interface DebugVariable {
  name: string;
  value: string;
  type: string;
}

export interface DebugFrame {
  name: string;
  file: string;
  line: number;
  locals: DebugVariable[];
}

export interface DebugStep {
  stepIndex: number;
  line: number;
  file: string;
  event: 'line' | 'call' | 'return' | 'exception';
  outputSoFar: string;
  frames: DebugFrame[];
  note?: string;
}

export interface DebugTraceResult {
  mode: 'native-trace' | 'ai-trace';
  engine: string;
  steps: DebugStep[];
  stdout: string;
  stderr: string;
  hitBreakpoints: number[];
  error?: string;
}

export interface TestCaseResult {
  name: string;
  status: 'passed' | 'failed';
  durationMs: number;
  message?: string;
}

export interface TestRunResult {
  passed: number;
  failed: number;
  total: number;
  durationMs: number;
  output: string;
  mode: 'native' | 'simulated';
  cases: TestCaseResult[];
  timestamp: string;
}

export interface BackupRecord {
  id: string;
  projectId: string;
  label: string;
  reason: 'manual' | 'pre-patch' | 'restore-point';
  fileCount: number;
  createdAt: string;
  affectedFile?: string;
}

export interface ErrorLogEntry {
  id: string;
  projectId: string;
  file: string;
  line: number;
  severity: DiagnosticSeverity;
  category: DiagnosticCategory;
  source: string;
  message: string;
  timestamp: string;
}

export interface DebugHistoryEntry {
  id: string;
  projectId: string;
  file: string;
  line?: number;
  errorSummary: string;
  rootCause: string;
  status: 'proposed' | 'applied-passed' | 'applied-failed' | 'rejected' | 'applied';
  backupId?: string;
  testSummary?: string;
  timestamp: string;
}

export interface ToolchainInfo {
  id: string;
  name: string;
  command: string;
  languages: string[];
  available: boolean;
  version: string | null;
  executionMode: 'Native Sandbox' | 'AI Static & Virtual Runner';
}

export interface DependencyItem {
  name: string;
  version: string;
  ecosystem: 'npm' | 'pip' | 'cmake' | 'system';
  scope: 'runtime' | 'dev';
}

export interface ExecutionResult {
  mode: 'native' | 'simulated';
  toolchain: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
  diagnostics: DiagnosticItem[];
  sandboxLimits: {
    timeoutMs: number;
    memoryLimitMb: number;
    privileged: boolean;
  };
}

export interface GitStatusInfo {
  initialized: boolean;
  branch: string;
  remoteUrl: string;
  changes: { status: string; file: string }[];
  commits: { hash: string; author: string; date: string; message: string }[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  suggestedPatch?: ProposedPatch;
}
