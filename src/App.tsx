/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Save, Sparkles, X, Lock, Unlock } from 'lucide-react';
import { api } from './lib/api.ts';
import {
  SUPPORTED_LANGUAGES,
  type BackupRecord,
  type ChatMessage,
  type DebugHistoryEntry,
  type DebugTraceResult,
  type DependencyItem,
  type DiagnosticItem,
  type ErrorLogEntry,
  type ExecutionResult,
  type GitStatusInfo,
  type LanguageId,
  type Project,
  type ProjectSummary,
  type ProposedPatch,
  type TestRunResult,
  type ToolchainInfo,
} from './shared/types.ts';
import { detectLanguageAuto } from './shared/autoLang.ts';
import { TopBar } from './components/TopBar.tsx';
import { ActivityRail, type SidebarTab } from './components/ActivityRail.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { CodeEditor } from './components/CodeEditor.tsx';
import { BottomWorkbench, type BottomTab } from './components/BottomWorkbench.tsx';
import {
  AIAssistantDrawer,
  type DebugWorkflowStatus,
} from './components/AIAssistantDrawer.tsx';
import { DiffReviewModal } from './components/DiffReviewModal.tsx';
import { DocsModal } from './components/DocsModal.tsx';
import { NewFileModal, NewProjectModal } from './components/Modals.tsx';

const INITIAL_WORKFLOW: DebugWorkflowStatus = {
  detected: 'idle',
  located: 'idle',
  rootCause: 'idle',
  proposed: 'idle',
  diffShown: 'idle',
  approved: 'idle',
  rebuiltTested: 'idle',
  reported: 'idle',
};

