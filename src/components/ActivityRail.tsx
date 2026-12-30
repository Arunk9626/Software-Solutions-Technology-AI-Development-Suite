import React from 'react';
import {
  FolderTree,
  AlertTriangle,
  BugPlay,
  FlaskConical,
  GitBranch,
  Package,
  History,
  Wrench,
  BookOpen,
} from 'lucide-react';

export type SidebarTab =
  | 'explorer'
  | 'diagnostics'
  | 'debug'
  | 'tests'
  | 'git'
  | 'dependencies'
  | 'backups'
  | 'toolchains';

interface ActivityRailProps {
  active: SidebarTab;
  onSelect: (tab: SidebarTab) => void;
  diagnosticCount: number;
  sidebarOpen: boolean;
  onOpenDocs: () => void;
}

const ITEMS: Array<{ id: SidebarTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'explorer', label: 'Explorer', icon: FolderTree },
  { id: 'diagnostics', label: 'Diagnostics', icon: AlertTriangle },
  { id: 'debug', label: 'AI Debug History', icon: BugPlay },
  { id: 'tests', label: 'Unit Tests', icon: FlaskConical },
  { id: 'git', label: 'Source Control', icon: GitBranch },
  { id: 'dependencies', label: 'Dependencies', icon: Package },
  { id: 'backups', label: 'Backups', icon: History },
  { id: 'toolchains', label: 'Toolchains', icon: Wrench },
];

export const ActivityRail: React.FC<ActivityRailProps> = ({
  active,
  onSelect,
  diagnosticCount,
  sidebarOpen,
  onOpenDocs,
}) => {
  return (
    <nav
      aria-label="IDE Sections"
      className="flex flex-col items-center justify-between w-12 py-2 bg-panel border-r border-hairline shrink-0"
    >
      <div className="flex flex-col items-center gap-1">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = sidebarOpen && active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              title={item.label}
              aria-label={item.label}
              className={`relative flex items-center justify-center w-9 h-9 rounded-md transition-colors ${
                isActive
                  ? 'bg-accent/15 text-accent'
                  : 'text-ink-muted hover:text-ink hover:bg-elevated'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              {item.id === 'diagnostics' && diagnosticCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[14px] h-[14px] px-0.5 text-[10px] font-semibold font-mono tabular-nums leading-[14px] text-center rounded-full bg-err text-white">
                  {diagnosticCount > 9 ? '9+' : diagnosticCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onOpenDocs}
        title="Docs & Diagrams"
        aria-label="Open Docs and Diagrams"
        className="flex items-center justify-center w-9 h-9 rounded-md text-ink-muted hover:text-ink hover:bg-elevated transition-colors"
      >
        <BookOpen className="w-[18px] h-[18px]" />
      </button>
    </nav>
  );
};
