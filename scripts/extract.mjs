// Walks ../java-solutions and produces src/data/problems.generated.json.
// Run with: npm run extract
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cleanSolution, makeStarter } from "./java-src.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, "..");
const repo = path.resolve(appRoot, process.env.JAVA_SOLUTIONS_DIR ?? "../java-solutions");
const mainRoot = path.join(repo, "src/main/java");
const testRoot = path.join(repo, "src/test/java");
const out = path.join(appRoot, "src/data/problems.generated.json");

// Helper/data-structure classes that are not problems by themselves.
const NOT_PROBLEMS = new Set([
  "util/ListNode", "util/TreeNode", "util/Node", "util/DoubleListNode", "util/GraphEdge",
  "util/WeightedGraph", "util/ReadFromFile", "util/WriteToFile", "util/HashMapExample",
  "util/HashSetExample", "util/GenerateIntegers", "util/AdjacencyListGraph",
  "util/AdjacencyMatrixGraph", "leetcode/DoubleListNode", "leetcode/UnionFind",
  "leetcode/LoggerRateLimiter", // needs Guava
  // older duplicates of problems that also live in easy/medium/hard
  "leetcode/InvertBinaryTree", "leetcode/RansomeNote", "leetcode/NextGreaterElement1",
  "leetcode/easy/ReverseWordsInAString3",
]);

function walk(dir) {
  const res = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) res.push(...walk(p));
    else if (e.name.endsWith(".java")) res.push(p);
  }
  return res;
}

const kebab = (s) =>
  s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .replace(/[_\s]+/g, "-").toLowerCase();
const titleCase = (s) =>
  s.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-zA-Z])(\d)/g, "$1 $2").replace(/_/g, " ");

function platformInfo(rel) {
  const parts = rel.split("/");
  const top = parts[0];
  if (top === "leetcode") {
    const d = ["easy", "medium", "hard"].includes(parts[1]) ? parts[1] : null;
    return { platform: "LeetCode", difficulty: d ? d[0].toUpperCase() + d.slice(1) : null };
  }
  if (top === "hackerrank") return { platform: "HackerRank", difficulty: null };
  if (top === "codility") {
    const d = parts[1] === "painless" ? "Easy" : parts[1] === "ambitious" ? "Hard" : null;
    return { platform: "Codility", difficulty: d };
  }
  return { platform: "Fundamentals", difficulty: "Easy" };
}

// Heuristic topic tags. Content files can override these.
function guessTopics(code, rel) {
  const t = new Set();
  const has = (re) => re.test(code);
  if (has(/\bTreeNode\b/)) t.add("Trees");
  if (has(/\bListNode\b|DoubleListNode/)) t.add("Linked Lists");
  if (has(/\bString\b/) && has(/charAt|toCharArray|substring|StringBuilder/)) t.add("Strings");
  if (has(/\w+\s*\[\]\s*\w+|\bint\[\]/)) t.add("Arrays");
  if (has(/\[\]\[\]/)) t.add("Matrix");
  if (has(/HashMap|HashSet|Map<|Set</)) t.add("Hashing");
  if (has(/\bStack\b|Deque|ArrayDeque/)) t.add("Stacks");
  if (has(/\bQueue\b/) && !t.has("Trees")) t.add("Queues");
  if (has(/PriorityQueue/)) t.add("Heaps");
  if (has(/\bdp\s*\[|memo/i)) t.add("Dynamic Programming");
  if (has(/Arrays\.sort|Collections\.sort/)) t.add("Sorting");
  if (has(/\bmid\b|binarySearch/)) t.add("Binary Search");
  if (has(/[^&|]&[^&]|\^|<<|>>/)) t.add("Bit Manipulation");
  if (rel.startsWith("hackerrank/projecteuler")) t.add("Math");
  if (rel.startsWith("util/") && /Sort/.test(rel)) t.add("Sorting");
  if (t.size === 0) t.add("Math");
  return [...t];
}

// ---------- main ----------
const files = walk(mainRoot);
const problems = [];
for (const file of files) {
  const rel = path.relative(mainRoot, file).replace(/\\/g, "/");
  const relNoExt = rel.replace(/\.java$/, "");
  if (NOT_PROBLEMS.has(relNoExt)) continue;
  const className = path.basename(file, ".java");
  let src = fs.readFileSync(file, "utf8");
  // Some older solutions keep their only entry point private (called from main).
  // Open those up so tests in the same package can call them and the starter is not empty.
  const nonPrivateMethods = [...src.matchAll(/^[ \t]+(?![ \t])(?!private\b)((public|protected|static|final|synchronized)\s+)*[\w<>\[\], ?]+\s+(\w+)\s*\([^)]*\)\s*(throws [\w., ]+)?\s*\{/gm)]
    .filter((m) => !["main", "if", "for", "while", "switch", "catch", "return", "new", "else"].includes(m[3]) && m[3] !== className);
  if (nonPrivateMethods.length === 0) {
    src = src.replace(/^([ \t]+)private\s+((static\s+)?[\w<>\[\], ?]+\s+\w+\s*\()/gm, "$1$2");
  }
  const pkgMatch = /^\s*package\s+([\w.]+)\s*;/m.exec(src);
  const pkg = pkgMatch ? pkgMatch[1] : "";
  const testFile = path.join(testRoot, rel.replace(/\.java$/, "Test.java"));
  const test = fs.existsSync(testFile)
    ? fs.readFileSync(testFile, "utf8").replace(/^import org\.checkerframework[^\n]*\n/m, "")
    : null;
  const info = platformInfo(rel);
  problems.push({
    id: kebab(className),
    className,
    pkg,
    sourcePath: rel,
    title: titleCase(className),
    platform: info.platform,
    difficulty: info.difficulty,
    topics: guessTopics(src, rel),
    solution: cleanSolution(src),
    starter: rel.startsWith("hackerrank/projecteuler") || !makeStarter(src, className).includes("TODO")
      ? makeStarter(src, className, true)
      : makeStarter(src, className),
    test,
    testClassName: test ? `${className}Test` : null,
  });
}

// De-duplicate: the old flat leetcode/ folder repeats some problems found in easy/medium/hard.
const norm = (s) => s.toLowerCase().replace(/\b(a|an|the|in|of)\b/g, "").replace(/[^a-z0-9]/g, "");
const byKey = new Map();
for (const p of problems) {
  const k = norm(p.title);
  const prev = byKey.get(k);
  if (!prev) { byKey.set(k, p); continue; }
  const score = (x) => (x.test ? 2 : 0) + (x.difficulty ? 1 : 0);
  if (score(p) > score(prev)) byKey.set(k, p);
}
const unique = [...byKey.values()];
// Ensure unique ids.
const seen = new Map();
for (const p of unique) {
  const n = seen.get(p.id) ?? 0;
  if (n) p.id = `${p.id}-${p.platform.toLowerCase()}`;
  seen.set(p.id, n + 1);
}
unique.sort((a, b) => a.title.localeCompare(b.title));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(unique, null, 1));
console.log(`problems: ${unique.length} (from ${problems.length} files), with tests: ${unique.filter((p) => p.test).length}`);