interface TerminalEntry {
  id: string;
  command: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activeFilePath, setActiveFilePath] = useState<string | null>(null);
  const [dirtyMap, setDirtyMap] = useState<Record<string, string>>({});
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('explorer');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(true);
  const [bottomTab, setBottomTab] = useState<BottomTab>('output');

  const [toolchains, setToolchains] = useState<ToolchainInfo[]>([]);
  const [diagnostics, setDiagnostics] = useState<DiagnosticItem[]>([]);
  const [executionResult, setExecutionResult] = useState<ExecutionResult | null>(null);
  const [breakpoints, setBreakpoints] = useState<Record<string, number[]>>({});
  const [debugTrace, setDebugTrace] = useState<DebugTraceResult | null>(null);
  const [debugStepIndex, setDebugStepIndex] = useState(0);
  const [testResult, setTestResult] = useState<TestRunResult | null>(null);
  const [testFileName, setTestFileName] = useState<string | null>(null);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [errorLogs, setErrorLogs] = useState<ErrorLogEntry[]>([]);
  const [debugHistory, setDebugHistory] = useState<DebugHistoryEntry[]>([]);
  const [gitStatus, setGitStatus] = useState<GitStatusInfo | null>(null);

  const [cursor, setCursor] = useState({ line: 1, col: 1, offset: 0 });
  const [selection, setSelection] = useState<{ from: number; to: number; text: string }>({ from: 0, to: 0, text: '' });
  const [jumpToLine, setJumpToLine] = useState<{ line: number; seq: number } | null>(null);
  const [workflowStatus, setWorkflowStatus] = useState<DebugWorkflowStatus>(INITIAL_WORKFLOW);
  const [pendingPatch, setPendingPatch] = useState<{ patch: ProposedPatch; historyId?: string } | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [terminalLines, setTerminalLines] = useState<TerminalEntry[]>([]);
  const [pendingCommand, setPendingCommand] = useState<string | null>(null);

  const [isRunning, setIsRunning] = useState(false);
  const [isDebugging, setIsDebugging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isDebuggingAi, setIsDebuggingAi] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingTests, setIsGeneratingTests] = useState(false);
  const [isRunningTests, setIsRunningTests] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isChatting, setIsChatting] = useState(false);
  const [isApplyingPatch, setIsApplyingPatch] = useState(false);
  const [isRunningTerminal, setIsRunningTerminal] = useState(false);

  const [showNewFile, setShowNewFile] = useState(false);
  const [showNewProject, setShowNewProject] = useState(false);
  const [showDocs, setShowDocs] = useState(false);
  const [autoLangEnabled, setAutoLangEnabled] = useState(true);
  const [manualLangOverride, setManualLangOverride] = useState<LanguageId | null>(null);
  const [isUpgrading, setIsUpgrading] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err' | 'info'; text: string } | null>(null);

  const showNotice = useCallback((text: string, kind: 'ok' | 'err' | 'info' = 'info') => {
    setNotice({ kind, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }, []);

  // Sync dual-theme root class
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const loadProjectAux = useCallback(async (projectId: string) => {
    try {
      const [bkRes, logRes, histRes, gitRes] = await Promise.all([
        api.listBackups(projectId),
        api.listLogs(projectId),
        api.listHistory(projectId),
        api.getGitStatus(projectId),
      ]);
      setBackups(bkRes.backups);
      setErrorLogs(logRes.logs);
      setDebugHistory(histRes.history);
      setGitStatus(gitRes.status);
    } catch {
      // Auxiliary panels stay resilient
    }
  }, []);

  const loadProject = useCallback(
    async (projectId: string) => {
      try {
        const res = await api.getProject(projectId);
        setProject(res.project);
        const first = res.project.files[0]?.path ?? null;
        setActiveFilePath(first);
        setOpenTabs(first ? [first] : []);
        setDirtyMap({});
        setDiagnostics([]);
        setExecutionResult(null);
        setDebugTrace(null);
        setDebugStepIndex(0);
        setTestResult(null);
        setWorkflowStatus(INITIAL_WORKFLOW);
        setTerminalLines([]);
        setPendingCommand(null);
        await loadProjectAux(projectId);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Failed to load project', 'err');
      }
    },
    [loadProjectAux, showNotice]
  );

  // Initial load
  useEffect(() => {
    Promise.all([api.listProjects(), api.getToolchains()])
      .then(async ([projRes, tcRes]) => {
        setProjects(projRes.projects);
        setToolchains(tcRes.toolchains);
        if (projRes.projects[0]) {
          await loadProject(projRes.projects[0].id);
        }
      })
      .catch((err) => {
        showNotice(err instanceof Error ? err.message : 'Failed to initialize workspace', 'err');
      });
  }, [loadProject, showNotice]);

  const activeFile = useMemo(() => {
    if (!project || !activeFilePath) return null;
    return project.files.find((f) => f.path === activeFilePath) ?? null;
  }, [project, activeFilePath]);

  const activeContent = useMemo(() => {
    if (!activeFile) return '';
    return dirtyMap[activeFile.path] !== undefined ? dirtyMap[activeFile.path] : activeFile.content;
  }, [activeFile, dirtyMap]);

  const isActiveDirty = activeFile ? dirtyMap[activeFile.path] !== undefined : false;

  const autoDetection = useMemo(() => {
    if (!activeFile) return null;
    return detectLanguageAuto(activeContent, activeFile.path);
  }, [activeFile, activeContent]);

  const effectiveLanguage: LanguageId = useMemo(() => {
    if (!activeFile) return 'text';
    if (!autoLangEnabled && manualLangOverride) return manualLangOverride;
    if (autoLangEnabled && autoDetection && autoDetection.language !== 'text') {
      return autoDetection.language;
    }
    return activeFile.language;
  }, [activeFile, autoLangEnabled, manualLangOverride, autoDetection]);

  const activeFileDiagnostics = useMemo(() => {
    if (!activeFilePath) return [];
    return diagnostics.filter((d) => d.file === activeFilePath || d.file === activeFile?.name);
  }, [diagnostics, activeFilePath, activeFile?.name]);

  const activeDebugLine = useMemo(() => {
    if (!debugTrace || !activeFilePath) return null;
    const step = debugTrace.steps[debugStepIndex];
    if (!step) return null;
    return step.file === activeFilePath || step.file === activeFile?.name ? step.line : null;
  }, [debugTrace, debugStepIndex, activeFilePath, activeFile?.name]);

  const handleSelectFile = useCallback((filePath: string) => {
    setActiveFilePath(filePath);
    setOpenTabs((prev) => (prev.includes(filePath) ? prev : [...prev, filePath]));
  }, []);

  const handleCloseTab = (filePath: string) => {
    setOpenTabs((prev) => {
      const next = prev.filter((t) => t !== filePath);
      if (activeFilePath === filePath) {
        setActiveFilePath(next[next.length - 1] ?? null);
      }
      return next;
    });
  };

  const handleSaveActive = useCallback(async () => {
    if (!project || !activeFile) return;
    const content = dirtyMap[activeFile.path] ?? activeFile.content;
    try {
      const res = await api.saveFile(project.id, { path: activeFile.path, content });
      setProject((prev) =>
        prev
          ? {
              ...prev,
              files: prev.files.map((f) => (f.path === activeFile.path ? res.file : f)),
            }
          : prev
      );
      setDirtyMap((prev) => {
        const next = { ...prev };
        delete next[activeFile.path];
        return next;
      });
      if (res.quickDiagnostics.length > 0) {
        setDiagnostics((prev) => {
          const rest = prev.filter((d) => d.file !== activeFile.path);
          return [...rest, ...res.quickDiagnostics];
        });
      }
      showNotice(`Saved ${activeFile.path}`, 'ok');
      api.getGitStatus(project.id).then((g) => setGitStatus(g.status)).catch(() => {});
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Save failed', 'err');
    }
  }, [project, activeFile, dirtyMap, showNotice]);

  const handleExecute = useCallback(
    async (compileOnly: boolean) => {
      if (!project || !activeFile) return;
      setIsRunning(true);
      setBottomTab('output');
      try {
        const override = dirtyMap[activeFile.path];
        const res = await api.execute(project.id, {
          entryFile: activeFile.path,
          language: effectiveLanguage,
          autoLang: autoLangEnabled,
          compileOnly,
          overrideContent: override,
        });
        setExecutionResult(res.result);
        setDiagnostics(res.result.diagnostics);
        if (res.result.diagnostics.length > 0) {
          setWorkflowStatus({
            ...INITIAL_WORKFLOW,
            detected: 'done',
            located: 'done',
            summaryMessage: `${res.result.diagnostics.length} issue(s) found. Click Start AI Debug Session to analyze root cause and review a patch.`,
          });
          setBottomTab(res.result.exitCode !== 0 ? 'problems' : 'output');
          const logsRes = await api.listLogs(project.id);
          setErrorLogs(logsRes.logs);
        } else if (res.result.exitCode === 0) {
          showNotice(compileOnly ? 'Build succeeded' : 'Execution finished cleanly', 'ok');
        }
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Execution failed', 'err');
      } finally {
        setIsRunning(false);
      }
    },
    [project, activeFile, dirtyMap, effectiveLanguage, autoLangEnabled, showNotice]
  );

  const handleDebugTrace = useCallback(async () => {
    if (!project || !activeFile) return;
    setIsDebugging(true);
    setBottomTab('debugger');
    try {
      // Save unsaved edits before tracing so trace matches disk
      if (dirtyMap[activeFile.path] !== undefined) {
        await api.saveFile(project.id, { path: activeFile.path, content: dirtyMap[activeFile.path] });
      }
      const res = await api.debugTrace(project.id, {
        entryFile: activeFile.path,
        breakpoints: breakpoints[activeFile.path] || [],
      });
      setDebugTrace(res.trace);
      const firstBpIdx =
        res.trace.hitBreakpoints.length > 0
          ? res.trace.steps.findIndex((s) => res.trace.hitBreakpoints.includes(s.line))
          : 0;
      const startIdx = firstBpIdx >= 0 ? firstBpIdx : 0;
      setDebugStepIndex(startIdx);
      const stepLine = res.trace.steps[startIdx]?.line;
      if (stepLine) {
        setJumpToLine({ line: stepLine, seq: Date.now() });
      }
      showNotice(`Debug trace ready (${res.trace.steps.length} steps)`, 'ok');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Debug trace failed', 'err');
    } finally {
      setIsDebugging(false);
    }
  }, [project, activeFile, breakpoints, dirtyMap, showNotice]);

  const handleAnalyzeFile = useCallback(async () => {
    if (!activeFile) return;
    setIsAnalyzing(true);
    setSidebarTab('diagnostics');
    setBottomTab('problems');
    try {
      const res = await api.aiAnalyze({
        file: activeFile.path,
        content: activeContent,
        language: effectiveLanguage,
      });
      setDiagnostics(res.diagnostics);
      if (res.diagnostics.length > 0) {
        setWorkflowStatus({
          ...INITIAL_WORKFLOW,
          detected: 'done',
          located: 'done',
          summaryMessage: `Found ${res.diagnostics.length} diagnostic(s) in ${activeFile.path}.`,
        });
        showNotice(`Detected ${res.diagnostics.length} diagnostic(s)`, 'info');
      } else {
        showNotice('No issues found in this file', 'ok');
      }
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Analysis failed', 'err');
    } finally {
      setIsAnalyzing(false);
    }
  }, [activeFile, activeContent, effectiveLanguage, showNotice]);

  const handleStartAiDebug = useCallback(
    async (customContext?: string) => {
      if (!project || !activeFile) return;
      setIsDebuggingAi(true);
      setAiDrawerOpen(true);
      setWorkflowStatus({
        ...INITIAL_WORKFLOW,
        detected: 'done',
        located: 'active',
        summaryMessage: 'Analyzing source code and error context…',
      });

      const context =
        customContext ||
        [
          executionResult?.stderr || '',
          ...activeFileDiagnostics.map((d) => `Line ${d.line} [${d.severity}/${d.category}]: ${d.message}`),
        ]
          .filter(Boolean)
          .join('\n');

      try {
        const res = await api.aiDebug({
          projectId: project.id,
          file: activeFile.path,
          content: activeContent,
          language: effectiveLanguage,
          errorContext: context,
        });
        setWorkflowStatus({
          ...INITIAL_WORKFLOW,
          detected: 'done',
          located: 'done',
          rootCause: 'done',
          proposed: 'done',
          diffShown: 'done',
          approved: 'active',
          summaryMessage: `Proposed fix for ${res.patch.file} line ${res.patch.targetLine}. Review the diff and approve to apply.`,
        });
        setPendingPatch({ patch: res.patch, historyId: res.historyEntry.id });
        const hist = await api.listHistory(project.id);
        setDebugHistory(hist.history);
      } catch (err) {
        setWorkflowStatus({
          ...INITIAL_WORKFLOW,
          detected: 'failed',
          summaryMessage: err instanceof Error ? err.message : 'AI debugging failed.',
        });
        showNotice(err instanceof Error ? err.message : 'AI debugging failed', 'err');
      } finally {
        setIsDebuggingAi(false);
      }
    },
    [project, activeFile, activeContent, executionResult, activeFileDiagnostics, showNotice]
  );

  const handleApprovePatch = async (rebuildAndTest: boolean) => {
    if (!project || !pendingPatch) return;
    setIsApplyingPatch(true);
    try {
      const res = await api.applyPatch(project.id, {
        historyId: pendingPatch.historyId,
        file: pendingPatch.patch.file,
        proposedCode: pendingPatch.patch.proposedCode,
        title: pendingPatch.patch.title,
        rebuildAndTest,
        language: pendingPatch.patch.language,
      });

      // Refresh full project state so newly created test files or updated files appear immediately
      const refreshed = await api.getProject(project.id);
      setProject(refreshed.project);
      setDirtyMap((prev) => {
        const next = { ...prev };
        delete next[pendingPatch.patch.file];
        return next;
      });
      handleSelectFile(res.file.path);

      if (res.buildResult) {
        setExecutionResult(res.buildResult);
        setDiagnostics(res.buildResult.diagnostics);
      }
      if (res.testResult) {
        setTestResult(res.testResult);
        setTestFileName(res.testFile);
        setBottomTab('tests');
      }

      setWorkflowStatus({
        detected: 'done',
        located: 'done',
        rootCause: 'done',
        proposed: 'done',
        diffShown: 'done',
        approved: 'done',
        rebuiltTested: rebuildAndTest ? (res.succeeded ? 'done' : 'failed') : 'idle',
        reported: 'done',
        summaryMessage: rebuildAndTest
          ? res.succeeded
            ? `Patch applied with backup (${res.backup.label}). Rebuild and tests passed.`
            : 'Patch applied with backup, but rebuild or tests reported issues.'
          : `Patch applied with recovery backup (${res.backup.label}).`,
      });

      setPendingPatch(null);
      await loadProjectAux(project.id);
      showNotice(
        res.succeeded ? 'Patch applied and verified' : 'Patch applied — check build/test output',
        res.succeeded ? 'ok' : 'info'
      );
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Failed to apply patch', 'err');
    } finally {
      setIsApplyingPatch(false);
    }
  };

  const handleRejectPatch = async () => {
    if (!project || !pendingPatch) return;
    await api.rejectPatch(project.id, pendingPatch.historyId).catch(() => {});
    setPendingPatch(null);
    setWorkflowStatus((prev) => ({
      ...prev,
      approved: 'failed',
      summaryMessage: 'Proposed patch rejected. No source files were modified.',
    }));
    const hist = await api.listHistory(project.id);
    setDebugHistory(hist.history);
    showNotice('Patch rejected — source file unchanged', 'info');
  };

  const handleGenerateCode = async (instruction: string) => {
    if (!activeFile) return;
    setIsGenerating(true);
    try {
      const res = await api.aiGenerate({
        file: activeFile.path,
        content: activeContent,
        language: effectiveLanguage,
        instruction,
      });
      setPendingPatch({ patch: res.patch });
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Code generation failed', 'err');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRequestCompletion = useCallback(
    async (explicitOffset?: number) => {
      if (!activeFile) return;
      setIsCompleting(true);
      try {
        const offset = explicitOffset ?? cursor.offset;
        const prefix = activeContent.slice(0, offset);
        const suffix = activeContent.slice(offset);
        const res = await api.aiComplete({
          file: activeFile.path,
          language: effectiveLanguage,
          prefix,
          suffix,
        });
        if (res.completion) {
          const next = prefix + res.completion + suffix;
          setDirtyMap((prev) => ({ ...prev, [activeFile.path]: next }));
          showNotice('Inserted AI code completion at cursor', 'ok');
        }
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Completion failed', 'err');
      } finally {
        setIsCompleting(false);
      }
    },
    [activeFile, activeContent, cursor.offset, showNotice]
  );

  const handleGenerateTests = async () => {
    if (!activeFile) return;
    setIsGeneratingTests(true);
    try {
      const res = await api.aiGenerateTests({
        file: activeFile.path,
        content: activeContent,
        language: effectiveLanguage,
      });
      setPendingPatch({ patch: res.patch });
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Test generation failed', 'err');
    } finally {
      setIsGeneratingTests(false);
    }
  };

  const handleRunTests = async (specificFile?: string) => {
    if (!project) return;
    setIsRunningTests(true);
    setBottomTab('tests');
    try {
      const res = await api.runTests(project.id, specificFile);
      setTestFileName(res.testFile);
      setTestResult(res.result);
      showNotice(
        `Tests finished: ${res.result.passed}/${res.result.total} passed`,
        res.result.failed === 0 ? 'ok' : 'err'
      );
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'No runnable tests found', 'err');
    } finally {
      setIsRunningTests(false);
    }
  };

  const handleSendChat = async (text: string) => {
    const userMsg: ChatMessage = {
      id: `m-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsChatting(true);
    try {
      const res = await api.aiChat({
        message: text,
        file: activeFile?.path,
        language: activeFile?.language,
        codeContext: activeContent,
        diagnosticsContext: diagnostics.map((d) => `${d.file}:${d.line} ${d.message}`).join('\n'),
        history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Assistant error', 'err');
    } finally {
      setIsChatting(false);
    }
  };

  const handleApproveCommand = async () => {
    if (!project || !pendingCommand) return;
    setIsRunningTerminal(true);
    try {
      const res = await api.runTerminal(project.id, pendingCommand, true);
      setTerminalLines((prev) => [
        ...prev,
        { id: `t-${Date.now()}`, command: pendingCommand, ...res },
      ]);
      setPendingCommand(null);
    } catch (err) {
      setTerminalLines((prev) => [
        ...prev,
        {
          id: `t-${Date.now()}`,
          command: pendingCommand,
          stdout: '',
          stderr: err instanceof Error ? err.message : 'Command blocked',
          exitCode: 1,
          durationMs: 0,
        },
      ]);
      setPendingCommand(null);
    } finally {
      setIsRunningTerminal(false);
    }
  };

  const handleCreateFile = async (relPath: string, content: string) => {
    if (!project) return;
    try {
      const res = await api.saveFile(project.id, { path: relPath, content });
      const refreshed = await api.getProject(project.id);
      setProject(refreshed.project);
      handleSelectFile(res.file.path);
      setShowNewFile(false);
      showNotice(`Created ${res.file.path}`, 'ok');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Failed to create file', 'err');
    }
  };

  const handleCreateProject = async (payload: {
    name: string;
    description: string;
    primaryLanguage: LanguageId;
    starterFileName: string;
    starterContent: string;
  }) => {
    try {
      const res = await api.createProject(payload);
      const listRes = await api.listProjects();
      setProjects(listRes.projects);
      setShowNewProject(false);
      await loadProject(res.project.id);
      showNotice(`Created project "${res.project.name}"`, 'ok');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Failed to create project', 'err');
    }
  };

  const handleDeleteFile = async (relPath: string) => {
    if (!project) return;
    try {
      await api.deleteFile(project.id, relPath);
      const refreshed = await api.getProject(project.id);
      setProject(refreshed.project);
      handleCloseTab(relPath);
      await loadProjectAux(project.id);
      showNotice(`Deleted ${relPath} (backup saved)`, 'info');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Delete failed', 'err');
    }
  };

  const handleCreateBackup = async (label: string) => {
    if (!project) return;
    try {
      await api.createBackup(project.id, label || `Recovery Point ${new Date().toLocaleTimeString()}`);
      const bk = await api.listBackups(project.id);
      setBackups(bk.backups);
      showNotice('Recovery backup created', 'ok');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Backup failed', 'err');
    }
  };

  const handleRestoreBackup = async (backupId: string) => {
    if (!project) return;
    try {
      const res = await api.restoreBackup(project.id, backupId);
      setProject(res.project);
      setDirtyMap({});
      await loadProjectAux(project.id);
      showNotice('Project restored from backup snapshot', 'ok');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Restore failed', 'err');
    }
  };

  const handleJumpToLine = (file: string, line: number) => {
    if (project) {
      const match = project.files.find((f) => f.path === file || f.name === file);
      if (match) handleSelectFile(match.path);
    }
    setJumpToLine({ line, seq: Date.now() });
  };

  const handleToggleBreakpoint = (line: number) => {
    if (!activeFilePath) return;
    setBreakpoints((prev) => {
      const existing = prev[activeFilePath] || [];
      const next = existing.includes(line)
        ? existing.filter((l) => l !== line)
        : [...existing, line].sort((a, b) => a - b);
      return { ...prev, [activeFilePath]: next };
    });
  };

  const hasEncryptedBlocks = activeContent.includes('@SST_ENC:v1:');

  const handleEncryptSelection = async () => {
    if (!activeFile || !selection.text) {
      showNotice('Select any code block inside the editor to encrypt it.', 'info');
      return;
    }
    try {
      const res = await api.encryptSnippet({
        text: selection.text,
        language: effectiveLanguage,
      });
      const updated =
        activeContent.slice(0, selection.from) + res.encrypted + activeContent.slice(selection.to);
      setDirtyMap((prev) => ({ ...prev, [activeFile.path]: updated }));
      setSelection({ from: 0, to: 0, text: '' });
      showNotice(
        res.persistentKey
          ? 'Selected block encrypted with AES-256-GCM.'
          : 'Selected block encrypted (session key — set SST_VAULT_KEY in Secrets for persistence across restarts).',
        'ok'
      );
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Encryption failed', 'err');
    }
  };

  const handleDecryptFile = async () => {
    if (!activeFile) return;
    try {
      const res = await api.decryptBlocks({ code: activeContent });
      if (res.decryptedCount === 0) {
        showNotice('No encrypted @SST_ENC blocks found in this file.', 'info');
        return;
      }
      setDirtyMap((prev) => ({ ...prev, [activeFile.path]: res.code }));
      showNotice(`Decrypted ${res.decryptedCount} encrypted block(s).`, 'ok');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Decryption failed', 'err');
    }
  };

  const handleAutoRenameExtension = async () => {
    if (!project || !activeFile || !autoDetection?.recommendedRenamePath) return;
    try {
      const newPath = autoDetection.recommendedRenamePath;
      if (dirtyMap[activeFile.path] !== undefined) {
        await api.saveFile(project.id, { path: activeFile.path, content: dirtyMap[activeFile.path] });
      }
      const res = await api.renameFile(project.id, {
        oldPath: activeFile.path,
        newPath,
      });
      const refreshed = await api.getProject(project.id);
      setProject(refreshed.project);
      setOpenTabs((prev) => prev.map((t) => (t === activeFile.path ? res.file.path : t)));
      setActiveFilePath(res.file.path);
      setDirtyMap((prev) => {
        const next = { ...prev };
        delete next[activeFile.path];
        return next;
      });
      await loadProjectAux(project.id);
      showNotice(`Renamed to ${res.file.path} (backup saved)`, 'ok');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Rename failed', 'err');
    }
  };

  const handleUpgradeStandard = async () => {
    if (!activeFile || !autoDetection) return;
    setIsUpgrading(true);
    try {
      const res = await api.aiUpgradeStandard({
        file: activeFile.path,
        content: activeContent,
        language: effectiveLanguage,
        targetStandard: autoDetection.latestStandard,
      });
      setPendingPatch({ patch: res.patch });
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Standard upgrade failed', 'err');
    } finally {
      setIsUpgrading(false);
    }
  };

  const handleAddDetectedDep = async (name: string, ecosystem: DependencyItem['ecosystem']) => {
    if (!project) return;
    if (project.dependencies.some((d) => d.name === name && d.ecosystem === ecosystem)) {
      showNotice(`${name} is already in project dependencies`, 'info');
      return;
    }
    try {
      const next = [...project.dependencies, { name, version: 'latest', ecosystem, scope: 'runtime' as const }];
      const res = await api.updateDependencies(project.id, next);
      setProject((p) => (p ? { ...p, dependencies: res.dependencies } : p));
      showNotice(`Added ${name} (${ecosystem}) to dependencies`, 'ok');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Failed to add dependency', 'err');
    }
  };

  const handleLanguageLabel = activeFile
    ? SUPPORTED_LANGUAGES.find((l) => l.id === effectiveLanguage)?.label || effectiveLanguage
    : 'No File';

  return (
    <div className="flex flex-col h-screen w-screen bg-canvas text-ink overflow-hidden">
      <TopBar
        projectName={project?.name || 'Software Solutions Technology'}
        activeFile={activeFilePath}
        projects={projects}
        activeProjectId={project?.id || ''}
        onSelectProject={loadProject}
        onRun={() => handleExecute(false)}
        onBuild={() => handleExecute(true)}
        onDebug={handleDebugTrace}
        isRunning={isRunning}
        isDebugging={isDebugging}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        aiDrawerOpen={aiDrawerOpen}
        onToggleAiDrawer={() => setAiDrawerOpen((v) => !v)}
      />

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between px-4 py-1.5 text-xs border-b border-hairline shrink-0 ${
            notice.kind === 'err'
              ? 'bg-err/15 text-err'
              : notice.kind === 'ok'
              ? 'bg-ok/15 text-ok'
              : 'bg-accent/15 text-accent'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main IDE Layout */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <ActivityRail
          active={sidebarTab}
          sidebarOpen={sidebarOpen}
          diagnosticCount={diagnostics.length}
          onOpenDocs={() => setShowDocs(true)}
          onSelect={(tab) => {
            if (tab === sidebarTab && sidebarOpen) {
              setSidebarOpen(false);
            } else {
              setSidebarTab(tab);
              setSidebarOpen(true);
            }
          }}
        />

        {sidebarOpen && (
          <Sidebar
            activeTab={sidebarTab}
            projects={projects}
            project={project}
            activeFilePath={activeFilePath}
            onSelectProject={loadProject}
            onSelectFile={handleSelectFile}
            onNewFile={() => setShowNewFile(true)}
            onNewProject={() => setShowNewProject(true)}
            onDeleteFile={handleDeleteFile}
            diagnostics={diagnostics}
            onAnalyzeFile={handleAnalyzeFile}
            isAnalyzing={isAnalyzing}
            onJumpToDiagnostic={(d) => handleJumpToLine(d.file, d.line)}
            onAiDebugFromDiagnostic={(d) =>
              handleStartAiDebug(`File ${d.file}, Line ${d.line} [${d.severity}/${d.category}]: ${d.message}`)
            }
            debugHistory={debugHistory}
            onGenerateTests={handleGenerateTests}
            isGeneratingTests={isGeneratingTests}
            onRunTests={handleRunTests}
            isRunningTests={isRunningTests}
            gitStatus={gitStatus}
            onGitInit={async () => {
              if (!project) return;
              const res = await api.gitInit(project.id);
              setGitStatus(res.status);
              showNotice('Git repository initialized', 'ok');
            }}
            onGitCommit={async (msg) => {
              if (!project) return;
              try {
                const res = await api.gitCommit(project.id, msg);
                setGitStatus(res.status);
                showNotice('Changes committed', 'ok');
              } catch (err) {
                showNotice(err instanceof Error ? err.message : 'Commit failed', 'err');
              }
            }}
            onGitSetRemote={async (url) => {
              if (!project) return;
              try {
                const res = await api.gitSetRemote(project.id, url);
                setGitStatus(res.status);
                showNotice('GitHub remote updated', 'ok');
              } catch (err) {
                showNotice(err instanceof Error ? err.message : 'Invalid remote URL', 'err');
              }
            }}
            onAddDependency={async (dep: DependencyItem) => {
              if (!project) return;
              const next = [...project.dependencies, dep];
              const res = await api.updateDependencies(project.id, next);
              setProject((p) => (p ? { ...p, dependencies: res.dependencies } : p));
              showNotice(`Added ${dep.name}`, 'ok');
            }}
            onRemoveDependency={async (name) => {
              if (!project) return;
              const next = project.dependencies.filter((d) => d.name !== name);
              const res = await api.updateDependencies(project.id, next);
              setProject((p) => (p ? { ...p, dependencies: res.dependencies } : p));
            }}
            backups={backups}
            onCreateBackup={handleCreateBackup}
            onRestoreBackup={handleRestoreBackup}
            toolchains={toolchains}
          />
        )}

        {/* Center Editor + Bottom Workbench */}
        <main className="flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden">
          {/* Open Editor Tabs Bar */}
          <div className="flex items-center justify-between h-9 bg-panel border-b border-hairline px-2 shrink-0">
            <div className="flex items-center gap-1 overflow-x-auto min-w-0">
              {openTabs.map((tabPath) => {
                const active = tabPath === activeFilePath;
                const dirty = dirtyMap[tabPath] !== undefined;
                return (
                  <div
                    key={tabPath}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-t transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                      active
                        ? 'bg-canvas text-ink border-accent font-medium'
                        : 'text-ink-muted hover:text-ink border-transparent'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveFilePath(tabPath)}
                      className="font-mono"
                    >
                      {tabPath}
                      {dirty ? ' *' : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCloseTab(tabPath)}
                      aria-label={`Close ${tabPath}`}
                      className="text-ink-faint hover:text-ink"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            {activeFile && (
              <div className="flex items-center gap-1.5 shrink-0 pl-2">
                {autoDetection?.extensionMismatch && autoDetection.recommendedRenamePath && (
                  <button
                    type="button"
                    onClick={handleAutoRenameExtension}
                    className="px-2 py-1 text-[11px] font-medium text-warn hover:bg-elevated rounded whitespace-nowrap"
                  >
                    Fix ext → {autoDetection.recommendedExtension}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setBottomTab('autolang')}
                  className="px-2 py-1 text-[11px] font-mono text-ink-muted hover:text-ink hover:bg-elevated rounded whitespace-nowrap"
                  title="Inspect auto-language detection & latest standard requirements"
                >
                  {autoLangEnabled ? `Auto: ${handleLanguageLabel}` : handleLanguageLabel}
                </button>
                <button
                  type="button"
                  onClick={handleAnalyzeFile}
                  disabled={isAnalyzing}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs text-ink-muted hover:text-ink hover:bg-elevated rounded disabled:opacity-50 whitespace-nowrap"
                >
                  <Sparkles className="w-3 h-3 text-accent" />
                  Analyze
                </button>
                {selection.text && (
                  <button
                    type="button"
                    onClick={handleEncryptSelection}
                    title="Encrypt selected text with AES-256-GCM"
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs text-ink-muted hover:text-ink hover:bg-elevated rounded whitespace-nowrap"
                  >
                    <Lock className="w-3 h-3 text-accent" />
                    Encrypt
                  </button>
                )}
                {hasEncryptedBlocks && (
                  <button
                    type="button"
                    onClick={handleDecryptFile}
                    title="Decrypt all @SST_ENC blocks in this file"
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs text-ok hover:bg-elevated rounded whitespace-nowrap"
                  >
                    <Unlock className="w-3 h-3" />
                    Decrypt
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveActive}
                  disabled={!isActiveDirty}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs text-ink-muted hover:text-ink hover:bg-elevated rounded disabled:opacity-40 whitespace-nowrap"
                >
                  <Save className="w-3 h-3" />
                  Save
                </button>
              </div>
            )}
          </div>

          {/* Editor Canvas */}
          <div className="flex-1 min-h-0 overflow-hidden bg-canvas">
            {activeFile ? (
              <CodeEditor
                fileKey={`${project?.id}:${activeFile.path}`}
                value={activeContent}
                language={effectiveLanguage}
                theme={theme}
                breakpoints={breakpoints[activeFile.path] || []}
                diagnostics={activeFileDiagnostics}
                activeDebugLine={activeDebugLine}
                jumpToLine={jumpToLine}
                onChange={(val) =>
                  setDirtyMap((prev) => ({
                    ...prev,
                    [activeFile.path]: val,
                  }))
                }
                onToggleBreakpoint={handleToggleBreakpoint}
                onCursorChange={setCursor}
                onSelectionChange={setSelection}
                onSave={handleSaveActive}
                onRequestCompletion={(offset) => handleRequestCompletion(offset)}
              />
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center px-6 space-y-3">
                <h2 className="text-base font-semibold text-ink">Select or create a file to begin</h2>
                <p className="text-xs text-ink-muted max-w-md">
                  Supports C, C++, C++20, JavaScript, TypeScript, Python, Java, C#, PHP, HTML, CSS, SQL, Go, and Rust with sandboxed compilation and AI debugging.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewFile(true)}
                  className="px-4 py-2 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md"
                >
                  New File
                </button>
              </div>
            )}
          </div>

          <BottomWorkbench
            activeTab={bottomTab}
            onSelectTab={setBottomTab}
            executionResult={executionResult}
            diagnostics={diagnostics}
            onJumpToLine={handleJumpToLine}
            onAiDebugDiagnostic={(d) =>
              handleStartAiDebug(`File ${d.file}, Line ${d.line} [${d.severity}/${d.category}]: ${d.message}`)
            }
            breakpoints={breakpoints}
            activeFilePath={activeFilePath}
            onRemoveBreakpoint={(file, ln) =>
              setBreakpoints((prev) => ({
                ...prev,
                [file]: (prev[file] || []).filter((l) => l !== ln),
              }))
            }
            debugTrace={debugTrace}
            debugStepIndex={debugStepIndex}
            onStepChange={(idx) => {
              setDebugStepIndex(idx);
              const line = debugTrace?.steps[idx]?.line;
              if (line) setJumpToLine({ line, seq: Date.now() });
            }}
            testResult={testResult}
            testFileName={testFileName}
            terminalLines={terminalLines}
            pendingCommand={pendingCommand}
            onQueueCommand={(cmd) => setPendingCommand(cmd)}
            onApproveCommand={handleApproveCommand}
            onCancelCommand={() => setPendingCommand(null)}
            isRunningTerminal={isRunningTerminal}
            errorLogs={errorLogs}
            onClearLogs={async () => {
              if (!project) return;
              await api.clearLogs(project.id);
              setErrorLogs([]);
            }}
            autoDetection={autoDetection}
            autoLangEnabled={autoLangEnabled}
            onAutoRenameExtension={handleAutoRenameExtension}
            onUpgradeStandard={handleUpgradeStandard}
            isUpgrading={isUpgrading}
            onAddDetectedDep={handleAddDetectedDep}
          />
        </main>

        {aiDrawerOpen && (
          <AIAssistantDrawer
            activeFile={activeFilePath}
            diagnostics={diagnostics}
            workflowStatus={workflowStatus}
            onStartAiDebug={handleStartAiDebug}
            isDebuggingAi={isDebuggingAi}
            onGenerateCode={handleGenerateCode}
            isGenerating={isGenerating}
            onRequestCompletion={() => handleRequestCompletion()}
            isCompleting={isCompleting}
            messages={messages}
            onSendChat={handleSendChat}
            isChatting={isChatting}
          />
        )}
      </div>

      {/* Quiet Footer Attribution Bar */}
      <footer className="flex items-center justify-between gap-4 px-4 h-7 bg-panel border-t border-hairline text-[11px] text-ink-faint shrink-0">
        <div className="truncate">
          © 2026 Arun kumar | Original AI Application Development. All Rights Reserved. Do Not Copy, Reproduce or Redistribute Without Permission.
        </div>
        <div className="hidden sm:flex items-center gap-3 font-mono tabular-nums shrink-0">
          <select
            aria-label="Language and standard selector"
            value={autoLangEnabled ? 'auto' : effectiveLanguage}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'auto') {
                setAutoLangEnabled(true);
                setManualLangOverride(null);
              } else {
                setAutoLangEnabled(false);
                setManualLangOverride(val as LanguageId);
              }
            }}
            className="bg-transparent text-[11px] font-mono text-ink-muted hover:text-ink focus:outline-none cursor-pointer"
          >
            <option value="auto">Auto ({handleLanguageLabel})</option>
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
          <span>
            Ln {cursor.line}, Col {cursor.col}
          </span>
        </div>
      </footer>

      {pendingPatch && (
        <DiffReviewModal
          patch={pendingPatch.patch}
          isApplying={isApplyingPatch}
          onApprove={handleApprovePatch}
          onReject={handleRejectPatch}
        />
      )}

      {showNewFile && (
        <NewFileModal onClose={() => setShowNewFile(false)} onCreate={handleCreateFile} />
      )}

      {showNewProject && (
        <NewProjectModal onClose={() => setShowNewProject(false)} onCreate={handleCreateProject} />
      )}

      {showDocs && <DocsModal onClose={() => setShowDocs(false)} />}
    </div>
  );
}
