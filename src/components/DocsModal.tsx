import React, { useState } from 'react';
import { X, Layers, GitMerge, Cpu, ShieldCheck, Code2 } from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../shared/types.ts';

interface DocsModalProps {
  onClose: () => void;
}

const IMAGE_ASSETS = {
  hero: '/src/assets/images/sst_ide_hero_1798646726749.jpg',
  architecture: '/src/assets/images/sst_architecture_diagram_1798646725145.jpg',
  workflow: '/src/assets/images/sst_debug_workflow_1798646726595.jpg',
};

interface ResilientImageProps {
  src: string;
  alt: string;
  title: string;
  subtitle: string;
}

const ResilientImage: React.FC<ResilientImageProps> = ({ src, alt, title, subtitle }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="flex flex-col items-center justify-center aspect-video w-full bg-elevated border border-hairline rounded-lg p-6 text-center space-y-2">
        <Layers className="w-8 h-8 text-accent" />
        <div className="text-sm font-semibold text-ink">{title}</div>
        <div className="text-xs text-ink-muted max-w-md">{subtitle}</div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full aspect-video object-cover rounded-lg border border-hairline bg-elevated"
    />
  );
};

export const DocsModal: React.FC<DocsModalProps> = ({ onClose }) => {
  const [section, setSection] = useState<'overview' | 'diagrams' | 'standards' | 'security'>('overview');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Documentation and Architecture Diagrams"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="flex flex-col w-full max-w-5xl max-h-[90vh] bg-panel border border-hairline-strong rounded-lg overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-hairline shrink-0">
          <div>
            <h2 className="text-base font-semibold text-ink">Documentation, Visuals &amp; Diagrams</h2>
            <p className="text-xs text-ink-faint">
              Software Solutions Technology · README, system diagrams, latest standards, and security architecture
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close documentation"
            className="p-1.5 text-ink-muted hover:text-ink hover:bg-elevated rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-5 py-2 border-b border-hairline bg-elevated shrink-0 overflow-x-auto">
          {(
            [
              { id: 'overview', label: 'Overview & README' },
              { id: 'diagrams', label: 'Architecture & Workflow Diagrams' },
              { id: 'standards', label: 'Auto-Lang & Latest Standards' },
              { id: 'security', label: 'Security Model' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                section === t.id
                  ? 'bg-panel text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-canvas">
          {section === 'overview' && (
            <div className="space-y-6">
              <ResilientImage
                src={IMAGE_ASSETS.hero}
                alt="Software Solutions Technology AI Development Workstation"
                title="Software Solutions Technology IDE"
                subtitle="Multi-language AI-powered development workspace with sandboxed execution and intelligent debugging."
              />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                    <Code2 className="w-4 h-4 text-accent" />
                    Auto-Lang Detection
                  </div>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    Detects C23, C++23, C++20, TypeScript 7, ES2025, Python, Java 21, C# 13, PHP 8.4, Go 1.24, Rust 2024, SQL, HTML5, CSS4, and CMake live from code and shebangs.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                    <Cpu className="w-4 h-4 text-accent" />
                    Isolated Compiler Sandbox
                  </div>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    Runs GCC 12, G++ 12, Node.js 22, tsx, and Python 3.11 inside temporary sandboxed directories with strict time, memory, and privilege limits.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                    <GitMerge className="w-4 h-4 text-accent" />
                    Diff-Gated AI Fixes
                  </div>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    Every proposed patch and standard modernization opens in a unified or split diff viewer and creates an automatic recovery backup before writing.
                  </p>
                </div>
              </div>
              <div className="text-xs text-ink-faint border-t border-hairline pt-4">
                Full Markdown documentation and Mermaid diagrams are saved in <span className="font-mono text-ink">README.md</span> and <span className="font-mono text-ink">docs/ARCHITECTURE.md</span>.
              </div>
            </div>
          )}

          {section === 'diagrams' && (
            <div className="space-y-8">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-ink">01. System Architecture</h3>
                <p className="text-xs text-ink-muted">
                  Four-layer architecture separating the browser editor client, validated Express API layer, isolated temporary compiler sandbox, and recovery backup vault.
                </p>
                <ResilientImage
                  src={IMAGE_ASSETS.architecture}
                  alt="Isometric System Architecture Diagram of Software Solutions Technology IDE"
                  title="System Architecture"
                  subtitle="Editor Client → API Gateway → Isolated Compiler Sandbox → Backup Vault"
                />
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-ink">02. AI Debugging &amp; Approval Workflow</h3>
                <p className="text-xs text-ink-muted">
                  Detect error → Root cause analysis → Side-by-side diff comparison → Explicit approval checkpoint → Automated rebuild, unit tests, and verification.
                </p>
                <ResilientImage
                  src={IMAGE_ASSETS.workflow}
                  alt="AI Debugging Workflow Flowchart"
                  title="AI Debugging Workflow"
                  subtitle="Error Detection → Root Cause → Code Diff → Approval Gate → Verification"
                />
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-ink">03. Auto-Lang Execution Pipeline</h3>
                <div className="p-4 bg-panel border border-hairline rounded-lg overflow-x-auto">
                  <svg viewBox="0 0 820 120" className="w-full min-w-[640px] h-auto" role="img" aria-label="Auto-Lang pipeline flowchart">
                    <defs>
                      <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                        <path d="M0,0 L8,4 L0,8 Z" fill="#3b82f6" />
                      </marker>
                    </defs>
                    {[
                      { x: 10, label: 'Pasted Code', sub: 'Any extension' },
                      { x: 175, label: 'Auto-Detect', sub: 'Shebang / Syntax' },
                      { x: 340, label: 'Flags & Imports', sub: '-std=c++2b -pthread' },
                      { x: 505, label: 'Sandbox Run', sub: 'GCC / Node / Python' },
                      { x: 670, label: 'Diagnostics', sub: 'Line + AI Fix Diff' },
                    ].map((node, i) => (
                      <g key={node.label}>
                        <rect x={node.x} y={24} width="136" height="68" rx="8" fill="var(--surface-elevated)" stroke="var(--border-hairline-strong)" />
                        <text x={node.x + 68} y={53} textAnchor="middle" fill="var(--text-primary)" fontSize="12" fontWeight="600">
                          {node.label}
                        </text>
                        <text x={node.x + 68} y={73} textAnchor="middle" fill="var(--text-secondary)" fontSize="10" fontFamily="JetBrains Mono, monospace">
                          {node.sub}
                        </text>
                        {i < 4 && (
                          <line
                            x1={node.x + 138}
                            y1={58}
                            x2={node.x + 162}
                            y2={58}
                            stroke="#3b82f6"
                            strokeWidth="2"
                            markerEnd="url(#arrow)"
                          />
                        )}
                      </g>
                    ))}
                  </svg>
                </div>
              </div>
            </div>
          )}

          {section === 'standards' && (
            <div className="overflow-x-auto border border-hairline rounded-lg bg-panel">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-elevated border-b border-hairline text-[11px] text-ink-faint">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Language</th>
                    <th className="py-2.5 px-4 font-medium">Latest Standard</th>
                    <th className="py-2.5 px-4 font-medium">Extension</th>
                    <th className="py-2.5 px-4 font-medium">Toolchain</th>
                    <th className="py-2.5 px-4 font-medium">Compiler Flag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {SUPPORTED_LANGUAGES.filter((l) => l.id !== 'text').map((lang) => (
                    <tr key={lang.id} className="hover:bg-elevated/50">
                      <td className="py-2 px-4 font-medium text-ink">{lang.label}</td>
                      <td className="py-2 px-4 text-ink-muted">{lang.latestStandard}</td>
                      <td className="py-2 px-4 font-mono text-ink-faint">{lang.extension}</td>
                      <td className="py-2 px-4 text-ink-muted">{lang.toolchain}</td>
                      <td className="py-2 px-4 font-mono text-accent">{lang.compilerFlag || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {section === 'security' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {[
                {
                  title: 'Server-Side API Boundary',
                  body: 'All Gemini Interactions API calls execute exclusively inside server.ts using process.env.GEMINI_API_KEY. Child execution sandboxes receive a sanitized environment with zero secrets.',
                },
                {
                  title: 'Isolated Sandbox Limits',
                  body: 'Code compiles and runs inside ephemeral os.tmpdir() directories using spawn with shell: false, 5-second timeouts, 128MB heap cap for Node.js, and 256KB output bounds.',
                },
                {
                  title: 'Approval-Gated Modifications & Terminal',
                  body: 'AI patches never overwrite files silently. Users review exact diffs and approve before writing. Terminal commands pass a strict non-privileged allowlist blocking chaining and redirection.',
                },
                {
                  title: 'Path Confinement & Recovery Points',
                  body: 'Every workspace read, write, rename, and delete validates path.resolve() remains within the project sandbox using a trailing path.sep check, with automatic snapshots taken before mutations.',
                },
              ].map((item) => (
                <div key={item.title} className="p-4 bg-panel border border-hairline rounded-lg space-y-1.5">
                  <div className="inline-flex items-center gap-2 font-semibold text-ink">
                    <ShieldCheck className="w-4 h-4 text-ok" />
                    {item.title}
                  </div>
                  <p className="text-ink-muted leading-relaxed">{item.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-t border-hairline bg-panel text-[11px] text-ink-faint shrink-0">
          <span>© 2026 Arun kumar | Original AI Application Development.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 text-xs font-medium text-ink bg-elevated hover:bg-hover border border-hairline rounded-md"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
