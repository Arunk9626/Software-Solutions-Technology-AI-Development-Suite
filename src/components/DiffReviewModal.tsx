import React, { useState } from 'react';
import { Check, X, ShieldCheck, FlaskConical } from 'lucide-react';
import type { ProposedPatch } from '../shared/types.ts';

interface DiffReviewModalProps {
  patch: ProposedPatch;
  isApplying: boolean;
  onApprove: (rebuildAndTest: boolean) => void;
  onReject: () => void;
}

export const DiffReviewModal: React.FC<DiffReviewModalProps> = ({
  patch,
  isApplying,
  onApprove,
  onReject,
}) => {
  const [rebuildAndTest, setRebuildAndTest] = useState(patch.autoRunTests ?? true);
  const [viewMode, setViewMode] = useState<'unified' | 'side'>('unified');

  const additions = patch.diffLines.filter((l) => l.type === 'add').length;
  const removals = patch.diffLines.filter((l) => l.type === 'remove').length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Review Proposed Code Modification"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="flex flex-col w-full max-w-5xl max-h-[90vh] bg-panel border border-hairline-strong rounded-lg overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-hairline shrink-0">
          <div className="min-w-0 space-y-1">
            <h2 className="text-base font-semibold text-ink truncate">{patch.title}</h2>
            <div className="text-xs text-ink-faint tabular-nums">
              <span className="font-mono text-ink-muted">{patch.file}</span>
              {patch.targetLine ? ` · Line ${patch.targetLine}` : ''}
              {' · '}
              <span className="text-ok font-mono">+{additions}</span>
              {' '}
              <span className="text-err font-mono">-{removals}</span>
              {' · '}
              Permission required before modifying source files
            </div>
          </div>
          <button
            type="button"
            onClick={onReject}
            aria-label="Close diff review"
            className="p-1.5 text-ink-muted hover:text-ink hover:bg-elevated rounded-md shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Root Cause & Explanation */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 px-5 py-3 bg-elevated border-b border-hairline text-xs shrink-0">
          <div>
            <div className="font-semibold text-ink mb-1">Root Cause</div>
            <p className="text-ink-muted leading-relaxed">{patch.rootCause}</p>
          </div>
          <div>
            <div className="font-semibold text-ink mb-1">Proposed Solution</div>
            <p className="text-ink-muted leading-relaxed">{patch.explanation}</p>
          </div>
        </div>

        {/* View Toggle */}
        <div className="flex items-center justify-between px-5 py-2 border-b border-hairline bg-panel shrink-0">
          <div className="inline-flex items-center gap-1 p-0.5 bg-elevated rounded-md">
            <button
              type="button"
              onClick={() => setViewMode('unified')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                viewMode === 'unified' ? 'bg-panel text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              Unified Diff
            </button>
            <button
              type="button"
              onClick={() => setViewMode('side')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                viewMode === 'side' ? 'bg-panel text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              Original vs. Proposed
            </button>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-ink-faint">
            <ShieldCheck className="w-3.5 h-3.5 text-ok" />
            Automatic recovery backup created on approval
          </div>
        </div>

        {/* Diff Body */}
        <div className="flex-1 overflow-auto bg-canvas font-mono text-xs leading-5">
          {viewMode === 'unified' ? (
            <table className="w-full border-collapse">
              <tbody>
                {patch.diffLines.map((line, idx) => (
                  <tr
                    key={idx}
                    className={
                      line.type === 'add'
                        ? 'bg-emerald-500/12 text-ink'
                        : line.type === 'remove'
                        ? 'bg-red-500/12 text-ink-muted'
                        : 'text-ink-muted'
                    }
                  >
                    <td className="w-10 px-2 text-right select-none text-ink-faint tabular-nums border-r border-hairline">
                      {line.oldLine ?? ''}
                    </td>
                    <td className="w-10 px-2 text-right select-none text-ink-faint tabular-nums border-r border-hairline">
                      {line.newLine ?? ''}
                    </td>
                    <td className="w-5 text-center select-none font-semibold">
                      {line.type === 'add' ? (
                        <span className="text-ok">+</span>
                      ) : line.type === 'remove' ? (
                        <span className="text-err">-</span>
                      ) : (
                        ' '
                      )}
                    </td>
                    <td className="px-2 whitespace-pre">{line.content}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="grid grid-cols-2 divide-x divide-hairline min-h-full">
              <div className="overflow-x-auto">
                <div className="sticky top-0 px-3 py-1.5 text-[11px] font-sans font-medium bg-elevated text-ink-muted border-b border-hairline">
                  Original Code
                </div>
                <pre className="p-3 text-xs leading-5 text-ink-muted whitespace-pre">{patch.originalCode || '(New file)'}</pre>
              </div>
              <div className="overflow-x-auto">
                <div className="sticky top-0 px-3 py-1.5 text-[11px] font-sans font-medium bg-elevated text-ink-muted border-b border-hairline">
                  Proposed Code
                </div>
                <pre className="p-3 text-xs leading-5 text-ink whitespace-pre">{patch.proposedCode}</pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-panel border-t border-hairline shrink-0">
          <label className="inline-flex items-center gap-2 text-xs text-ink-muted cursor-pointer">
            <input
              type="checkbox"
              checked={rebuildAndTest}
              onChange={(e) => setRebuildAndTest(e.target.checked)}
              className="rounded border-hairline-strong accent-accent"
            />
            <FlaskConical className="w-3.5 h-3.5 text-accent" />
            Rebuild and run unit tests after applying
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReject}
              disabled={isApplying}
              className="px-3.5 py-1.5 text-xs font-medium text-ink bg-elevated hover:bg-hover border border-hairline rounded-md disabled:opacity-50 whitespace-nowrap"
            >
              Reject Change
            </button>
            <button
              type="button"
              onClick={() => onApprove(rebuildAndTest)}
              disabled={isApplying}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md disabled:opacity-50 whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              {isApplying ? 'Applying & Testing…' : 'Approve & Apply'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
