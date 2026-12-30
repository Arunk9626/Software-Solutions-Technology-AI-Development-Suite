import React, { useState } from 'react';
import { X } from 'lucide-react';
import { SUPPORTED_LANGUAGES, type LanguageId } from '../shared/types.ts';

const STARTER_TEMPLATES: Record<string, string> = {
  auto: '// Paste code in ANY language here.\n// Software Solutions Technology will auto-detect the language, latest standard, compiler flags, and imports.\n',
  c23: '#include <stdio.h>\n#include <stdbool.h>\n\nint main(void) {\n    bool ready = true;\n    printf("Hello from Software Solutions Technology (ISO C23): %d\\n", ready);\n    return 0;\n}\n',
  c: '#include <stdio.h>\n\nint main(void) {\n    printf("Hello from Software Solutions Technology (C17)\\n");\n    return 0;\n}\n',
  cpp23: '#include <iostream>\n#include <vector>\n#include <ranges>\n\nint main() {\n    std::vector<int> values = {1, 2, 3, 4, 5};\n    auto evens = values | std::views::filter([](int n) { return n % 2 == 0; });\n    std::cout << "C++23 even values:";\n    for (int n : evens) std::cout << " " << n;\n    std::cout << "\\n";\n    return 0;\n}\n',
  cpp: '#include <iostream>\n\nint main() {\n    std::cout << "Hello from C++17\\n";\n    return 0;\n}\n',
  cpp20: '#include <iostream>\n#include <vector>\n\nint main() {\n    std::vector<int> values = {1, 2, 3, 4};\n    std::cout << "C++20 items: " << values.size() << "\\n";\n    return 0;\n}\n',
  javascript: 'console.log("Hello from Node.js 22 (ES2025)");\n',
  typescript: 'const message: string = "Hello from TypeScript 7";\nconsole.log(message);\n',
  python: 'def main() -> None:\n    print("Hello from Python 3")\n\nif __name__ == "__main__":\n    main()\n',
  java: 'public class App {\n    public static void main(String[] args) {\n        System.out.println("Hello from Java 21");\n    }\n}\n',
  csharp: 'using System;\n\nclass App {\n    static void Main() {\n        Console.WriteLine("Hello from C# 13 / .NET 9");\n    }\n}\n',
  php: '<?php\ndeclare(strict_types=1);\necho "Hello from PHP 8.4\\n";\n',
  html: '<!doctype html>\n<html lang="en">\n  <head><meta charset="UTF-8" /><title>Page</title></head>\n  <body><h1>Hello</h1></body>\n</html>\n',
  css: 'body {\n  margin: 0;\n  font-family: system-ui, sans-serif;\n}\n',
  sql: 'SELECT id, name FROM projects ORDER BY id DESC;\n',
  go: 'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("Hello from Go 1.24")\n}\n',
  rust: 'fn main() {\n    println!("Hello from Rust 2024");\n}\n',
  cmake: 'cmake_minimum_required(VERSION 3.30)\nproject(App)\n',
  json: '{\n  "name": "app"\n}\n',
  text: '',
};

interface NewFileModalProps {
  onClose: () => void;
  onCreate: (path: string, content: string) => void;
}

export const NewFileModal: React.FC<NewFileModalProps> = ({ onClose, onCreate }) => {
  const [language, setLanguage] = useState<LanguageId | 'auto'>('auto');
  const [fileName, setFileName] = useState('scratch.txt');

  const handleLangChange = (next: LanguageId | 'auto') => {
    setLanguage(next);
    if (next === 'auto') {
      setFileName('scratch.txt');
      return;
    }
    const meta = SUPPORTED_LANGUAGES.find((l) => l.id === next);
    const base = fileName.replace(/\.[^.]+$/, '') || 'module';
    setFileName(`${base}${meta?.extension || '.txt'}`);
  };

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-md bg-panel border border-hairline-strong rounded-lg overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-hairline">
          <h3 className="text-sm font-semibold text-ink">Create New File</h3>
          <button type="button" onClick={onClose} className="p-1 text-ink-muted hover:text-ink">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!fileName.trim()) return;
            onCreate(fileName.trim(), STARTER_TEMPLATES[language] ?? '');
          }}
          className="p-4 space-y-3"
        >
          <div className="space-y-1">
            <label className="text-xs font-medium text-ink-muted">Language / Standard</label>
            <select
              value={language}
              onChange={(e) => handleLangChange(e.target.value as LanguageId | 'auto')}
              className="w-full px-2.5 py-1.5 text-xs bg-elevated border border-hairline rounded-md text-ink focus:outline-none focus:border-accent"
            >
              <option value="auto">Auto-Detect (Paste Any Language)</option>
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label} — {l.latestStandard}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-ink-muted">File Path</label>
            <input
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="e.g., src/main.cpp"
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-elevated border border-hairline rounded-md text-ink focus:outline-none focus:border-accent"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-3 py-1.5 text-xs bg-elevated border border-hairline rounded-md text-ink">
              Cancel
            </button>
            <button type="submit" className="px-3.5 py-1.5 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md">
              Create File
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface NewProjectModalProps {
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    description: string;
    primaryLanguage: LanguageId;
    starterFileName: string;
    starterContent: string;
  }) => void;
}

export const NewProjectModal: React.FC<NewProjectModalProps> = ({ onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState<LanguageId>('cpp20');

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-md bg-panel border border-hairline-strong rounded-lg overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-hairline">
          <h3 className="text-sm font-semibold text-ink">Create New Project</h3>
          <button type="button" onClick={onClose} className="p-1 text-ink-muted hover:text-ink">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const meta = SUPPORTED_LANGUAGES.find((l) => l.id === language);
            const starterFileName = `main${meta?.extension || '.txt'}`;
            onCreate({
              name: name.trim(),
              description: description.trim(),
              primaryLanguage: language,
              starterFileName,
              starterContent: STARTER_TEMPLATES[language] ?? '',
            });
          }}
          className="p-4 space-y-3"
        >
          <div className="space-y-1">
            <label className="text-xs font-medium text-ink-muted">Project Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Network Router"
              className="w-full px-2.5 py-1.5 text-xs bg-elevated border border-hairline rounded-md text-ink focus:outline-none focus:border-accent"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-ink-muted">Primary Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageId)}
              className="w-full px-2.5 py-1.5 text-xs bg-elevated border border-hairline rounded-md text-ink focus:outline-none focus:border-accent"
            >
              {SUPPORTED_LANGUAGES.slice(0, 14).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-ink-muted">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional summary"
              className="w-full px-2.5 py-1.5 text-xs bg-elevated border border-hairline rounded-md text-ink focus:outline-none focus:border-accent"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-3 py-1.5 text-xs bg-elevated border border-hairline rounded-md text-ink">
              Cancel
            </button>
            <button type="submit" disabled={!name.trim()} className="px-3.5 py-1.5 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md disabled:opacity-50">
              Create Project
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
