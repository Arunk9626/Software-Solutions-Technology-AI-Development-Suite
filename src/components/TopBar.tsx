import React from 'react';
import { Play, Bug, Sun, Moon, PanelRightOpen, PanelRightClose, Hammer } from 'lucide-react';
import type { ProjectSummary } from '../shared/types.ts';

interface TopBarProps {
  projectName: string;
  activeFile: string | null;
  projects: ProjectSummary[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onRun: () => void;
  onBuild: () => void;
  onDebug: () => void;
  isRunning: boolean;
  isDebugging: boolean;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  aiDrawerOpen: boolean;
  onToggleAiDrawer: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeFile,
  projects,
  activeProjectId,
  onSelectProject,
  onRun,
  onBuild,
  onDebug,
  isRunning,
  isDebugging,
  theme,
  onToggleTheme,
  aiDrawerOpen,
  onToggleAiDrawer,
}) => {
  return (
    <header className="relative flex items-center justify-between gap-6 px-4 h-12 border-b border-black/25 shrink-0 overflow-hidden bg-[linear-gradient(90deg,#1d4ed8_0%,#6d28d9_26%,#be185d_52%,#c2410c_78%,#047857_100%)]">
      {/* Subtle scrim ensures crisp WCAG text contrast across every color stop */}
      <div aria-hidden="true" className="absolute inset-0 bg-black/20 pointer-events-none" />

      {/* Zone 1: Brand Wordmark */}
      <div className="relative z-10 flex items-center gap-3 min-w-0 shrink-0">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="shrink-0 text-white"
        >
          <rect x="2.5" y="2.5" width="19" height="19" rx="4" stroke="currentColor" strokeWidth="1.75" />
          <path d="M8.5 8.5L5.5 12L8.5 15.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M15.5 8.5L18.5 12L15.5 15.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13 7.5L11 16.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
        <span className="text-sm font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
          Software Solutions Technology
        </span>
      </div>

      {/* Zone 2: Contextual Breadcrumb & Project Selector */}
      <div className="relative z-10 hidden md:flex items-center gap-2 text-xs text-white/85 min-w-0">
        <select
          aria-label="Select project"
          value={activeProjectId}
          onChange={(e) => onSelectProject(e.target.value)}
          className="bg-slate-950/50 border border-white/25 rounded-md px-2.5 py-1 text-xs font-medium text-white focus:outline-none focus:border-white max-w-[220px] truncate"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id} className="bg-slate-900 text-white">
              {p.name}
            </option>
          ))}
        </select>
        {activeFile && (
          <>
            <span className="text-white/60" aria-hidden="true">/</span>
            <span className="font-mono text-white font-medium truncate max-w-[260px]">{activeFile}</span>
          </>
        )}
      </div>

      {/* Zone 3: Primary Execution Actions */}
      <div className="relative z-10 flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onBuild}
          disabled={!activeFile || isRunning}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-950/45 hover:bg-slate-950/65 border border-white/25 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Hammer className="w-3.5 h-3.5" />
          Build
        </button>
        <button
          type="button"
          onClick={onDebug}
          disabled={!activeFile || isDebugging}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-950/45 hover:bg-slate-950/65 border border-white/25 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Bug className="w-3.5 h-3.5" />
          {isDebugging ? 'Tracing…' : 'Debug'}
        </button>
        <button
          type="button"
          onClick={onRun}
          disabled={!activeFile || isRunning}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-white hover:bg-slate-100 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          {isRunning ? 'Running…' : 'Run'}
        </button>
        <div className="w-px h-5 bg-white/30 mx-1" aria-hidden="true" />
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label="Toggle color theme"
          className="p-1.5 text-white/90 hover:text-white hover:bg-slate-950/35 rounded-md transition-colors shrink-0"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={onToggleAiDrawer}
          title={aiDrawerOpen ? 'Hide AI Workbench' : 'Open AI Workbench'}
          aria-label="Toggle AI Workbench"
          className="p-1.5 text-white/90 hover:text-white hover:bg-slate-950/35 rounded-md transition-colors shrink-0"
        >
          {aiDrawerOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};
