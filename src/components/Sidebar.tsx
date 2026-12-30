import React, { useState } from 'react';
import {
  FileCode2,
  FilePlus2,
  FolderPlus,
  Trash2,
  AlertCircle,
  AlertTriangle,
  Info,
  Sparkles,
  Play,
  RotateCcw,
  Plus,
  Check,
  GitCommitHorizontal,
  Link2,
} from 'lucide-react';
import type {
  BackupRecord,
  DebugHistoryEntry,
  DependencyItem,
  DiagnosticItem,
  GitStatusInfo,
  Project,
  ProjectSummary,
  ToolchainInfo,
} from '../shared/types.ts';
import type { SidebarTab } from './ActivityRail.tsx';

interface SidebarProps {
  activeTab: SidebarTab;
  projects: ProjectSummary[];
  project: Project | null;
  activeFilePath: string | null;
  onSelectProject: (id: string) => void;
  onSelectFile: (path: string) => void;
  onNewFile: () => void;
  onNewProject: () => void;
  onDeleteFile: (path: string) => void;
  diagnostics: DiagnosticItem[];
  onAnalyzeFile: () => void;
  isAnalyzing: boolean;
  onJumpToDiagnostic: (d: DiagnosticItem) => void;
  onAiDebugFromDiagnostic: (d: DiagnosticItem) => void;
  debugHistory: DebugHistoryEntry[];
  onGenerateTests: () => void;
  isGeneratingTests: boolean;
  onRunTests: (testFile?: string) => void;
  isRunningTests: boolean;
  gitStatus: GitStatusInfo | null;
  onGitInit: () => void;
  onGitCommit: (msg: string) => void;
  onGitSetRemote: (url: string) => void;
  onAddDependency: (dep: DependencyItem) => void;
  onRemoveDependency: (name: string) => void;
  backups: BackupRecord[];
  onCreateBackup: (label: string) => void;
  onRestoreBackup: (backupId: string) => void;
  toolchains: ToolchainInfo[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  projects,
  project,
  activeFilePath,
  onSelectProject,
  onSelectFile,
  onNewFile,
  onNewProject,
  onDeleteFile,
  diagnostics,
  onAnalyzeFile,
  isAnalyzing,
  onJumpToDiagnostic,
  onAiDebugFromDiagnostic,
  debugHistory,
  onGenerateTests,
  isGeneratingTests,
  onRunTests,
  isRunningTests,
  gitStatus,
  onGitInit,
  onGitCommit,
  onGitSetRemote,
  onAddDependency,
  onRemoveDependency,
  backups,
  onCreateBackup,
  onRestoreBackup,
  toolchains,
}) => {
  const [commitMsg, setCommitMsg] = useState('');
  const [remoteUrl, setRemoteUrl] = useState(gitStatus?.remoteUrl || '');
  const [backupLabel, setBackupLabel] = useState('');
  const [depName, setDepName] = useState('');
  const [depVersion, setDepVersion] = useState('latest');
  const [depEco, setDepEco] = useState<DependencyItem['ecosystem']>('npm');

  const titles: Record<SidebarTab, string> = {
    explorer: 'Explorer',
    diagnostics: 'Diagnostics',
    debug: 'Debugging History',
    tests: 'Unit Tests',
    git: 'Source Control',
    dependencies: 'Dependencies',
    backups: 'Backups & Recovery',
    toolchains: 'Compilers & Toolchains',
  };

  return (
    <aside className="flex flex-col w-64 bg-panel border-r border-hairline shrink-0 overflow-hidden">
      <div className="flex items-center justify-between px-3.5 h-10 border-b border-hairline shrink-0">
        <h2 className="text-xs font-semibold text-ink truncate">{titles[activeTab]}</h2>
        {activeTab === 'explorer' && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onNewFile}
              title="New File"
              aria-label="New File"
              className="p-1 text-ink-muted hover:text-ink hover:bg-elevated rounded"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onNewProject}
              title="New Project"
              aria-label="New Project"
              className="p-1 text-ink-muted hover:text-ink hover:bg-elevated rounded"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {activeTab === 'explorer' && (
          <>
            <div>
              <div className="text-[11px] font-medium text-ink-faint mb-1.5 px-1">Active Project Files</div>
              {project && project.files.length > 0 ? (
                <ul className="space-y-0.5">
                  {project.files.map((file) => {
                    const active = file.path === activeFilePath;
                    return (
                      <li key={file.path} className="group flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onSelectFile(file.path)}
                          className={`flex-1 flex items-center gap-2 px-2 py-1.5 rounded text-left text-xs transition-colors min-w-0 ${
                            active
                              ? 'bg-accent/15 text-accent font-medium'
                              : 'text-ink-muted hover:text-ink hover:bg-elevated'
                          }`}
                        >
                          <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="font-mono truncate">{file.path}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFile(file.path)}
                          title={`Delete ${file.path}`}
                          aria-label={`Delete ${file.path}`}
                          className="opacity-0 group-hover:opacity-100 p-1 text-ink-faint hover:text-err transition-opacity shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-xs text-ink-faint px-1">No files yet. Create a file to start coding.</p>
              )}
            </div>

            <div className="pt-3 border-t border-hairline">
              <div className="text-[11px] font-medium text-ink-faint mb-1.5 px-1">Workspace Projects</div>
              <ul className="space-y-1">
                {projects.map((p) => {
                  const isCurrent = p.id === project?.id;
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => onSelectProject(p.id)}
                        className={`w-full text-left px-2 py-1.5 rounded text-xs transition-colors ${
                          isCurrent
                            ? 'bg-elevated text-ink font-medium'
                            : 'text-ink-muted hover:text-ink hover:bg-elevated/60'
                        }`}
                      >
                        <div className="truncate">{p.name}</div>
                        <div className="text-[11px] text-ink-faint tabular-nums mt-0.5">
                          {p.primaryLanguage.toUpperCase()} · {p.fileCount} files
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </>
        )}

        {activeTab === 'diagnostics' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={onAnalyzeFile}
              disabled={!activeFilePath || isAnalyzing}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isAnalyzing ? 'Analyzing File…' : 'Analyze Active File'}
            </button>
            {diagnostics.length === 0 ? (
              <p className="text-xs text-ink-faint leading-relaxed">
                No diagnostics reported yet. Run your code or click Analyze Active File to check for syntax, compiler, type, logic, and security issues.
              </p>
            ) : (
              <ul className="divide-y divide-hairline">
                {diagnostics.map((d) => (
                  <li key={d.id} className="py-2.5 space-y-1.5">
                    <button
                      type="button"
                      onClick={() => onJumpToDiagnostic(d)}
                      className="w-full text-left space-y-1"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-medium">
                        {d.severity === 'error' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-err shrink-0" />
                        ) : d.severity === 'warning' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-warn shrink-0" />
                        ) : (
                          <Info className="w-3.5 h-3.5 text-accent shrink-0" />
                        )}
                        <span className="font-mono text-ink truncate">
                          {d.file}:{d.line}
                        </span>
                      </div>
                      <div className="text-[11px] text-ink-faint capitalize">
                        {d.category} · {d.source}
                      </div>
                      <p className="text-xs text-ink-muted leading-snug">{d.message}</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onAiDebugFromDiagnostic(d)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
                    >
                      Propose AI Fix
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {activeTab === 'debug' && (
          <div className="space-y-2">
            {debugHistory.length === 0 ? (
              <p className="text-xs text-ink-faint leading-relaxed">
                Debugging sessions, root-cause findings, and patch outcomes will appear here.
              </p>
            ) : (
              <ul className="divide-y divide-hairline">
                {debugHistory.map((h) => (
                  <li key={h.id} className="py-2.5 space-y-1">
                    <div className="text-xs font-mono text-ink truncate">
                      {h.file}{h.line ? `:${h.line}` : ''}
                    </div>
                    <p className="text-xs text-ink-muted leading-snug">{h.errorSummary}</p>
                    <div className="text-[11px] text-ink-faint">
                      {h.status === 'applied-passed'
                        ? 'Applied · Verified Pass'
                        : h.status === 'applied-failed'
                        ? 'Applied · Needs Review'
                        : h.status === 'rejected'
                        ? 'Rejected'
                        : h.status === 'applied'
                        ? 'Applied'
                        : 'Awaiting Approval'}
                      {h.testSummary ? ` · ${h.testSummary}` : ''}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {activeTab === 'tests' && (
          <div className="space-y-3">
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onGenerateTests}
                disabled={!activeFilePath || isGeneratingTests}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isGeneratingTests ? 'Generating Tests…' : 'Generate Unit Tests'}
              </button>
              <button
                type="button"
                onClick={() => onRunTests()}
                disabled={isRunningTests}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink bg-elevated hover:bg-hover border border-hairline rounded-md disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                {isRunningTests ? 'Running Suite…' : 'Run All Tests'}
              </button>
            </div>
            <div className="pt-2 border-t border-hairline">
              <div className="text-[11px] font-medium text-ink-faint mb-1.5">Detected Test Files</div>
              {project?.files.filter((f) => f.isTest).length ? (
                <ul className="space-y-1">
                  {project.files
                    .filter((f) => f.isTest)
                    .map((tf) => (
                      <li key={tf.path} className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => onSelectFile(tf.path)}
                          className="font-mono text-ink-muted hover:text-ink truncate"
                        >
                          {tf.path}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRunTests(tf.path)}
                          title={`Run ${tf.path}`}
                          className="text-accent hover:underline shrink-0"
                        >
                          Run
                        </button>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="text-xs text-ink-faint">No test files yet. Generate unit tests for the active file.</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'git' && (
          <div className="space-y-4">
            {!gitStatus?.initialized ? (
              <div className="space-y-2">
                <p className="text-xs text-ink-muted leading-relaxed">
                  Initialize a Git repository inside this project sandbox to track changes, commit snapshots, and connect a GitHub remote.
                </p>
                <button
                  type="button"
                  onClick={onGitInit}
                  className="w-full px-3 py-1.5 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md"
                >
                  Initialize Repository
                </button>
              </div>
            ) : (
              <>
                <div className="text-xs text-ink-muted">
                  Branch: <span className="font-mono text-ink font-medium">{gitStatus.branch}</span>
                </div>
                <div className="space-y-2">
                  <input
                    type="text"
                    value={commitMsg}
                    onChange={(e) => setCommitMsg(e.target.value)}
                    placeholder="Commit message"
                    className="w-full px-2.5 py-1.5 text-xs bg-elevated border border-hairline rounded-md text-ink focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    disabled={!commitMsg.trim()}
                    onClick={() => {
                      onGitCommit(commitMsg.trim());
                      setCommitMsg('');
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md disabled:opacity-50"
                  >
                    <GitCommitHorizontal className="w-3.5 h-3.5" />
                    Commit Changes
                  </button>
                </div>

                <div className="pt-2 border-t border-hairline space-y-2">
                  <div className="text-[11px] font-medium text-ink-faint">GitHub Remote URL</div>
                  <input
                    type="url"
                    value={remoteUrl}
                    onChange={(e) => setRemoteUrl(e.target.value)}
                    placeholder="https://github.com/org/repo.git"
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-elevated border border-hairline rounded-md text-ink focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    disabled={!remoteUrl.trim()}
                    onClick={() => onGitSetRemote(remoteUrl.trim())}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink bg-elevated hover:bg-hover border border-hairline rounded-md disabled:opacity-50"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Save Remote
                  </button>
                </div>

                <div className="pt-2 border-t border-hairline">
                  <div className="text-[11px] font-medium text-ink-faint mb-1.5">
                    Pending Changes ({gitStatus.changes.length})
                  </div>
                  {gitStatus.changes.length === 0 ? (
                    <p className="text-xs text-ink-faint">Working tree clean.</p>
                  ) : (
                    <ul className="space-y-1 text-xs font-mono">
                      {gitStatus.changes.map((c) => (
                        <li key={`${c.status}-${c.file}`} className="flex justify-between gap-2 text-ink-muted">
                          <span className="truncate">{c.file}</span>
                          <span className="text-warn shrink-0">{c.status}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {gitStatus.commits.length > 0 && (
                  <div className="pt-2 border-t border-hairline">
                    <div className="text-[11px] font-medium text-ink-faint mb-1.5">Recent Commits</div>
                    <ul className="space-y-2 text-xs">
                      {gitStatus.commits.map((cm) => (
                        <li key={cm.hash}>
                          <div className="text-ink truncate">{cm.message}</div>
                          <div className="text-[11px] text-ink-faint font-mono tabular-nums">
                            {cm.hash} · {cm.date}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === 'dependencies' && (
          <div className="space-y-3">
            <div className="space-y-2">
              <input
                type="text"
                value={depName}
                onChange={(e) => setDepName(e.target.value)}
                placeholder="Package name"
                className="w-full px-2.5 py-1.5 text-xs bg-elevated border border-hairline rounded-md text-ink focus:outline-none focus:border-accent"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={depVersion}
                  onChange={(e) => setDepVersion(e.target.value)}
                  placeholder="Version"
                  className="px-2 py-1.5 text-xs font-mono bg-elevated border border-hairline rounded-md text-ink focus:outline-none focus:border-accent"
                />
                <select
                  value={depEco}
                  onChange={(e) => setDepEco(e.target.value as DependencyItem['ecosystem'])}
                  className="px-2 py-1.5 text-xs bg-elevated border border-hairline rounded-md text-ink focus:outline-none focus:border-accent"
                >
                  <option value="npm">npm</option>
                  <option value="pip">pip</option>
                  <option value="cmake">cmake</option>
                  <option value="system">system</option>
                </select>
              </div>
              <button
                type="button"
                disabled={!depName.trim()}
                onClick={() => {
                  onAddDependency({
                    name: depName.trim(),
                    version: depVersion.trim() || 'latest',
                    ecosystem: depEco,
                    scope: 'runtime',
                  });
                  setDepName('');
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Dependency
              </button>
            </div>
            <ul className="divide-y divide-hairline pt-2">
              {project?.dependencies.map((d) => (
                <li key={`${d.ecosystem}-${d.name}`} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-ink truncate">{d.name}</div>
                    <div className="text-[11px] text-ink-faint tabular-nums">
                      {d.version} · {d.ecosystem}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveDependency(d.name)}
                    className="p-1 text-ink-faint hover:text-err shrink-0"
                    title="Remove dependency"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
              {!project?.dependencies.length && (
                <li className="text-xs text-ink-faint py-2">No dependencies recorded.</li>
              )}
            </ul>
          </div>
        )}

        {activeTab === 'backups' && (
          <div className="space-y-3">
            <div className="space-y-2">
              <input
                type="text"
                value={backupLabel}
                onChange={(e) => setBackupLabel(e.target.value)}
                placeholder="Snapshot label (optional)"
                className="w-full px-2.5 py-1.5 text-xs bg-elevated border border-hairline rounded-md text-ink focus:outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={() => {
                  onCreateBackup(backupLabel.trim());
                  setBackupLabel('');
                }}
                className="w-full px-3 py-1.5 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md"
              >
                Create Recovery Point
              </button>
            </div>
            <ul className="divide-y divide-hairline">
              {backups.map((b) => (
                <li key={b.id} className="py-2.5 space-y-1.5">
                  <div className="text-xs font-medium text-ink">{b.label}</div>
                  <div className="text-[11px] text-ink-faint tabular-nums">
                    {b.fileCount} files · {new Date(b.createdAt).toLocaleString()}
                  </div>
                  <button
                    type="button"
                    onClick={() => onRestoreBackup(b.id)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restore Snapshot
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {activeTab === 'toolchains' && (
          <ul className="divide-y divide-hairline">
            {toolchains.map((tc) => (
              <li key={tc.id} className="py-2.5 space-y-0.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-ink">{tc.name}</span>
                  <span className={tc.available ? 'text-ok text-[11px] font-medium' : 'text-ink-faint text-[11px]'}>
                    {tc.available ? (
                      <span className="inline-flex items-center gap-0.5">
                        <Check className="w-3 h-3" /> Native
                      </span>
                    ) : (
                      'AI Analyzer'
                    )}
                  </span>
                </div>
                <div className="text-[11px] text-ink-faint">{tc.languages.join(', ')}</div>
                {tc.version && (
                  <div className="text-[11px] font-mono text-ink-faint truncate">{tc.version}</div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
};
