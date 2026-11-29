// Validates src/data/content/*.json and reports coverage.
// Usage: node scripts/check-content.mjs [--missing]
import fs from "node:fs";
import path from "node:path";

const problems = JSON.parse(fs.readFileSync("src/data/problems.generated.json", "utf8"));
const byId = new Map(problems.map((p) => [p.id, p]));
const dir = "src/data/content";
const KINDS = new Set(["array", "grid", "map", "stack", "queue", "list", "tree", "vars", "text"]);
const TONES = new Set(["active", "good", "bad", "done", "muted"]);
const TOPICS = new Set([
  "Arrays", "Strings", "Hashing", "Two Pointers", "Sliding Window", "Stacks", "Queues", "Linked Lists", "Trees",
  "Binary Search Trees", "Heaps", "Graphs", "BFS", "DFS", "Backtracking", "Dynamic Programming", "Greedy",
  "Binary Search", "Sorting", "Bit Manipulation", "Math", "Matrix", "Recursion", "Design", "Intervals", "Prefix Sum",
  "Simulation", "Union Find", "Counting",
]);
let errors = 0;
const err = (id, m) => { errors++; console.log(`  [${id}] ${m}`); };
const seen = new Set();

for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
  let items;
  try { items = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); } catch (e) { console.log(`${f}: invalid JSON ${e.message}`); errors++; continue; }
  for (const c of items) {
    const id = c.id;
    if (!byId.has(id)) { err(id, `${f}: unknown id`); continue; }
    if (seen.has(id)) err(id, `${f}: duplicate`);
    seen.add(id);
    for (const k of ["statement", "approach"]) if (!c[k]) err(id, `missing ${k}`);
    if (!c.complexity) err(id, "missing complexity");
    if (c.difficulty && !["Easy", "Medium", "Hard"].includes(c.difficulty)) err(id, "bad difficulty");
    for (const t of c.topics ?? []) if (!TOPICS.has(t)) err(id, `unknown topic "${t}"`);
    if (!byId.get(id).test && !c.tests) err(id, "no tests (repo has none, content has none)");
    if (c.tests && byId.get(id).test && !c.replaceTests) err(id, "content tests given but repo already has tests");
    if (c.tests && !c.tests.includes(`class ${byId.get(id).className}Test`)) err(id, "tests class name mismatch");
    const v = c.viz;
    if (!v) { err(id, "missing viz"); continue; }
    if (!v.input || !v.panels || !Array.isArray(v.frames) || v.frames.length < 2) { err(id, "viz needs input, panels, >=2 frames"); continue; }
    // simulate merges
    let state = structuredClone(v.panels);
    for (const [name, p] of Object.entries(state)) if (!KINDS.has(p.kind)) err(id, `panel ${name} bad kind ${p.kind}`);
    v.frames.forEach((fr, i) => {
      if (!fr.msg) err(id, `frame ${i} no msg`);
      for (const [name, patch] of Object.entries(fr.set ?? {})) {
        if (!state[name] && !patch.kind) err(id, `frame ${i} sets unknown panel ${name}`);
        state[name] = { ...(state[name] ?? {}), ...patch };
      }
      for (const [name, p] of Object.entries(state)) {
        const len = p.kind === "grid" ? null : (p.values?.length ?? p.entries?.length);
        for (const [k, tone] of Object.entries(p.marks ?? {})) {
          if (!TONES.has(tone)) err(id, `frame ${i} ${name} bad tone ${tone}`);
          if (["array", "list", "tree", "stack", "queue"].includes(p.kind) && (isNaN(+k) || +k >= len)) err(id, `frame ${i} ${name} mark ${k} out of range (len ${len})`);
          if (p.kind === "grid") { const [r, cc] = k.split(",").map(Number); if (!(p.values?.[r]?.[cc] !== undefined)) err(id, `frame ${i} ${name} grid mark ${k} out of range`); }
          if (p.kind === "vars" && !(k in (p.values ?? {}))) err(id, `frame ${i} ${name} var mark ${k} missing`);
        }
        for (const [pn, idx] of Object.entries(p.pointers ?? {})) {
          if (idx !== null && (typeof idx !== "number" || idx < 0 || idx > (p.values?.length ?? 0))) err(id, `frame ${i} ${name} pointer ${pn}=${idx} out of range`);
        }
      }
    });
  }
}
const missing = problems.filter((p) => !seen.has(p.id));
console.log(`\ncontent: ${seen.size}/${problems.length}, errors: ${errors}`);
if (process.argv.includes("--missing")) console.log(missing.map((p) => p.id).join("\n"));
process.exitCode = errors ? 1 : 0;
