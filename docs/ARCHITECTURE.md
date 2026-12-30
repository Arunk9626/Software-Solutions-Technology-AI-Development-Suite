# Architecture & Sequence Diagrams — Software Solutions Technology IDE

This document contains detailed technical diagrams describing how the frontend editor, **Auto-Lang** engine, isolated compiler sandbox, AI debugging service, and backup store collaborate.

---

## 1. Visual Architecture Overview

![System Architecture Diagram](../src/assets/images/sst_architecture_diagram_1798646725145.jpg)

---

## 2. Layered Component Diagram

```text
+-----------------------------------------------------------------------+
|  Browser Client (React 19 + TypeScript + Tailwind v4 + CodeMirror 6)  |
|  [TopBar] [ActivityRail] [Sidebar] [CodeEditor] [AI Drawer] [Docs]    |
|  [BottomWorkbench: Output | Problems | Auto-Lang | Debug | Tests ...] |
+-----------------------------------+-----------------------------------+
                                    | HTTP / JSON (/api/*)
                                    v
+-----------------------------------------------------------------------+
|  Express Backend (server.ts — port 3000, zod input validation)        |
|                                                                       |
|  +------------------+  +--------------------+  +-------------------+  |
|  | server/gemini.ts |  | server/sandbox.ts  |  | server/store.ts   |  |
|  | Interactions API |  | GCC/G++/Node/Py    |  | Path-Confined FS  |  |
|  | (gemini-helium)  |  | sys.settrace       |  | Backups & History |  |
|  +------------------+  +--------------------+  +-------------------+  |
+----------+------------------------+------------------------+----------+
           |                        |                        |
           v                        v                        v
     Gemini Cloud API      os.tmpdir() Sandbox        .sst-workspace/
    (server-side key)     (5s / 128MB / no env)     (projects, backups)
```

---

## 3. Sequence Diagram — Run / Build with Auto-Lang

```mermaid
sequenceDiagram
    actor User
    participant Editor as CodeEditor + Auto-Lang
    participant API as Express (/api/projects/:id/execute)
    participant Sandbox as Isolated Temp Sandbox
    participant Store as Workspace Logs (.sst-workspace)

    User->>Editor: Pastes code & clicks Run
    Editor->>Editor: detectLanguageAuto() identifies dialect & flags
    Editor->>API: POST { entryFile, language, autoLang: true, overrideContent }
    API->>Sandbox: Create temp dir + write files + sanitized env
    Sandbox->>Sandbox: Inject -std=c2x / -std=c++2b / -pthread / -lm
    Sandbox->>Sandbox: Compile & execute (5s timeout, shell: false)
    Sandbox-->>API: { exitCode, stdout, stderr, diagnostics }
    API->>Store: Persist diagnostics into project error logs
    API->>Sandbox: Remove temp directory completely
    API-->>Editor: Return ExecutionResult
    Editor-->>User: Display Output or jump to Problems tab
```

---

## 4. Sequence Diagram — AI Debugging & Diff Approval Workflow

![AI Debugging Workflow](../src/assets/images/sst_debug_workflow_1798646726595.jpg)

```mermaid
sequenceDiagram
    actor User
    participant UI as IDE + DiffReviewModal
    participant API as Express Server
    participant AI as Gemini (gemini-helium)
    participant Store as Backup Vault
    participant Sandbox as Build & Test Sandbox

    User->>UI: Click "Start AI Debug Session"
    UI->>API: POST /api/ai/debug { file, content, errorContext }
    API->>AI: Request structured JSON (rootCause, targetLine, correctedCode)
    AI-->>API: Validated patch object
    API->>API: Compute exact diffLines & unifiedDiff
    API->>Store: Record history entry (status: "proposed")
    API-->>UI: Return ProposedPatch (source file NOT modified)
    UI-->>User: Open Unified / Split Diff Review Modal
    alt User Rejects
        User->>UI: Click "Reject Change"
        UI->>API: POST /api/projects/:id/patches/reject
        API->>Store: Update status to "rejected"
    else User Approves
        User->>UI: Click "Approve & Apply"
        UI->>API: POST /api/projects/:id/patches/apply
        API->>Store: Create automatic recovery backup
        API->>Store: Write approved code to file
        API->>Sandbox: Rebuild & execute unit tests
        Sandbox-->>API: { buildResult, testResult, succeeded }
        API->>Store: Update history (applied-passed / applied-failed)
        API-->>UI: Refresh file, show test report & backup info
    end
```

---

## 5. Sandbox Security Boundary Diagram

```mermaid
flowchart LR
    Untrusted["User Code / Terminal Input"] --> Validate["zod Validation &<br/>Allowlist Check"]
    Validate --> PathCheck["path.resolve()<br/>+ trailing path.sep Guard"]
    PathCheck --> StripEnv["Strip Secrets<br/>(no GEMINI_API_KEY)"]
    StripEnv --> Spawn["spawn(cmd, args, { shell: false })<br/>5s Timeout · 128MB Heap · 256KB Output"]
    Spawn --> Clean["Delete Temporary Sandbox Dir"]
```

---

## 6. Copyright

© 2026 Arun kumar | Original AI Application Development.
All Rights Reserved. Do Not Copy, Reproduce or Redistribute Without Permission.
