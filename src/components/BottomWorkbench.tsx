import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Terminal as TerminalIcon,
  ShieldAlert,
  Trash2,
  AlertCircle,
  AlertTriangle,
  Info,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import type {
  AutoLangDetection,
  DebugTraceResult,
  DependencyItem,
  DiagnosticItem,
  ErrorLogEntry,
  ExecutionResult,
  TestRunResult,
} from '../shared/types.ts';

export type BottomTab = 'output' | 'problems' | 'autolang' | 'debugger' | 'tests' | 'terminal' | 'logs';

interface TerminalLine {
  id: string;
  command: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
}

interface BottomWorkbenchProps {
  activeTab: BottomTab;
  onSelectTab: (tab: BottomTab) => void;
  executionResult: ExecutionResult | null;
  diagnostics: DiagnosticItem[];
  onJumpToLine: (file: string, line: number) => void;
  onAiDebugDiagnostic: (d: DiagnosticItem) => void;
  breakpoints: Record<string, number[]>;
  activeFilePath: string | null;
  onRemoveBreakpoint: (file: string, line: number) => void;
  debugTrace: DebugTraceResult | null;
  debugStepIndex: number;
  onStepChange: (nextIndex: number) => void;
  testResult: TestRunResult | null;
  testFileName: string | null;
  terminalLines: TerminalLine[];
  pendingCommand: string | null;
  onQueueCommand: (cmd: string) => void;
  onApproveCommand: () => void;
  onCancelCommand: () => void;
  isRunningTerminal: boolean;
  errorLogs: ErrorLogEntry[];
  onClearLogs: () => void;
  autoDetection: AutoLangDetection | null;
  autoLangEnabled: boolean;
  onAutoRenameExtension: () => void;
  onUpgradeStandard: () => void;
  isUpgrading: boolean;
  onAddDetectedDep: (name: string, ecosystem: DependencyItem['ecosystem']) => void;
}

