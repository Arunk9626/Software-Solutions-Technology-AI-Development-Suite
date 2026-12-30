import React, { useState } from 'react';
import { Sparkles, Send, CheckCircle2, Circle, Wand2, BugPlay } from 'lucide-react';
import type { ChatMessage, DiagnosticItem } from '../shared/types.ts';

export type DebugWorkflowStepState = 'idle' | 'done' | 'active' | 'failed';

export interface DebugWorkflowStatus {
  detected: DebugWorkflowStepState;
  located: DebugWorkflowStepState;
  rootCause: DebugWorkflowStepState;
  proposed: DebugWorkflowStepState;
  diffShown: DebugWorkflowStepState;
  approved: DebugWorkflowStepState;
  rebuiltTested: DebugWorkflowStepState;
  reported: DebugWorkflowStepState;
  summaryMessage?: string;
}

interface AIAssistantDrawerProps {
  activeFile: string | null;
  diagnostics: DiagnosticItem[];
  workflowStatus: DebugWorkflowStatus;
  onStartAiDebug: (errorContext?: string) => void;
  isDebuggingAi: boolean;
  onGenerateCode: (instruction: string) => void;
  isGenerating: boolean;
  onRequestCompletion: () => void;
  isCompleting: boolean;
  messages: ChatMessage[];
  onSendChat: (text: string) => void;
  isChatting: boolean;
}

export const AIAssistantDrawer: React.FC<AIAssistantDrawerProps> = ({
  activeFile,
  diagnostics,
  workflowStatus,
  onStartAiDebug,
  isDebuggingAi,
  onGenerateCode,
  isGenerating,
  onRequestCompletion,
  isCompleting,
  messages,
  onSendChat,
  isChatting,
}) => {
  const [tab, setTab] = useState<'workflow' | 'generate' | 'chat'>('workflow');
  const [prompt, setPrompt] = useState('');
  const [chatInput, setChatInput] = useState('');

  const workflowSteps: Array<{ key: keyof Omit<DebugWorkflowStatus, 'summaryMessage'>; label: string }> = [
    { key: 'detected', label: 'Detect error or risk' },
    { key: 'located', label: 'Identify file and exact line' },
    { key: 'rootCause', label: 'Explain root cause' },
    { key: 'proposed', label: 'Generate proposed correction' },
    { key: 'diffShown', label: 'Review original vs. corrected diff' },
    { key: 'approved', label: 'Await user permission' },
    { key: 'rebuiltTested', label: 'Rebuild and execute unit tests' },
    { key: 'reported', label: 'Report verification outcome' },
  ];

  return (
    <aside className="flex flex-col w-80 bg-panel border-l border-hairline shrink-0 overflow-hidden">
      <div className="flex items-center gap-1 px-2 h-10 border-b border-hairline shrink-0">
        {(['workflow', 'generate', 'chat'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              tab === t ? 'bg-elevated text-ink' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {t === 'workflow' ? 'AI Debug' : t === 'generate' ? 'Generate' : 'Assistant'}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5">
        {tab === 'workflow' && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h3 className="text-xs font-semibold text-ink">AI Debugging Workflow</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Analyzes compiler output and source code, proposes a minimal correction as a diff, and waits for your approval before modifying any file.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onStartAiDebug()}
              disabled={!activeFile || isDebuggingAi}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md disabled:opacity-50"
            >
              <BugPlay className="w-3.5 h-3.5" />
              {isDebuggingAi ? 'Analyzing Root Cause…' : 'Start AI Debug Session'}
            </button>

            <button
              type="button"
              onClick={onRequestCompletion}
              disabled={!activeFile || isCompleting}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink bg-elevated hover:bg-hover border border-hairline rounded-md disabled:opacity-50"
            >
              <Wand2 className="w-3.5 h-3.5" />
              {isCompleting ? 'Completing…' : 'Complete at Cursor'}
            </button>

            <div className="pt-3 border-t border-hairline">
              <div className="text-[11px] font-medium text-ink-faint mb-2">Workflow Progress</div>
              <ol className="space-y-2">
                {workflowSteps.map((step, i) => {
                  const st = workflowStatus[step.key];
                  return (
                    <li key={step.key} className="flex items-center gap-2 text-xs">
                      {st === 'done' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-ok shrink-0" />
                      ) : st === 'failed' ? (
                        <Circle className="w-3.5 h-3.5 text-err shrink-0" />
                      ) : st === 'active' ? (
                        <Sparkles className="w-3.5 h-3.5 text-accent shrink-0" />
                      ) : (
                        <Circle className="w-3.5 h-3.5 text-ink-faint shrink-0" />
                      )}
                      <span
                        className={
                          st === 'done'
                            ? 'text-ink'
                            : st === 'active'
                            ? 'text-accent font-medium'
                            : st === 'failed'
                            ? 'text-err'
                            : 'text-ink-muted'
                        }
                      >
                        {i + 1}. {step.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
              {workflowStatus.summaryMessage && (
                <p className="mt-3 text-xs text-ink-muted bg-elevated p-2.5 rounded-md border border-hairline">
                  {workflowStatus.summaryMessage}
                </p>
              )}
            </div>

            {diagnostics.length > 0 && (
              <div className="pt-3 border-t border-hairline text-xs text-ink-muted">
                {diagnostics.length} diagnostic{diagnostics.length === 1 ? '' : 's'} detected in active workspace.
              </div>
            )}
          </div>
        )}

        {tab === 'generate' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <h3 className="text-xs font-semibold text-ink">Generate or Refactor Code</h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Describe the feature, function, or refactor you need. All proposed changes open in a diff review before modifying the file.
              </p>
            </div>
            <textarea
              rows={6}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., Add input validation for negative numbers and replace raw concatenation with safe parameterized handling..."
              className="w-full p-2.5 text-xs bg-elevated border border-hairline rounded-md text-ink placeholder:text-ink-faint focus:outline-none focus:border-accent resize-none"
            />
            <button
              type="button"
              disabled={!activeFile || !prompt.trim() || isGenerating}
              onClick={() => {
                onGenerateCode(prompt.trim());
                setPrompt('');
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isGenerating ? 'Generating Proposal…' : 'Propose Code Diff'}
            </button>
          </div>
        )}

        {tab === 'chat' && (
          <div className="flex flex-col h-full -m-3.5">
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {messages.length === 0 && (
                <p className="text-xs text-ink-faint leading-relaxed">
                  Ask questions about the active file, compiler errors, performance, security checks, or architecture.
                </p>
              )}
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`text-xs leading-relaxed p-2.5 rounded-md ${
                    m.role === 'user'
                      ? 'bg-accent/15 text-ink ml-4'
                      : 'bg-elevated text-ink-muted mr-2 whitespace-pre-wrap'
                  }`}
                >
                  {m.content}
                </div>
              ))}
              {isChatting && (
                <div className="text-xs text-ink-faint">Thinking…</div>
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatInput.trim() || isChatting) return;
                onSendChat(chatInput.trim());
                setChatInput('');
              }}
              className="flex items-center gap-2 p-2.5 border-t border-hairline bg-panel shrink-0"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about your code…"
                className="flex-1 px-2.5 py-1.5 text-xs bg-elevated border border-hairline rounded-md text-ink focus:outline-none focus:border-accent"
              />
              <button
                type="submit"
                disabled={!chatInput.trim() || isChatting}
                aria-label="Send message"
                className="p-1.5 text-white bg-accent hover:bg-accent-hover rounded-md disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>
    </aside>
  );
};
