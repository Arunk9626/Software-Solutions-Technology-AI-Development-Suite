import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  BackupRecord,
  DebugHistoryEntry,
  DependencyItem,
  ErrorLogEntry,
  LanguageId,
  Project,
  ProjectFile,
  ProjectSummary,
} from '../src/shared/types.ts';

export const WORKSPACE_ROOT = path.resolve(process.cwd(), '.sst-workspace');
const PROJECTS_DIR = path.join(WORKSPACE_ROOT, 'projects');
const BACKUPS_DIR = path.join(WORKSPACE_ROOT, 'backups');
const META_DIR = path.join(WORKSPACE_ROOT, 'meta');

export function resolveSafePath(baseDir: string, relativePath: string): string {
  const normalized = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, normalized);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Access denied: path escapes the project sandbox.');
  }
  return resolvedTarget;
}

export function inferLanguage(filePath: string): LanguageId {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('cmakelists.txt') || lower.endsWith('.cmake')) return 'cmake';
  if (lower.endsWith('.cpp') || lower.endsWith('.cc') || lower.endsWith('.cxx') || lower.endsWith('.hpp')) return 'cpp20';
  if (lower.endsWith('.c') || lower.endsWith('.h')) return 'c';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.jsx')) return 'javascript';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.cs')) return 'csharp';
  if (lower.endsWith('.php')) return 'php';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.go')) return 'go';
  if (lower.endsWith('.rs')) return 'rust';
  if (lower.endsWith('.json')) return 'json';
  return 'text';
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function collectFiles(dir: string, rootDir: string): ProjectFile[] {
  const results: ProjectFile[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.git') || entry.name === 'node_modules') continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath, rootDir));
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, fullPath).replace(/\\/g, '/');
      const stat = fs.statSync(fullPath);
      const isTest =
        rel.includes('test_') ||
        rel.includes('.test.') ||
        rel.includes('_test.') ||
        rel.startsWith('tests/');
      results.push({
        path: rel,
        name: entry.name,
        language: inferLanguage(rel),
        content: fs.readFileSync(fullPath, 'utf8'),
        isTest,
        updatedAt: stat.mtime.toISOString(),
      });
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

interface StoredProjectMeta {
  id: string;
  name: string;
  description: string;
  primaryLanguage: LanguageId;
  updatedAt: string;
  githubRepo?: string;
  dependencies: DependencyItem[];
}

interface BackupSnapshot extends BackupRecord {
  files: { path: string; content: string }[];
}

export function ensureWorkspaceSeeded(): void {
  fs.mkdirSync(PROJECTS_DIR, { recursive: true });
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  fs.mkdirSync(META_DIR, { recursive: true });

  const metaIndex = readJson<StoredProjectMeta[]>(path.join(META_DIR, 'projects.json'), []);
  if (metaIndex.length > 0) return;

  const now = new Date().toISOString();

  const seedProjects: Array<{ meta: StoredProjectMeta; files: Record<string, string> }> = [
    {
      meta: {
        id: 'systems-cpp20',
        name: 'Systems Core (C++20)',
        description: 'Task scheduler and geometry library built with C++20, C, and CMake.',
        primaryLanguage: 'cpp20',
        updatedAt: now,
        githubRepo: '',
        dependencies: [
          { name: 'cmake', version: '3.25+', ecosystem: 'cmake', scope: 'dev' },
          { name: 'gcc-12', version: '12.2.0', ecosystem: 'system', scope: 'dev' },
          { name: 'googletest', version: '1.14.0', ecosystem: 'cmake', scope: 'dev' },
        ],
      },
      files: {
        'main.cpp': `#include <iostream>
#include <vector>
#include <string>
#include <numeric>

struct Task {
    std::string name;
    int priority;
    int durationMs;
};

int computeTotalDuration(const std::vector<Task>& tasks) {
    int total = 0;
    for (const auto& task : tasks) {
        total += task.durationMs;
    }
    return total;
}

int main() {
    std::vector<Task> queue = {
        {"Compile AST", 1, 140},
        {"Link Symbols", 2, 95},
        {"Run Sanitizers", 1, 210}
    };

    int total = computeTotalDuration(queue);
    int average = total / static_cast<int>(queue.size());

    std::cout << "Tasks queued: " << queue.size() << std::endl;
    std::cout << "Total duration: " << total << "ms" << std::endl;
    std::cout << "Average duration: " << average << "ms" << std::endl;
    return 0;
}
`,
        'diagnostics_demo.cpp': `#include <iostream>
#include <vector>
#include <string>

// Deliberate bugs for testing GCC diagnostics & AI Debugging Workflow:
// 1. Out-of-bounds loop condition (<= instead of <)
// 2. Division by zero guard missing when input is empty
double calculateAverage(const std::vector<int>& values) {
    int sum = 0;
    for (size_t i = 0; i <= values.size(); ++i) {
        sum += values[i];
    }
    return static_cast<double>(sum) / values.size();
}

int main() {
    std::vector<int> metrics = {12, 18, 24, 30};
    double avg = calculateAverage(metrics);
    std::cout << "Average metric: " << avg << std::endl;
    return 0;
}
`,
        'geometry.c': `#include <stdio.h>
#include <math.h>

typedef struct {
    double x;
    double y;
} Point;

double distance(Point a, Point b) {
    double dx = b.x - a.x;
    double dy = b.y - a.y;
    return sqrt(dx * dx + dy * dy);
}

int main(void) {
    Point p1 = {0.0, 0.0};
    Point p2 = {3.0, 4.0};
    printf("Distance: %.2f\\n", distance(p1, p2));
    return 0;
}
`,
        'CMakeLists.txt': `cmake_minimum_required(VERSION 3.20)
project(SystemsCore LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_C_STANDARD 17)

add_executable(scheduler main.cpp)
target_compile_options(scheduler PRIVATE -Wall -Wextra -Wpedantic)

add_executable(geometry geometry.c)
target_link_libraries(geometry PRIVATE m)
`,
        'test_scheduler.cpp': `#include <cassert>
#include <iostream>
#include <vector>
#include <string>

struct Task {
    std::string name;
    int priority;
    int durationMs;
};

int computeTotalDuration(const std::vector<Task>& tasks) {
    int total = 0;
    for (const auto& t : tasks) total += t.durationMs;
    return total;
}

int main() {
    std::vector<Task> empty;
    assert(computeTotalDuration(empty) == 0);

    std::vector<Task> sample = {{"Parse", 1, 50}, {"Emit", 2, 70}};
    assert(computeTotalDuration(sample) == 120);

    std::cout << "PASS: test_empty_queue" << std::endl;
    std::cout << "PASS: test_sum_durations" << std::endl;
    return 0;
}
`,
      },
    },
    {
      meta: {
        id: 'analytics-python',
        name: 'Analytics Engine (Python & SQL)',
        description: 'Data processing pipeline with real step-by-step Python tracing and SQL queries.',
        primaryLanguage: 'python',
        updatedAt: now,
        githubRepo: '',
        dependencies: [
          { name: 'python', version: '3.11.2', ecosystem: 'system', scope: 'runtime' },
          { name: 'pytest', version: '8.2.0', ecosystem: 'pip', scope: 'dev' },
        ],
      },
      files: {
        'analyzer.py': `def calculate_velocity(distances, times):
    rates = []
    for d, t in zip(distances, times):
        if t == 0:
            raise ValueError("Time interval cannot be zero")
        rates.append(round(d / t, 2))
    return rates

def summarize(rates):
    total = sum(rates)
    avg = round(total / len(rates), 2) if rates else 0.0
    return {"count": len(rates), "average": avg, "max": max(rates) if rates else 0.0}

if __name__ == "__main__":
    distances = [120, 200, 150, 90]
    times = [2.0, 2.5, 3.0, 1.5]
    rates = calculate_velocity(distances, times)
    report = summarize(rates)
    print("Rates:", rates)
    print("Summary:", report)
`,
        'test_analyzer.py': `import unittest
from analyzer import calculate_velocity, summarize

class TestAnalyzer(unittest.TestCase):
    def test_velocity_basic(self):
        result = calculate_velocity([100, 150], [2, 3])
        self.assertEqual(result, [50.0, 50.0])

    def test_zero_time_raises(self):
        with self.assertRaises(ValueError):
            calculate_velocity([100], [0])

    def test_summarize_empty(self):
        self.assertEqual(summarize([]), {"count": 0, "average": 0.0, "max": 0.0})

if __name__ == "__main__":
    unittest.main(verbosity=2)
`,
        'queries.sql': `-- Monthly latency percentiles by service
SELECT
    service_name,
    COUNT(*) AS total_requests,
    ROUND(AVG(duration_ms), 2) AS avg_latency_ms,
    MAX(duration_ms) AS peak_latency_ms
FROM request_metrics
WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY service_name
ORDER BY avg_latency_ms DESC;
`,
      },
    },
    {
      meta: {
        id: 'api-typescript',
        name: 'API Service (TypeScript / JS)',
        description: 'Node.js & TypeScript service module with unit tests and security diagnostics.',
        primaryLanguage: 'typescript',
        updatedAt: now,
        githubRepo: '',
        dependencies: [
          { name: 'node', version: '22.24.0', ecosystem: 'system', scope: 'runtime' },
          { name: 'typescript', version: '7.0.2', ecosystem: 'npm', scope: 'dev' },
          { name: 'zod', version: '4.6.7', ecosystem: 'npm', scope: 'runtime' },
        ],
      },
      files: {
        'service.ts': `export interface OrderItem {
  sku: string;
  priceCents: number;
  quantity: number;
}

export function calculateInvoiceTotal(items: OrderItem[], taxRate: number): number {
  if (taxRate < 0 || taxRate > 0.5) {
    throw new Error('Tax rate out of supported range.');
  }
  const subtotal = items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0);
  return Math.round(subtotal * (1 + taxRate));
}

const sampleOrder: OrderItem[] = [
  { sku: 'SST-CORE-01', priceCents: 4900, quantity: 2 },
  { sku: 'SST-DBG-02', priceCents: 1900, quantity: 1 },
];

console.log('Subtotal + 10% tax (cents):', calculateInvoiceTotal(sampleOrder, 0.1));
`,
        'security_sample.js': `// Sample with security issues to showcase static vulnerability detection
function buildUserQuery(userInput) {
  // Warning: direct string concatenation into SQL query
  return "SELECT id, email FROM users WHERE username = '" + userInput + "'";
}

function renderBanner(label) {
  return "<div>" + label + "</div>";
}

console.log("Query preview:", buildUserQuery("arun"));
console.log("Banner:", renderBanner("Software Solutions Technology"));
`,
        'service.test.ts': `import assert from 'node:assert/strict';
import { calculateInvoiceTotal } from './service.ts';

const total = calculateInvoiceTotal([{ sku: 'A', priceCents: 1000, quantity: 3 }], 0.1);
assert.equal(total, 3300);
console.log('PASS: calculateInvoiceTotal applies tax accurately');

assert.throws(() => calculateInvoiceTotal([], 1.2));
console.log('PASS: rejects invalid tax rates');
`,
      },
    },
    {
      meta: {
        id: 'polyglot-suite',
        name: 'Polyglot Showcase',
        description: 'Multi-language templates covering Java, C#, PHP, Go, Rust, HTML, and CSS.',
        primaryLanguage: 'rust',
        updatedAt: now,
        githubRepo: '',
        dependencies: [],
      },
      files: {
        'Main.java': `import java.util.List;

public class Main {
    public static int sum(List<Integer> values) {
        return values.stream().mapToInt(Integer::intValue).sum();
    }

    public static void main(String[] args) {
        List<Integer> numbers = List.of(10, 20, 30, 40);
        System.out.println("Total sum: " + sum(numbers));
    }
}
`,
        'Program.cs': `using System;
using System.Linq;

namespace SoftwareSolutions;

public class Program
{
    public static void Main(string[] args)
    {
        int[] metrics = { 42, 58, 64, 91 };
        Console.WriteLine($"Average metric: {metrics.Average():F2}");
    }
}
`,
        'handler.php': `<?php
declare(strict_types=1);

function sanitizeName(string $raw): string {
    return htmlspecialchars(trim($raw), ENT_QUOTES, 'UTF-8');
}

echo "Welcome, " . sanitizeName("Software Solutions Technology") . PHP_EOL;
`,
        'worker.go': `package main

import "fmt"

func factorial(n int) int {
	if n <= 1 {
		return 1
	}
	return n * factorial(n-1)
}

func main() {
	fmt.Printf("factorial(6) = %d\\n", factorial(6))
}
`,
        'lib.rs': `pub fn moving_average(values: &[f64]) -> Option<f64> {
    if values.is_empty() {
        return None;
    }
    let sum: f64 = values.iter().sum();
    Some(sum / values.len() as f64)
}

fn main() {
    let data = [14.0, 18.5, 22.0, 25.5];
    println!("Average: {:?}", moving_average(&data));
}
`,
        'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>SST Module</title>
    <link rel="stylesheet" href="styles.css" />
  </head>
  <body>
    <main class="shell">
      <h1>Software Solutions Technology</h1>
      <p>Multi-language workspace template.</p>
    </main>
  </body>
</html>
`,
        'styles.css': `.shell {
  max-width: 720px;
  margin: 4rem auto;
  padding: 2rem;
  border: 1px solid #cbd5e1;
  border-radius: 12px;
  font-family: system-ui, sans-serif;
}
`,
      },
    },
  ];

  const savedMeta: StoredProjectMeta[] = [];
  for (const item of seedProjects) {
    const projectDir = resolveSafePath(PROJECTS_DIR, item.meta.id);
    fs.mkdirSync(projectDir, { recursive: true });
    for (const [relPath, content] of Object.entries(item.files)) {
      const target = resolveSafePath(projectDir, relPath);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content, 'utf8');
    }
    savedMeta.push(item.meta);
  }
  writeJson(path.join(META_DIR, 'projects.json'), savedMeta);

  // Seed initial baseline backups for each project
  for (const meta of savedMeta) {
    createBackup(meta.id, 'Initial workspace baseline', 'manual');
  }
}

export function listProjects(): ProjectSummary[] {
  ensureWorkspaceSeeded();
  const metaIndex = readJson<StoredProjectMeta[]>(path.join(META_DIR, 'projects.json'), []);
  return metaIndex.map((m) => {
    const dir = resolveSafePath(PROJECTS_DIR, m.id);
    const files = collectFiles(dir, dir);
    return {
      id: m.id,
      name: m.name,
      description: m.description,
      primaryLanguage: m.primaryLanguage,
      fileCount: files.length,
      updatedAt: m.updatedAt,
      githubRepo: m.githubRepo,
    };
  });
}

export function getProject(projectId: string): Project | null {
  ensureWorkspaceSeeded();
  const metaIndex = readJson<StoredProjectMeta[]>(path.join(META_DIR, 'projects.json'), []);
  const meta = metaIndex.find((m) => m.id === projectId);
  if (!meta) return null;
  const dir = resolveSafePath(PROJECTS_DIR, meta.id);
  const files = collectFiles(dir, dir);
  return {
    ...meta,
    fileCount: files.length,
    files,
  };
}

export function getProjectDir(projectId: string): string {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) throw new Error('Invalid project identifier.');
  return resolveSafePath(PROJECTS_DIR, safeId);
}

export function createProject(params: {
  name: string;
  description: string;
  primaryLanguage: LanguageId;
  starterFileName: string;
  starterContent: string;
}): Project {
  ensureWorkspaceSeeded();
  const metaIndex = readJson<StoredProjectMeta[]>(path.join(META_DIR, 'projects.json'), []);
  const slug =
    params.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32) || 'project';
  const id = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
  const now = new Date().toISOString();

  const meta: StoredProjectMeta = {
    id,
    name: params.name,
    description: params.description,
    primaryLanguage: params.primaryLanguage,
    updatedAt: now,
    githubRepo: '',
    dependencies: [],
  };

  const dir = resolveSafePath(PROJECTS_DIR, id);
  fs.mkdirSync(dir, { recursive: true });
  const target = resolveSafePath(dir, params.starterFileName);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, params.starterContent, 'utf8');

  metaIndex.push(meta);
  writeJson(path.join(META_DIR, 'projects.json'), metaIndex);
  createBackup(id, 'Project created', 'manual');
  return getProject(id)!;
}

export function saveProjectFile(projectId: string, relPath: string, content: string): ProjectFile {
  const dir = getProjectDir(projectId);
  if (!fs.existsSync(dir)) throw new Error('Project not found.');
  const target = resolveSafePath(dir, relPath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, 'utf8');
  touchProject(projectId);
  const cleanRel = path.relative(dir, target).replace(/\\/g, '/');
  return {
    path: cleanRel,
    name: path.basename(cleanRel),
    language: inferLanguage(cleanRel),
    content,
    isTest: cleanRel.includes('test_') || cleanRel.includes('.test.') || cleanRel.includes('_test.'),
    updatedAt: new Date().toISOString(),
  };
}

export function deleteProjectFile(projectId: string, relPath: string): void {
  const dir = getProjectDir(projectId);
  const target = resolveSafePath(dir, relPath);
  if (!fs.existsSync(target)) throw new Error('File not found.');
  fs.unlinkSync(target);
  touchProject(projectId);
}

export function renameProjectFile(projectId: string, oldRelPath: string, newRelPath: string): ProjectFile {
  const dir = getProjectDir(projectId);
  const src = resolveSafePath(dir, oldRelPath);
  const dst = resolveSafePath(dir, newRelPath);
  if (!fs.existsSync(src)) throw new Error('Source file not found.');
  if (fs.existsSync(dst) && src !== dst) throw new Error('A file with that target name already exists.');
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.renameSync(src, dst);
  touchProject(projectId);
  const cleanRel = path.relative(dir, dst).replace(/\\/g, '/');
  return {
    path: cleanRel,
    name: path.basename(cleanRel),
    language: inferLanguage(cleanRel),
    content: fs.readFileSync(dst, 'utf8'),
    isTest: cleanRel.includes('test_') || cleanRel.includes('.test.') || cleanRel.includes('_test.'),
    updatedAt: new Date().toISOString(),
  };
}

export function updateProjectDependencies(projectId: string, dependencies: DependencyItem[]): DependencyItem[] {
  const metaPath = path.join(META_DIR, 'projects.json');
  const metaIndex = readJson<StoredProjectMeta[]>(metaPath, []);
  const target = metaIndex.find((m) => m.id === projectId);
  if (!target) throw new Error('Project not found.');
  target.dependencies = dependencies;
  target.updatedAt = new Date().toISOString();
  writeJson(metaPath, metaIndex);
  return dependencies;
}

export function updateProjectGithubRepo(projectId: string, repoUrl: string): void {
  const metaPath = path.join(META_DIR, 'projects.json');
  const metaIndex = readJson<StoredProjectMeta[]>(metaPath, []);
  const target = metaIndex.find((m) => m.id === projectId);
  if (!target) throw new Error('Project not found.');
  target.githubRepo = repoUrl;
  target.updatedAt = new Date().toISOString();
  writeJson(metaPath, metaIndex);
}

function touchProject(projectId: string): void {
  const metaPath = path.join(META_DIR, 'projects.json');
  const metaIndex = readJson<StoredProjectMeta[]>(metaPath, []);
  const target = metaIndex.find((m) => m.id === projectId);
  if (target) {
    target.updatedAt = new Date().toISOString();
    writeJson(metaPath, metaIndex);
  }
}

export function createBackup(
  projectId: string,
  label: string,
  reason: BackupRecord['reason'],
  affectedFile?: string
): BackupRecord {
  const project = getProject(projectId);
  if (!project) throw new Error('Project not found.');
  const id = `bk-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
  const snapshot: BackupSnapshot = {
    id,
    projectId,
    label,
    reason,
    fileCount: project.files.length,
    createdAt: new Date().toISOString(),
    affectedFile,
    files: project.files.map((f) => ({ path: f.path, content: f.content })),
  };
  const projectBackupDir = resolveSafePath(BACKUPS_DIR, projectId);
  writeJson(path.join(projectBackupDir, `${id}.json`), snapshot);
  return {
    id: snapshot.id,
    projectId: snapshot.projectId,
    label: snapshot.label,
    reason: snapshot.reason,
    fileCount: snapshot.fileCount,
    createdAt: snapshot.createdAt,
    affectedFile: snapshot.affectedFile,
  };
}

export function listBackups(projectId: string): BackupRecord[] {
  const projectBackupDir = resolveSafePath(BACKUPS_DIR, projectId);
  if (!fs.existsSync(projectBackupDir)) return [];
  const items: BackupRecord[] = [];
  for (const name of fs.readdirSync(projectBackupDir)) {
    if (!name.endsWith('.json')) continue;
    const snap = readJson<BackupSnapshot | null>(path.join(projectBackupDir, name), null);
    if (!snap) continue;
    items.push({
      id: snap.id,
      projectId: snap.projectId,
      label: snap.label,
      reason: snap.reason,
      fileCount: snap.fileCount,
      createdAt: snap.createdAt,
      affectedFile: snap.affectedFile,
    });
  }
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function restoreBackup(projectId: string, backupId: string): Project {
  const projectBackupDir = resolveSafePath(BACKUPS_DIR, projectId);
  const safeBackupFile = resolveSafePath(projectBackupDir, `${path.basename(backupId)}.json`);
  const snap = readJson<BackupSnapshot | null>(safeBackupFile, null);
  if (!snap) throw new Error('Backup snapshot not found.');

  // Save a recovery point before restoring
  createBackup(projectId, `Before restoring ${snap.label}`, 'restore-point');

  const dir = getProjectDir(projectId);
  if (fs.existsSync(dir)) {
    for (const entry of fs.readdirSync(dir)) {
      if (entry === '.git') continue;
      fs.rmSync(path.join(dir, entry), { recursive: true, force: true });
    }
  }
  for (const file of snap.files) {
    const target = resolveSafePath(dir, file.path);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.content, 'utf8');
  }
  touchProject(projectId);
  return getProject(projectId)!;
}

export function appendErrorLogs(projectId: string, entries: Omit<ErrorLogEntry, 'id' | 'projectId' | 'timestamp'>[]): void {
  if (entries.length === 0) return;
  const logPath = resolveSafePath(META_DIR, `logs-${path.basename(projectId)}.json`);
  const current = readJson<ErrorLogEntry[]>(logPath, []);
  const now = new Date().toISOString();
  const next = [
    ...entries.map((e) => ({
      ...e,
      id: `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      projectId,
      timestamp: now,
    })),
    ...current,
  ].slice(0, 200);
  writeJson(logPath, next);
}

export function listErrorLogs(projectId: string): ErrorLogEntry[] {
  const logPath = resolveSafePath(META_DIR, `logs-${path.basename(projectId)}.json`);
  return readJson<ErrorLogEntry[]>(logPath, []);
}

export function clearErrorLogs(projectId: string): void {
  const logPath = resolveSafePath(META_DIR, `logs-${path.basename(projectId)}.json`);
  writeJson(logPath, []);
}

export function appendDebugHistory(entry: Omit<DebugHistoryEntry, 'id' | 'timestamp'>): DebugHistoryEntry {
  const histPath = resolveSafePath(META_DIR, `history-${path.basename(entry.projectId)}.json`);
  const current = readJson<DebugHistoryEntry[]>(histPath, []);
  const record: DebugHistoryEntry = {
    ...entry,
    id: `dbg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    timestamp: new Date().toISOString(),
  };
  writeJson(histPath, [record, ...current].slice(0, 100));
  return record;
}

export function updateDebugHistoryStatus(
  projectId: string,
  historyId: string,
  update: Partial<Pick<DebugHistoryEntry, 'status' | 'backupId' | 'testSummary'>>
): void {
  const histPath = resolveSafePath(META_DIR, `history-${path.basename(projectId)}.json`);
  const current = readJson<DebugHistoryEntry[]>(histPath, []);
  const idx = current.findIndex((h) => h.id === historyId);
  if (idx !== -1) {
    current[idx] = { ...current[idx], ...update };
    writeJson(histPath, current);
  }
}

export function listDebugHistory(projectId: string): DebugHistoryEntry[] {
  const histPath = resolveSafePath(META_DIR, `history-${path.basename(projectId)}.json`);
  return readJson<DebugHistoryEntry[]>(histPath, []);
}
