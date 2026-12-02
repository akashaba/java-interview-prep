import "server-only";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import { existsSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import type { RunResponse, TestResult, TraceResponse } from "./java-runner-types";
export type { RunResponse, TestResult, TraceResponse };

const APP_ROOT = process.cwd();
const RUNNER_SRC = path.join(APP_ROOT, "java-runner");
const SHIM_OUT = path.join(APP_ROOT, ".cache", "shim");
// The sibling repo when it is there (local), else the copy committed under vendor/ (hosted).
export const SOLUTIONS_MAIN = path.resolve(
  APP_ROOT,
  process.env.JAVA_SOLUTIONS_DIR ?? (existsSync(path.join(APP_ROOT, "../java-solutions")) ? "../java-solutions" : "vendor/java-solutions"),
  "src/main/java",
);
/** Heap for running tests; keep it small on a 512 MB host. */
const RUN_HEAP = process.env.JAVA_RUN_HEAP ?? "512m";
/** Multiplies every time limit; raise it on a slow host (Render Free has about 0.1 CPU). */
const SLOWDOWN = Math.max(1, Number(process.env.JAVA_SLOWDOWN) || 1);
const ms = (n: number) => Math.round(n * SLOWDOWN);
const JAVA_HOME_BIN = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, "bin") : "";
const bin = (name: string) => {
  const exe = process.platform === "win32" ? `${name}.exe` : name;
  if (JAVA_HOME_BIN && existsSync(path.join(JAVA_HOME_BIN, exe))) return path.join(JAVA_HOME_BIN, exe);
  return name;
};

interface ProcResult { code: number | null; stdout: string; stderr: string; timedOut: boolean }

// At most this many javac/java processes at once; others wait their turn (protects a small host).
const MAX_JOBS = Math.max(1, Number(process.env.MAX_JAVA_JOBS) || Math.max(1, os.cpus().length - 1));
let active = 0;
const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_JOBS) await new Promise<void>((r) => waiting.push(r));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

function run(cmd: string, args: string[], cwd: string, timeoutMs: number): Promise<ProcResult> {
  return slot(() => runNow(cmd, args, cwd, timeoutMs)).then((r) => ({
    ...r,
    // JAVA_TOOL_OPTIONS (set on the host) makes every JVM print this line; it is noise for users.
    stderr: r.stderr.replace(/^Picked up JAVA_TOOL_OPTIONS:.*(\r?\n)?/gm, ""),
  }));
}

function runNow(cmd: string, args: string[], cwd: string, timeoutMs: number): Promise<ProcResult> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, windowsHide: true });
    let stdout = "", stderr = "", timedOut = false;
    const cap = 2_000_000;
    child.stdout.on("data", (d) => { if (stdout.length < cap) stdout += d; });
    child.stderr.on("data", (d) => { if (stderr.length < cap) stderr += d; });
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, timeoutMs);
    child.on("error", (e) => { clearTimeout(timer); resolve({ code: -1, stdout, stderr: stderr + String(e), timedOut }); });
    child.on("close", (code) => { clearTimeout(timer); resolve({ code, stdout, stderr, timedOut }); });
  });
}

function listJava(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listJava(p));
    else if (e.name.endsWith(".java")) out.push(p);
  }
  return out;
}

let shimReady: Promise<void> | null = null;
function ensureShim(): Promise<void> {
  if (!shimReady) {
    shimReady = (async () => {
      if (existsSync(path.join(SHIM_OUT, "Tracer.class"))) return;
      await fs.mkdir(SHIM_OUT, { recursive: true });
      const r = await run(bin("javac"), ["-encoding", "UTF-8", "-d", SHIM_OUT, ...listJava(RUNNER_SRC)], APP_ROOT, ms(60_000));
      if (r.code !== 0) { shimReady = null; throw new Error("Could not compile test runner: " + r.stderr); }
    })();
  }
  return shimReady;
}

/** Insert extra @Test methods just before the final closing brace of the test class. */
export function injectTests(testSource: string, extraMethods: string[]): string {
  if (!extraMethods.length) return testSource;
  const idx = testSource.lastIndexOf("}");
  if (idx < 0) return testSource;
  const block = extraMethods.map((m) => "\n  // ---- custom test ----\n" + m.trim().replace(/^/gm, "  ") + "\n").join("");
  return testSource.slice(0, idx) + block + testSource.slice(idx);
}

export interface RunInput {
  pkg: string;
  className: string;
  code: string;
  testClassName: string;
  testCode: string;
  customMethodNames?: Set<string>;
  /** LeetCode-style source: default package, implicit java.util imports, provided helper classes. */
  leetcodeStyle?: boolean;
  extraJava?: string[];
}

/** LeetCode compiles solutions with these imports in scope. Kept on line 1 so line numbers don't shift. */
const LEETCODE_IMPORTS =
  "import java.util.*;import java.util.function.*;import java.util.stream.*;import java.math.*;import java.text.*;import java.util.concurrent.*;";

export function prepareLeetCodeSource(code: string, extraJava: string[] = []): string {
  const extras = extraJava.filter((cls) => {
    const name = /class\s+(\w+)/.exec(cls)?.[1];
    // The provided definitions usually sit in a comment, so look only at live code.
    const live = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    return name && !new RegExp(`\\bclass\\s+${name}\\b`).test(live);
  });
  return LEETCODE_IMPORTS + code + (extras.length ? "\n\n" + extras.join("\n\n") + "\n" : "\n");
}

const sep = process.platform === "win32" ? ";" : ":";

