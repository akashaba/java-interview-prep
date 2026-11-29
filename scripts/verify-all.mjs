// Runs every reference solution against its tests through the same pipeline the app uses.
// Usage: node scripts/verify-all.mjs [idFilter]
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = process.cwd();
const problems = JSON.parse(fs.readFileSync("src/data/problems.generated.json", "utf8"));
const extra = fs.existsSync("src/data/content") ? fs.readdirSync("src/data/content") : [];
const contentTests = {};
const knownBugs = {};
const replaced = new Set();
for (const f of extra) {
  for (const c of JSON.parse(fs.readFileSync(path.join("src/data/content", f), "utf8"))) { if (c.tests) contentTests[c.id] = c.tests; if (c.replaceTests) replaced.add(c.id); if (c.referenceBug) knownBugs[c.id] = c.referenceBug; }
}
const shim = path.join(root, ".cache/shim");
const main = path.resolve(root, "../java-solutions/src/main/java");
const sep = process.platform === "win32" ? ";" : ":";
const contentOnly = process.argv.includes("--content");
const filters = process.argv.slice(2).filter((a) => !a.startsWith("--"));
let pass = 0, fail = 0;
for (const p of problems) {
  if (filters.length && !filters.includes(p.id)) continue;
  if (contentOnly && ((p.test && !replaced.has(p.id)) || !contentTests[p.id])) continue;
  let test = replaced.has(p.id) ? contentTests[p.id] : p.test;
  const testClass = p.testClassName ?? `${p.className}Test`;
  if (!test && contentTests[p.id]) test = contentTests[p.id];
  if (!test) continue;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "verify-"));
  const pkgDir = path.join(dir, "src", ...p.pkg.split("."));
  fs.mkdirSync(pkgDir, { recursive: true });
  fs.writeFileSync(path.join(pkgDir, p.className + ".java"), p.solution);
  fs.writeFileSync(path.join(pkgDir, testClass + ".java"), test);
  const out = path.join(dir, "out");
  const c = spawnSync("javac", ["-encoding", "UTF-8", "-nowarn", "-implicit:class", "-d", out, "-cp", shim, "-sourcepath", main,
    path.join(pkgDir, p.className + ".java"), path.join(pkgDir, testClass + ".java")], { encoding: "utf8" });
  if (c.status !== 0) { fail++; console.log(`COMPILE ${p.id}\n${c.stderr.slice(0, 800)}`); continue; }
  const r = spawnSync("java", ["-Xss16m", "-cp", out + sep + shim, "TestRunner", `${p.pkg}.${testClass}`, "4000"], { encoding: "utf8", timeout: 30000 });
  const res = (r.stdout || "").split(/\r?\n/).filter((l) => l.startsWith("@@RESULT@@")).map((l) => JSON.parse(l.slice(10)));
  const bad = res.filter((x) => x.status !== "passed");
  if ((!res.length || bad.length) && knownBugs[p.id]) { console.log(`KNOWN BUG ${p.id} (${res.length - bad.length}/${res.length}): ${knownBugs[p.id].slice(0, 80)}`); }
  else if (!res.length || bad.length) { fail++; console.log(`FAIL ${p.id} (${res.length - bad.length}/${res.length})`, bad.map((b) => `${b.method}: ${b.message.slice(0, 200)}`).join(" | "), r.stderr?.slice(0, 300)); }
  else pass++;
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`\npassed ${pass}, failed ${fail}`);