export const BottomWorkbench: React.FC<BottomWorkbenchProps> = ({
  activeTab,
  onSelectTab,
  executionResult,
  diagnostics,
  onJumpToLine,
  onAiDebugDiagnostic,
  breakpoints,
  activeFilePath,
  onRemoveBreakpoint,
  debugTrace,
  debugStepIndex,
  onStepChange,
  testResult,
  testFileName,
  terminalLines,
  pendingCommand,
  onQueueCommand,
  onApproveCommand,
  onCancelCommand,
  isRunningTerminal,
  errorLogs,
  onClearLogs,
  autoDetection,
  autoLangEnabled,
  onAutoRenameExtension,
  onUpgradeStandard,
  isUpgrading,
  onAddDetectedDep,
}) => {
  const [cmdInput, setCmdInput] = useState('');

  const currentStep = debugTrace?.steps[debugStepIndex] ?? null;
  const activeBreakpoints = activeFilePath ? breakpoints[activeFilePath] || [] : [];

  const tabs: Array<{ id: BottomTab; label: string; count?: number }> = [
    { id: 'output', label: 'Output' },
    { id: 'problems', label: 'Problems', count: diagnostics.length },
    { id: 'autolang', label: 'Auto-Lang' },
    { id: 'debugger', label: 'Debugger', count: debugTrace?.steps.length || activeBreakpoints.length },
    { id: 'tests', label: 'Unit Tests', count: testResult?.total },
    { id: 'terminal', label: 'Terminal' },
    { id: 'logs', label: 'Error Logs', count: errorLogs.length },
  ];

  return (
    <section
      aria-label="IDE Workbench Panel"
      className="flex flex-col h-60 bg-panel border-t border-hairline shrink-0 overflow-hidden"
    >
      {/* Tab Bar */}
      <div className="flex items-center justify-between px-2 h-9 border-b border-hairline shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-elevated text-ink'
                    : 'text-ink-muted hover:text-ink hover:bg-elevated/60'
                }`}
              >
                {tab.label}
                {typeof tab.count === 'number' && tab.count > 0 && (
                  <span className="text-[11px] font-mono tabular-nums text-ink-faint">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {executionResult && activeTab === 'output' && (
          <div className="hidden sm:flex items-center gap-2 pr-2 text-[11px] text-ink-faint tabular-nums whitespace-nowrap shrink-0">
            <span>{executionResult.toolchain}</span>
            <span aria-hidden="true">·</span>
            <span>Exit {executionResult.exitCode}</span>
            <span aria-hidden="true">·</span>
            <span>{executionResult.durationMs}ms</span>
            <span aria-hidden="true">·</span>
            <span>Limit {executionResult.sandboxLimits.timeoutMs / 1000}s / {executionResult.sandboxLimits.memoryLimitMb}MB</span>
          </div>
        )}
      </div>

      {/* Panel Body */}
      <div className="flex-1 overflow-auto bg-canvas">
        {activeTab === 'output' && (
          <div className="p-3 font-mono text-xs leading-relaxed">
            {!executionResult ? (
              <p className="font-sans text-xs text-ink-faint">
                Click Run or Build to compile and execute the active file inside an isolated sandbox.
              </p>
            ) : (
              <div className="space-y-2">
                {executionResult.timedOut && (
                  <div className="text-err font-sans font-medium text-xs">
                    Execution halted: sandbox timeout ({executionResult.sandboxLimits.timeoutMs / 1000}s) reached.
                  </div>
                )}
                {executionResult.stdout && (
                  <pre className="whitespace-pre-wrap text-ink">{executionResult.stdout}</pre>
                )}
                {executionResult.stderr && (
                  <pre className="whitespace-pre-wrap text-err">{executionResult.stderr}</pre>
                )}
                {!executionResult.stdout && !executionResult.stderr && (
                  <div className="font-sans text-xs text-ok">Completed cleanly with no output.</div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'problems' && (
          <div className="w-full overflow-x-auto">
            {diagnostics.length === 0 ? (
              <p className="p-3 text-xs text-ink-faint">
                No problems detected. Run your project or run Analyze Active File to inspect for syntax, compiler, runtime, logic, type, and security issues.
              </p>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-panel border-b border-hairline text-[11px] text-ink-faint">
                  <tr>
                    <th className="py-1.5 px-3 font-medium">Severity</th>
                    <th className="py-1.5 px-3 font-medium">File &amp; Line</th>
                    <th className="py-1.5 px-3 font-medium">Category</th>
                    <th className="py-1.5 px-3 font-medium">Message</th>
                    <th className="py-1.5 px-3 font-medium">Suggested Fix</th>
                    <th className="py-1.5 px-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {diagnostics.map((d) => (
                    <tr key={d.id} className="hover:bg-elevated/60">
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 capitalize">
                          {d.severity === 'error' ? (
                            <AlertCircle className="w-3.5 h-3.5 text-err" />
                          ) : d.severity === 'warning' ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-warn" />
                          ) : (
                            <Info className="w-3.5 h-3.5 text-accent" />
                          )}
                          {d.severity}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onJumpToLine(d.file, d.line)}
                          className="text-accent hover:underline"
                        >
                          {d.file}:{d.line}:{d.column}
                        </button>
                      </td>
                      <td className="py-2 px-3 capitalize text-ink-muted whitespace-nowrap">
                        {d.category}
                      </td>
                      <td className="py-2 px-3 text-ink max-w-md">{d.message}</td>
                      <td className="py-2 px-3 text-ink-muted max-w-sm">{d.suggestedFix || '—'}</td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onAiDebugDiagnostic(d)}
                          className="text-accent font-medium hover:underline"
                        >
                          AI Fix
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'autolang' && (
          <div className="p-3 space-y-3 text-xs">
            {!autoDetection || !activeFilePath ? (
              <p className="text-ink-faint">Open or paste code into a file to inspect automatic language detection and toolchain requirements.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <div className="font-semibold text-ink">Detection &amp; Standard</div>
                  <div className="space-y-1 text-ink-muted">
                    <div>
                      Detected: <span className="font-medium text-ink">{autoDetection.label}</span> ·{' '}
                      <span className="font-mono tabular-nums">{autoDetection.confidence}%</span> ({autoDetection.source})
                    </div>
                    <div>
                      Latest Standard: <span className="font-mono text-ink">{autoDetection.latestStandard}</span>
                    </div>
                    <div>
                      Test Runner: <span className="text-ink">{autoDetection.testFramework}</span>
                    </div>
                    <div>
                      Auto-Lang Mode: <span className={autoLangEnabled ? 'text-ok font-medium' : 'text-ink-faint'}>{autoLangEnabled ? 'Enabled' : 'Manual override'}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onUpgradeStandard}
                      disabled={isUpgrading}
                      className="px-2.5 py-1 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded disabled:opacity-50"
                    >
                      {isUpgrading ? 'Preparing Diff…' : 'Modernize to Latest'}
                    </button>
                    {autoDetection.extensionMismatch && autoDetection.recommendedRenamePath && (
                      <button
                        type="button"
                        onClick={onAutoRenameExtension}
                        className="px-2.5 py-1 text-xs font-medium text-ink bg-elevated hover:bg-hover border border-hairline rounded"
                      >
                        Rename to {autoDetection.recommendedRenamePath}
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="font-semibold text-ink">Compiler &amp; Signals</div>
                  <div className="space-y-1 text-ink-muted">
                    <div>
                      Flags:{' '}
                      <span className="font-mono text-ink">
                        {[...autoDetection.compilerFlags, ...autoDetection.linkerFlags].join(' ') || 'Default'}
                      </span>
                    </div>
                    <ul className="list-disc list-inside space-y-0.5 text-[11px] text-ink-faint pt-1">
                      {autoDetection.signals.map((sig, i) => (
                        <li key={i}>{sig}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="font-semibold text-ink">Detected Imports &amp; Dependencies</div>
                  {autoDetection.detectedImports.length === 0 ? (
                    <p className="text-ink-faint text-[11px]">No external imports or headers detected.</p>
                  ) : (
                    <ul className="space-y-1 max-h-28 overflow-auto">
                      {autoDetection.detectedImports.map((imp) => (
                        <li key={`${imp.ecosystem}-${imp.name}`} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono text-ink truncate">{imp.name}</span>
                          {imp.isStdlib ? (
                            <span className="text-ink-faint shrink-0">Standard</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onAddDetectedDep(imp.name, imp.ecosystem)}
                              className="text-accent hover:underline shrink-0"
                            >
                              Add ({imp.ecosystem})
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'debugger' && (
          <div className="flex flex-col h-full">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-panel border-b border-hairline shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!debugTrace || debugStepIndex <= 0}
                  onClick={() => onStepChange(Math.max(0, debugStepIndex - 1))}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-elevated hover:bg-hover border border-hairline rounded disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Step Back
                </button>
                <button
                  type="button"
                  disabled={!debugTrace || debugStepIndex >= (debugTrace?.steps.length ?? 1) - 1}
                  onClick={() => onStepChange(Math.min((debugTrace?.steps.length ?? 1) - 1, debugStepIndex + 1))}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-elevated hover:bg-hover border border-hairline rounded disabled:opacity-40"
                >
                  Step Forward
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!debugTrace}
                  onClick={() => onStepChange(0)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-elevated hover:bg-hover border border-hairline rounded disabled:opacity-40"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restart
                </button>
              </div>
              <div className="text-[11px] text-ink-faint tabular-nums">
                {debugTrace
                  ? `${debugTrace.engine} · Step ${debugStepIndex + 1}/${debugTrace.steps.length}${
                      currentStep ? ` · Line ${currentStep.line} (${currentStep.event})` : ''
                    }`
                  : 'Click the gutter next to line numbers to set breakpoints, then press Debug.'}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-hairline flex-1 overflow-auto">
              {/* Variables */}
              <div className="p-2.5 overflow-auto">
                <div className="text-[11px] font-semibold text-ink-muted mb-1.5">Local Variables</div>
                {currentStep?.frames[0]?.locals.length ? (
                  <table className="w-full text-xs font-mono">
                    <tbody className="divide-y divide-hairline">
                      {currentStep.frames[0].locals.map((v) => (
                        <tr key={v.name}>
                          <td className="py-1 pr-2 text-accent">{v.name}</td>
                          <td className="py-1 pr-2 text-ink break-all">{v.value}</td>
                          <td className="py-1 text-right text-ink-faint text-[11px]">{v.type}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-xs text-ink-faint">No locals at current step.</p>
                )}
              </div>

              {/* Call Stack */}
              <div className="p-2.5 overflow-auto">
                <div className="text-[11px] font-semibold text-ink-muted mb-1.5">Call Stack</div>
                {currentStep?.frames.length ? (
                  <ul className="space-y-1 text-xs font-mono">
                    {currentStep.frames.map((fr, idx) => (
                      <li key={`${fr.name}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => onJumpToLine(fr.file, fr.line)}
                          className="w-full flex justify-between gap-2 text-left hover:bg-elevated px-1.5 py-1 rounded"
                        >
                          <span className="text-ink truncate">{fr.name}()</span>
                          <span className="text-ink-faint tabular-nums shrink-0">
                            {fr.file}:{fr.line}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-ink-faint">No active call stack.</p>
                )}
              </div>

              {/* Breakpoints */}
              <div className="p-2.5 overflow-auto">
                <div className="text-[11px] font-semibold text-ink-muted mb-1.5">Breakpoints</div>
                {activeBreakpoints.length && activeFilePath ? (
                  <ul className="space-y-1 text-xs font-mono">
                    {activeBreakpoints.map((ln) => (
                      <li key={ln} className="flex items-center justify-between px-1.5 py-1 bg-elevated/60 rounded">
                        <button
                          type="button"
                          onClick={() => onJumpToLine(activeFilePath, ln)}
                          className="text-ink hover:text-accent tabular-nums"
                        >
                          {activeFilePath}:{ln}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveBreakpoint(activeFilePath, ln)}
                          className="text-ink-faint hover:text-err"
                          title="Remove breakpoint"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-ink-faint">No breakpoints set in this file.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'tests' && (
          <div className="p-3 space-y-3">
            {!testResult ? (
              <p className="text-xs text-ink-faint">
                Run your unit tests from the Unit Tests sidebar panel or approve an AI patch to rebuild and verify automatically.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                  <span className="font-semibold text-ink">{testFileName || 'Test Suite'}</span>
                  <span className="text-ink-faint">·</span>
                  <span className="text-ok font-medium">{testResult.passed} passed</span>
                  <span className="text-ink-faint">·</span>
                  <span className={testResult.failed > 0 ? 'text-err font-medium' : 'text-ink-muted'}>
                    {testResult.failed} failed
                  </span>
                  <span className="text-ink-faint">·</span>
                  <span className="text-ink-faint">{testResult.durationMs}ms</span>
                </div>
                <ul className="divide-y divide-hairline">
                  {testResult.cases.map((tc, idx) => (
                    <li key={`${tc.name}-${idx}`} className="py-1.5 flex items-center justify-between gap-3 text-xs">
                      <span className="inline-flex items-center gap-2 font-mono text-ink min-w-0">
                        {tc.status === 'passed' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-ok shrink-0" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-err shrink-0" />
                        )}
                        <span className="truncate">{tc.name}</span>
                      </span>
                      <span className="text-[11px] text-ink-faint tabular-nums shrink-0">
                        {tc.status === 'passed' ? 'PASS' : 'FAIL'} · {tc.durationMs}ms
                      </span>
                    </li>
                  ))}
                </ul>
                <pre className="text-[11px] font-mono text-ink-muted whitespace-pre-wrap pt-2 border-t border-hairline">
                  {testResult.output}
                </pre>
              </>
            )}
          </div>
        )}

        {activeTab === 'terminal' && (
          <div className="flex flex-col h-full">
            <div className="flex-1 overflow-auto p-3 font-mono text-xs space-y-2.5">
              {terminalLines.length === 0 && (
                <p className="font-sans text-xs text-ink-faint">
                  Sandboxed project terminal. Allowed commands: ls, pwd, cat, head, tail, wc, grep, find, node, python3, gcc, g++, git. Every command requires your approval before running.
                </p>
              )}
              {terminalLines.map((item) => (
                <div key={item.id} className="space-y-1">
                  <div className="text-accent">$ {item.command}</div>
                  {item.stdout && <pre className="whitespace-pre-wrap text-ink">{item.stdout}</pre>}
                  {item.stderr && <pre className="whitespace-pre-wrap text-err">{item.stderr}</pre>}
                  <div className="text-[11px] text-ink-faint tabular-nums">
                    exit {item.exitCode} · {item.durationMs}ms
                  </div>
                </div>
              ))}
            </div>

            {pendingCommand && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-warn/10 border-t border-hairline text-xs shrink-0">
                <span className="inline-flex items-center gap-2 text-ink">
                  <ShieldAlert className="w-4 h-4 text-warn shrink-0" />
                  Approve command: <code className="font-mono text-accent">{pendingCommand}</code>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onCancelCommand}
                    className="px-2.5 py-1 text-xs bg-elevated hover:bg-hover border border-hairline rounded"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={onApproveCommand}
                    disabled={isRunningTerminal}
                    className="px-2.5 py-1 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded disabled:opacity-50"
                  >
                    {isRunningTerminal ? 'Running…' : 'Approve & Execute'}
                  </button>
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!cmdInput.trim()) return;
                onQueueCommand(cmdInput.trim());
                setCmdInput('');
              }}
              className="flex items-center gap-2 px-3 py-2 border-t border-hairline bg-panel shrink-0"
            >
              <TerminalIcon className="w-3.5 h-3.5 text-ink-faint shrink-0" />
              <input
                type="text"
                value={cmdInput}
                onChange={(e) => setCmdInput(e.target.value)}
                placeholder="Enter sandbox command (e.g., ls, git status, g++ --version)"
                className="flex-1 bg-transparent text-xs font-mono text-ink placeholder:text-ink-faint focus:outline-none"
              />
              <button
                type="submit"
                disabled={!cmdInput.trim()}
                className="px-2.5 py-1 text-xs font-medium text-ink bg-elevated hover:bg-hover border border-hairline rounded disabled:opacity-40 whitespace-nowrap"
              >
                Queue
              </button>
            </form>
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-muted">Persistent Project Error Logs</span>
              {errorLogs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearLogs}
                  className="inline-flex items-center gap-1 text-xs text-ink-faint hover:text-err"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear Logs
                </button>
              )}
            </div>
            {errorLogs.length === 0 ? (
              <p className="text-xs text-ink-faint">No recorded compiler or runtime errors yet.</p>
            ) : (
              <ul className="divide-y divide-hairline">
                {errorLogs.map((log) => (
                  <li key={log.id} className="py-2 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-ink">
                        {log.file}:{log.line}
                      </span>
                      <span className="text-[11px] text-ink-faint tabular-nums">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <div className="text-[11px] text-ink-faint capitalize">
                      {log.severity} · {log.category} · {log.source}
                    </div>
                    <div className="text-ink-muted">{log.message}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
