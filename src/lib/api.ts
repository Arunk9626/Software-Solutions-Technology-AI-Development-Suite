import type {
  AutoLangDetection,
  BackupRecord,
  ChatMessage,
  DebugHistoryEntry,
  DebugTraceResult,
  DependencyItem,
  DiagnosticItem,
  ErrorLogEntry,
  ExecutionResult,
  GitStatusInfo,
  LanguageId,
  Project,
  ProjectFile,
  ProjectSummary,
  ProposedPatch,
  TestRunResult,
  ToolchainInfo,
} from '../shared/types.ts';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getToolchains: () => request<{ toolchains: ToolchainInfo[] }>('/api/toolchains'),
  autoDetect: (payload: { content: string; filePath?: string }) =>
    request<{ detection: AutoLangDetection; toolchain: ToolchainInfo | null }>('/api/auto-lang/detect', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listProjects: () => request<{ projects: ProjectSummary[] }>('/api/projects'),
  getProject: (id: string) => request<{ project: Project }>(`/api/projects/${id}`),
  createProject: (payload: {
    name: string;
    description: string;
    primaryLanguage: LanguageId;
    starterFileName: string;
    starterContent: string;
  }) =>
    request<{ project: Project }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  saveFile: (
    projectId: string,
    payload: { path: string; content: string; createPreBackup?: boolean; backupLabel?: string }
  ) =>
    request<{ file: ProjectFile; backupId?: string; quickDiagnostics: DiagnosticItem[] }>(
      `/api/projects/${projectId}/files`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),
  renameFile: (projectId: string, payload: { oldPath: string; newPath: string }) =>
    request<{ file: ProjectFile }>(`/api/projects/${projectId}/files/rename`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteFile: (projectId: string, filePath: string) =>
    request<{ ok: boolean }>(`/api/projects/${projectId}/files?path=${encodeURIComponent(filePath)}`, {
      method: 'DELETE',
    }),
  execute: (
    projectId: string,
    payload: {
      entryFile: string;
      language?: LanguageId;
      autoLang?: boolean;
      compileOnly?: boolean;
      overrideContent?: string;
    }
  ) =>
    request<{ result: ExecutionResult }>(`/api/projects/${projectId}/execute`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  debugTrace: (projectId: string, payload: { entryFile: string; breakpoints: number[] }) =>
    request<{ trace: DebugTraceResult }>(`/api/projects/${projectId}/debug/trace`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  runTests: (projectId: string, testFile?: string) =>
    request<{ testFile: string; result: TestRunResult }>(`/api/projects/${projectId}/tests/run`, {
      method: 'POST',
      body: JSON.stringify({ testFile }),
    }),
  aiAnalyze: (payload: { file: string; content: string; language: LanguageId }) =>
    request<{ diagnostics: DiagnosticItem[] }>('/api/ai/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  aiDebug: (payload: {
    projectId: string;
    file: string;
    content: string;
    language: LanguageId;
    errorContext: string;
  }) =>
    request<{ patch: ProposedPatch; historyEntry: DebugHistoryEntry }>('/api/ai/debug', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  aiUpgradeStandard: (payload: {
    file: string;
    content: string;
    language: LanguageId;
    targetStandard: string;
  }) =>
    request<{ patch: ProposedPatch }>('/api/ai/upgrade-standard', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  applyPatch: (
    projectId: string,
    payload: {
      historyId?: string;
      file: string;
      proposedCode: string;
      title: string;
      rebuildAndTest?: boolean;
      language?: LanguageId;
    }
  ) =>
    request<{
      file: ProjectFile;
      backup: BackupRecord;
      buildResult: ExecutionResult | null;
      testResult: TestRunResult | null;
      testFile: string | null;
      succeeded: boolean;
    }>(`/api/projects/${projectId}/patches/apply`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  rejectPatch: (projectId: string, historyId?: string) =>
    request<{ ok: boolean }>(`/api/projects/${projectId}/patches/reject`, {
      method: 'POST',
      body: JSON.stringify({ historyId }),
    }),
  aiGenerate: (payload: { file: string; content: string; language: LanguageId; instruction: string }) =>
    request<{ patch: ProposedPatch }>('/api/ai/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  aiComplete: (payload: { file: string; language: LanguageId; prefix: string; suffix: string }) =>
    request<{ completion: string }>('/api/ai/complete', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  aiGenerateTests: (payload: { file: string; content: string; language: LanguageId }) =>
    request<{ patch: ProposedPatch }>('/api/ai/tests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  aiChat: (payload: {
    message: string;
    file?: string;
    language?: LanguageId;
    codeContext?: string;
    diagnosticsContext?: string;
    history: Pick<ChatMessage, 'role' | 'content'>[];
  }) =>
    request<{ reply: string }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listBackups: (projectId: string) => request<{ backups: BackupRecord[] }>(`/api/projects/${projectId}/backups`),
  createBackup: (projectId: string, label: string) =>
    request<{ backup: BackupRecord }>(`/api/projects/${projectId}/backups`, {
      method: 'POST',
      body: JSON.stringify({ label }),
    }),
  restoreBackup: (projectId: string, backupId: string) =>
    request<{ project: Project }>(`/api/projects/${projectId}/backups/${backupId}/restore`, {
      method: 'POST',
    }),
  listLogs: (projectId: string) => request<{ logs: ErrorLogEntry[] }>(`/api/projects/${projectId}/logs`),
  clearLogs: (projectId: string) =>
    request<{ ok: boolean }>(`/api/projects/${projectId}/logs`, { method: 'DELETE' }),
  listHistory: (projectId: string) => request<{ history: DebugHistoryEntry[] }>(`/api/projects/${projectId}/history`),
  runTerminal: (projectId: string, command: string, approved: boolean) =>
    request<{ exitCode: number; stdout: string; stderr: string; durationMs: number }>(
      `/api/projects/${projectId}/terminal`,
      { method: 'POST', body: JSON.stringify({ command, approved }) }
    ),
  getGitStatus: (projectId: string) => request<{ status: GitStatusInfo }>(`/api/projects/${projectId}/git`),
  gitInit: (projectId: string) =>
    request<{ status: GitStatusInfo }>(`/api/projects/${projectId}/git/init`, { method: 'POST' }),
  gitCommit: (projectId: string, message: string) =>
    request<{ output: string; status: GitStatusInfo }>(`/api/projects/${projectId}/git/commit`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),
  gitSetRemote: (projectId: string, url: string) =>
    request<{ status: GitStatusInfo }>(`/api/projects/${projectId}/git/remote`, {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
  updateDependencies: (projectId: string, dependencies: DependencyItem[]) =>
    request<{ dependencies: DependencyItem[] }>(`/api/projects/${projectId}/dependencies`, {
      method: 'PUT',
      body: JSON.stringify({ dependencies }),
    }),
  encryptSnippet: (payload: { text: string; language: LanguageId }) =>
    request<{ encrypted: string; envelope: string; persistentKey: boolean }>('/api/vault/encrypt', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  decryptBlocks: (payload: { code: string }) =>
    request<{ code: string; decryptedCount: number }>('/api/vault/decrypt', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
