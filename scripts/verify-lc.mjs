// Runs each LeetCode problem's generated example tests against its reference solution and
// records which examples pass in src/data/lc-verified.json. The extractor then keeps only those,
// so every test shown in the app is known to pass with a correct solution.
// Usage: node scripts/verify-lc.mjs [--only id1,id2] [--jobs 6]
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = process.cwd();
const lcDir = path.join(root, "generated", "lc");
const shim = path.join(root, ".cache", "shim");
const outFile = path.join(root, "src", "data", "lc-verified.json");
const sep = process.platform === "win32" ? ";" : ":";
const args = process.argv.slice(2);
const only = args.includes("--only") ? new Set(args[args.indexOf("--only") + 1].split(",")) : null;
const jobs = args.includes("--jobs") ? +args[args.indexOf("--jobs") + 1] : Math.max(2, os.cpus().length - 2);

const IMPORTS = "import java.util.*;import java.util.function.*;import java.util.stream.*;import java.math.*;import java.text.*;import java.util.concurrent.*;";
function prepare(code, extra = []) {
  const extras = extra.filter((cls) => {
    const name = /class\s+(\w+)/.exec(cls)?.[1];
    const live = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    return name && !new RegExp(`\\bclass\\s+${name}\\b`).test(live);
  });
  return IMPORTS + code + (extras.length ? "\n\n" + extras.join("\n\n") + "\n" : "\n");
}

function run(cmd, argv, cwd, timeoutMs) {
  return new Promise((resolve) => {
    const child = spawn(cmd, argv, { cwd, windowsHide: true });
    let stdout = "", stderr = "", timedOut = false;
    child.stdout.on("data", (d) => { if (stdout.length < 1e6) stdout += d; });
    child.stderr.on("data", (d) => { if (stderr.length < 1e5) stderr += d; });
    const t = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, timeoutMs);
    child.on("close", (code) => { clearTimeout(t); resolve({ code, stdout, stderr, timedOut }); });
    child.on("error", (e) => { clearTimeout(t); resolve({ code: -1, stdout, stderr: String(e), timedOut }); });
  });
}

async function verify(p) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vlc-"));
  try {
    const src = path.join(dir, "src");
    fs.mkdirSync(src);
    const user = path.join(src, `${p.className}.java`);
    fs.writeFileSync(user, prepare(p.solution, p.extraJava));
    const testFile = path.join(src, "SolutionTest.java");
    fs.writeFileSync(testFile, p.test);
    const out = path.join(dir, "out");
    const c = await run("javac", ["-encoding", "UTF-8", "-nowarn", "-d", out, "-cp", shim, user, testFile], dir, 90_000);
    if (c.code !== 0) return { keep: [], status: "compile-error", detail: c.stderr.split("\n").slice(0, 3).join(" ").slice(0, 300) };
    const r = await run("java", ["-Xss32m", "-Xmx512m", "-cp", out + sep + shim, "TestRunner", "SolutionTest", "6000"], dir, 60_000);
    const results = r.stdout.split(/\r?\n/).filter((l) => l.startsWith("@@RESULT@@")).map((l) => JSON.parse(l.slice(10)));
    const keep = results.filter((x) => x.status === "passed").map((x) => +x.method.replace("example", "") - 1).sort((a, b) => a - b);
    const failed = results.filter((x) => x.status !== "passed").map((x) => `${x.method}: ${x.status} ${x.message.slice(0, 120)}`);
    return { keep, status: keep.length === results.length && results.length ? "ok" : keep.length ? "partial" : "none", ...(failed.length ? { detail: failed.join(" | ").slice(0, 400) } : {}) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const files = fs.readdirSync(lcDir).filter((f) => f.endsWith(".json"));
const todo = [];
for (const f of files) {
  const p = JSON.parse(fs.readFileSync(path.join(lcDir, f), "utf8"));
  if (!p.test) continue;
  if (only && !only.has(p.id)) continue;
  todo.push(p);
}

const results = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, "utf8")) : {};
let done = 0;
const started = Date.now();
async function worker() {
  while (todo.length) {
    const p = todo.shift();
    try {
      results[p.id] = await verify(p);
    } catch (e) {
      results[p.id] = { keep: [], status: "error", detail: String(e).slice(0, 200) };
    }
    done++;
    if (done % 100 === 0) {
      fs.writeFileSync(outFile, JSON.stringify(results, null, 0));
      console.log(`${done} checked, ${Math.round((Date.now() - started) / 1000)}s`);
    }
  }
}
await Promise.all(Array.from({ length: jobs }, worker));
fs.writeFileSync(outFile, JSON.stringify(results, null, 0));
const stats = {};
for (const r of Object.values(results)) stats[r.status] = (stats[r.status] ?? 0) + 1;
console.log("done", done, stats);