export async function runJavaTests(input: RunInput): Promise<RunResponse> {
  const started = Date.now();
  await ensureShim();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "prep-run-"));
  try {
    const pkgDir = path.join(dir, "src", ...input.pkg.split(".").filter(Boolean));
    await fs.mkdir(pkgDir, { recursive: true });
    const userFile = path.join(pkgDir, `${input.className}.java`);
    const testFile = path.join(pkgDir, `${input.testClassName}.java`);
    await fs.writeFile(userFile, input.leetcodeStyle ? prepareLeetCodeSource(input.code, input.extraJava) : input.code, "utf8");
    await fs.writeFile(testFile, input.testCode, "utf8");
    const outDir = path.join(dir, "out");
    await fs.mkdir(outDir);

    // Files on the command line win over -sourcepath, so the user's class replaces the
    // reference solution while shared helpers (util.TreeNode, util.ListNode...) resolve from the repo.
    const compile = await run(
      bin("javac"),
      [
        "-encoding", "UTF-8", "-nowarn", "-implicit:class", "-d", outDir, "-cp", SHIM_OUT,
        ...(input.leetcodeStyle ? [] : ["-sourcepath", SOLUTIONS_MAIN]),
        userFile, testFile,
      ],
      dir,
      ms(60_000),
    );
    if (compile.code !== 0) {
      const errs = (compile.stderr || compile.stdout).split(dir + path.sep + "src" + path.sep).join("");
      return { ok: false, phase: "compile", compileErrors: errs.trim(), results: [], totalMs: Date.now() - started };
    }

    const fqcn = input.pkg ? `${input.pkg}.${input.testClassName}` : input.testClassName;
    const exec = await run(
      bin("java"),
      ["-Xss16m", `-Xmx${RUN_HEAP}`, "-Dfile.encoding=UTF-8", "-cp", outDir + sep + SHIM_OUT, "TestRunner", fqcn, String(ms(4000))],
      dir,
      ms(30_000),
    );
    const results: TestResult[] = [];
    const other: string[] = [];
    for (const line of exec.stdout.split(/\r?\n/)) {
      if (line.startsWith("@@RESULT@@")) {
        try {
          const r = JSON.parse(line.slice(10)) as TestResult;
          if (input.customMethodNames?.has(r.method)) r.custom = true;
          results.push(r);
        } catch { other.push(line); }
      } else if (line.trim()) other.push(line);
    }
    let stderr = exec.stderr;
    if (exec.timedOut) stderr = `Process killed after ${ms(30_000) / 1000}s.\n` + stderr;
    return {
      ok: results.length > 0 && results.every((r) => r.status === "passed" || r.status === "skipped"),
      phase: "done",
      results,
      stdout: other.join("\n").slice(0, 10_000),
      stderr: stderr.slice(0, 10_000),
      totalMs: Date.now() - started,
    };
  } finally {
    fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

// ------------------------------------------------------------------ execution traces (animations)

export interface TraceInput extends RunInput {
  testMethod: string;
  maxSteps?: number;
}

/** Top-level class names declared in a Java source (live code only). */
export function declaredClasses(code: string): string[] {
  const live = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  const out: string[] = [];
  const re = /(^|\n)\s*(?:public\s+|final\s+|abstract\s+|static\s+)*(?:class|interface|enum|record)\s+(\w+)/g;
  let m;
  while ((m = re.exec(live))) out.push(m[2]);
  return out;
}

/** Compiles with debug info and records one snapshot per executed line of the user's classes. */
export async function traceJava(input: TraceInput): Promise<TraceResponse> {
  await ensureShim();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "prep-trace-"));
  try {
    const pkgDir = path.join(dir, "src", ...input.pkg.split(".").filter(Boolean));
    await fs.mkdir(pkgDir, { recursive: true });
    const userFile = path.join(pkgDir, `${input.className}.java`);
    const testFile = path.join(pkgDir, `${input.testClassName}.java`);
    const source = input.leetcodeStyle ? prepareLeetCodeSource(input.code, input.extraJava) : input.code;
    await fs.writeFile(userFile, source, "utf8");
    await fs.writeFile(testFile, input.testCode, "utf8");
    const outDir = path.join(dir, "out");
    await fs.mkdir(outDir);
    const compile = await run(
      bin("javac"),
      [
        "-g", "-encoding", "UTF-8", "-nowarn", "-implicit:class", "-d", outDir, "-cp", SHIM_OUT,
        ...(input.leetcodeStyle ? [] : ["-sourcepath", SOLUTIONS_MAIN]),
        userFile, testFile,
      ],
      dir,
      ms(60_000),
    );
    if (compile.code !== 0) {
      const errs = (compile.stderr || compile.stdout).split(dir + path.sep + "src" + path.sep).join("");
      return { steps: [], truncated: false, error: "Your code doesn't compile yet:\n" + errs.trim() };
    }
    const prefix = input.pkg ? `${input.pkg}.` : "";
    const patterns = declaredClasses(input.code).map((c) => prefix + c);
    const fqcn = prefix + input.testClassName;
    const exec = await run(
      bin("java"),
      ["-cp", SHIM_OUT, "Tracer", outDir + sep + SHIM_OUT, fqcn, input.testMethod, String(input.maxSteps ?? 400), ...patterns],
      dir,
      ms(60_000),
    );
    const line = exec.stdout.split(/\r?\n/).find((l) => l.startsWith("{"));
    if (!line) return { steps: [], truncated: false, error: exec.timedOut ? "Tracing took too long." : exec.stderr.slice(0, 2000) || "No trace produced." };
    return JSON.parse(line) as TraceResponse;
  } finally {
    fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
