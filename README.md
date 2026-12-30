# Software Solutions Technology — AI Professional Development Suite

![Software Solutions Technology IDE Workstation](./src/assets/images/sst_ide_hero_1798646726749.jpg)

A production-quality, AI-powered multi-language Integrated Development Environment (IDE) built under the brand **Software Solutions Technology** with real-time syntax highlighting, **Auto-Lang** detection, latest compiler standards (ISO **C23**, ISO **C++23**, **TypeScript 7**, **ES2025**, **Python 3**), isolated sandbox execution, intelligent AI debugging with approval-gated diff reviews, automated unit testing, terminal, Git/GitHub source control, dependency management, and recovery backups.

---

## Key Capabilities

- **Multi-Language CodeMirror 6 Editor**: Real syntax highlighting, folding, search, clickable breakpoint gutter, diagnostic line highlights, dark/light theme switching, and inline AI code completion (`Ctrl/Cmd+Shift+I`).
- **Auto-Lang Engine**: Detects language and dialect live from file extensions, shebangs (`#!/usr/bin/env python3`), and code syntax signals (`std::views`, `fn main()`, `<?php`, `SELECT ... FROM`, etc.). Automatically configures compiler flags (`-std=c2x`, `-std=c++2b`, `-std=c++20`), injects linker flags (`-pthread`, `-lm`), extracts imports/dependencies, suggests safe file-extension renames (with backup), and offers diff-gated **Modernize to Latest** standard upgrades.
- **Compiler & Runtime Integration**: Native sandbox execution for **GCC 12 (C17/C23)**, **G++ 12 (C++17/C++20/C++23)**, **Node.js 22**, **TypeScript (`tsx`)**, **Python 3.11**, and **Git**. Additional languages (Java, C#, PHP, Go, Rust, SQL, HTML, CSS) use AI static diagnostics and virtual execution tracing when native compilers are absent on the host.
- **8-Step AI Debugging Workflow**: Detects errors → identifies exact file & line → explains root cause → proposes minimal fix → displays unified/side-by-side diff → awaits explicit user permission → creates automatic backup, rebuilds & runs tests → reports Pass/Fail outcome.
- **Step-by-Step Debugger**: Native Python `sys.settrace` execution tracing (plus AI virtual tracing for compiled languages) with breakpoints, Step Back / Step Forward, local variable inspection, and interactive call stack navigation.
- **Safety & Project Management**: Approval-gated allowlisted terminal (`shell: false`), Git/GitHub source control, dependency tracker, persistent error logs, debugging history, and one-click snapshot backups & recovery restore points.

---

## Supported Languages & Latest Standards

| Language | Standard / Version | Toolchain | Auto-Detected Flags / Notes |
| :--- | :--- | :--- | :--- |
| **C (C23)** | ISO C23 (`-std=c2x`) | GCC 12 (Native) | Auto-links `-lm`, `-pthread` |
| **C (C17)** | ISO C17 (`-std=c17`) | GCC 12 (Native) | `-Wall -Wextra` |
| **C++23** | ISO C++23 (`-std=c++2b`) | G++ 12 (Native) | Auto-links `-pthread`, `-lm` |
| **C++20** | ISO C++20 (`-std=c++20`) | G++ 12 (Native) | Ranges, Concepts, Spans |
| **C++17** | ISO C++17 (`-std=c++17`) | G++ 12 (Native) | Standard C++ fallback |
| **JavaScript** | ECMAScript 2025 | Node.js 22 (Native) | `node:assert`, `--max-old-space-size=128` |
| **TypeScript** | TypeScript 7.0 | `tsx` / Node.js 22 (Native) | `--target=ES2025 --strict` |
| **Python** | Python 3.13 syntax (3.11 runtime) | Python 3.11 (Native) | Native `sys.settrace` debugger |
| **Java** | Java 21 LTS | `javac` / AI Analyzer | JUnit 5 test templates |
| **C#** | C# 13 / .NET 9 | .NET SDK / AI Analyzer | xUnit / NUnit test templates |
| **PHP** | PHP 8.4 | PHP CLI / AI Analyzer | Strict types & security checks |
| **HTML** | HTML5 Living Standard | HTML Validator / AI | Markup diagnostics |
| **CSS** | CSS4 / Modern CSS | CSS Analyzer / AI | Style diagnostics |
| **SQL** | SQL:2023 / PostgreSQL | SQL Analyzer / AI | Injection detection |
| **Go** | Go 1.24 | Go Toolchain / AI Analyzer | `testing` package templates |
| **Rust** | Rust 2024 Edition | `rustc` / AI Analyzer | `#[test]` templates |
| **CMake** | CMake 3.30+ | CMake / AI Analyzer | Build config highlighting |

---

## System Architecture

![Software Solutions Technology System Architecture](./src/assets/images/sst_architecture_diagram_1798646725145.jpg)

```mermaid
flowchart TB
    subgraph Client["React 19 + Vite Frontend"]
        Editor["CodeMirror 6 Editor<br/>(14+ Languages, Breakpoints, Diagnostics)"]
        AutoLang["Auto-Lang Engine<br/>(src/shared/autoLang.ts)"]
        DiffUI["Diff Review Modal<br/>(Approve / Reject Gate)"]
        Panels["Workbench Panels<br/>(Output, Problems, Auto-Lang, Debugger, Tests, Terminal, Logs)"]
        Docs["Docs & Visual Diagrams Viewer"]
    end

    subgraph Server["Express Full-Stack Backend (server.ts)"]
        API["REST API Layer<br/>(zod validation)"]
        Gemini["Gemini Interactions API<br/>(server/gemini.ts)"]
        Sandbox["Isolated Compiler Sandbox<br/>(server/sandbox.ts)"]
        Store["Path-Confined Workspace Store<br/>(server/store.ts)"]
    end

    subgraph Storage["Sandboxed Persistence & Runtimes"]
        Temp["os.tmpdir() Sandbox<br/>(5s timeout, 128MB cap, no secrets)"]
        Native["Native Toolchains<br/>(GCC 12, G++ 12, Node 22, Python 3.11, Git)"]
        Vault[".sst-workspace/<br/>(Projects, Backups, Logs, History)"]
    end

    Editor --> AutoLang
    Editor --> API
    AutoLang --> API
    Panels --> API
    DiffUI --> API

    API --> Gemini
    API --> Sandbox
    API --> Store
    Sandbox --> Temp
    Temp --> Native
    Store --> Vault
```

---

## AI Debugging Workflow

![AI Debugging Workflow](./src/assets/images/sst_debug_workflow_1798646726595.jpg)

```mermaid
flowchart LR
    A["1. Detect Error<br/>(Compiler / Runtime / AI Scan)"] --> B["2. Locate Source<br/>(Exact File & Line)"]
    B --> C["3. Root Cause<br/>(AI Explanation)"]
    C --> D["4. Propose Fix<br/>(Complete Corrected Code)"]
    D --> E["5. Diff Review<br/>(Unified / Side-by-Side)"]
    E --> F{"6. User Approval?"}
    F -- "Reject" --> G["No Files Changed<br/>(Logged in History)"]
    F -- "Approve" --> H["Auto Recovery Backup<br/>+ Write Source File"]
    H --> I["7. Rebuild & Run Tests<br/>(Isolated Sandbox)"]
    I --> J["8. Report Outcome<br/>(Pass / Fail + History)"]
```

---

## Auto-Lang Detection Pipeline

```mermaid
flowchart TD
    Input["Active Buffer / Pasted Code"] --> Shebang{"Shebang Line?"}
    Shebang -- "Yes" --> Found["High-Confidence Match (99%)"]
    Shebang -- "No" --> Content["Regex & Syntax Scoring<br/>(C23, C++23, C++20, TS, Py, Rust, Go, Java, C#, PHP, SQL, HTML, CSS)"]
    Content -- "Score >= 40" --> Found
    Content -- "Low Score" --> Ext["Fallback to File Extension"]
    Ext --> Found
    Found --> Flags["Auto-Inject Compiler & Linker Flags<br/>(-std=c2x, -std=c++2b, -pthread, -lm)"]
    Found --> Imports["Extract Imports / Dependencies"]
    Found --> Sync{"Extension Mismatch?"}
    Sync -- "Yes" --> Rename["Offer One-Click Safe Rename<br/>(With Pre-Backup)"]
    Sync -- "No" --> Ready["Ready to Compile / Debug / Test"]
```

---

## REST API Reference

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/toolchains` | Probes host compilers and returns native vs. AI availability |
| `POST` | `/api/auto-lang/detect` | Auto-detects language, standard, flags, imports, and toolchain |
| `GET / POST` | `/api/projects` | List or create workspace projects |
| `GET` | `/api/projects/:id` | Load project files, metadata, and dependencies |
| `PUT / DELETE` | `/api/projects/:id/files` | Save or delete files (path-confined + optional backup) |
| `POST` | `/api/projects/:id/files/rename` | Safe extension/file rename with recovery backup |
| `POST` | `/api/projects/:id/execute` | Compile/run code in isolated temp sandbox |
| `POST` | `/api/projects/:id/debug/trace` | Native Python `sys.settrace` or virtual step trace |
| `POST` | `/api/projects/:id/tests/run` | Execute unit test suites inside sandbox |
| `POST` | `/api/ai/analyze` | Static syntax, compiler, runtime, logic, type, and security scan |
| `POST` | `/api/ai/debug` | Generate root-cause analysis + reviewable diff patch |
| `POST` | `/api/ai/upgrade-standard` | Modernize code to latest language standard (diff-gated) |
| `POST` | `/api/ai/generate` | Generate or refactor code from natural language (diff-gated) |
| `POST` | `/api/ai/complete` | Inline cursor code completion |
| `POST` | `/api/ai/tests` | Generate standalone unit test suite (diff-gated) |
| `POST` | `/api/ai/chat` | Contextual engineering chat |
| `POST` | `/api/projects/:id/patches/apply` | Create backup, apply approved diff, rebuild & run tests |
| `POST` | `/api/projects/:id/terminal` | Execute allowlisted non-privileged command (`approved: true`) |
| `GET / POST` | `/api/projects/:id/backups` | List or create recovery snapshot backups |
| `POST` | `/api/projects/:id/backups/:bk/restore` | Restore project from a recovery point |
| `GET / POST` | `/api/projects/:id/git/*` | Initialize Git, view status/log, commit, set GitHub remote |

---

## Project Structure

```text
/
├── server.ts                  # Express backend & Vite dev middleware (port 3000)
├── server/
│   ├── gemini.ts              # Server-side @google/genai Interactions API client
│   ├── sandbox.ts             # Isolated runner, toolchain probe, tracer, git & diffs
│   └── store.ts               # Path-confined project, backup, log & history store
├── src/
│   ├── App.tsx                # Main IDE shell & workflow orchestrator
│   ├── index.css              # Tailwind v4 dual-theme tokens & CodeMirror styles
│   ├── shared/
│   │   ├── types.ts           # Shared TypeScript interfaces & language specs
│   │   └── autoLang.ts        # Real-time Auto-Lang engine & flag/import scanner
│   ├── lib/api.ts             # Typed REST API client
│   ├── assets/images/         # Generated hero, architecture & workflow visuals
│   └── components/
│       ├── TopBar.tsx         # 3-zone header with Run/Build/Debug & theme controls
│       ├── ActivityRail.tsx   # Vertical IDE navigation rail
│       ├── Sidebar.tsx        # Explorer, Diagnostics, Tests, Git, Deps, Backups, Toolchains
│       ├── CodeEditor.tsx     # CodeMirror 6 editor with breakpoints & highlights
│       ├── BottomWorkbench.tsx# Output, Problems, Auto-Lang, Debugger, Tests, Terminal, Logs
│       ├── AIAssistantDrawer.tsx # AI Debug Workflow tracker, Generator & Assistant chat
│       ├── DiffReviewModal.tsx# Approval-gated unified/split diff reviewer
│       ├── DocsModal.tsx      # In-app visual diagrams & documentation viewer
│       └── Modals.tsx         # New File (Auto-Detect) & New Project modals
└── docs/
    └── ARCHITECTURE.md        # Detailed sequence & system architecture diagrams
```

---

## Security Safeguards

1. **Server-Side API Keys**: `GEMINI_API_KEY` stays strictly in server-side `process.env` and is stripped from sandbox child environments.
2. **Isolated Non-Privileged Sandbox**: User code compiles and runs inside temporary `os.tmpdir()` directories via `child_process.spawn` with `shell: false`, 5-second execution timeouts, and 128 MB Node memory limits.
3. **Approval Gates**: AI file modifications require explicit review via the Diff Review modal, and terminal commands require approval through a strict non-privileged allowlist without shell chaining or redirection.
4. **Path Confinement & Backups**: All filesystem paths are resolved and verified inside project directories (`path.sep` boundary check). Automatic recovery points are captured before patches, renames, restores, and deletions.

---

## Running Locally

```bash
npm install
npm run dev     # Runs Express + Vite middleware on http://localhost:3000
npm run build   # Builds frontend (dist/) + server bundle (dist-server.mjs)
npm start       # Serves production bundle
npm run lint    # Runs TypeScript type-checking (tsc --noEmit)
```

Ensure `GEMINI_API_KEY` is configured via your environment or the **Settings > Secrets** panel for AI analysis, debugging, completion, test generation, and standard upgrades.

---

## Copyright

© 2026 Arun kumar | Original AI Application Development.
All Rights Reserved. Do Not Copy, Reproduce or Redistribute Without Permission.
