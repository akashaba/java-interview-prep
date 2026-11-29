// Reads ../leetcode (doocs/leetcode layout) and writes:
//   generated/lc/<id>.json   one file per problem (statement, approach, code, tests)
//   generated/lc-index.json  summaries for the list page + Blind 75 / duplicate mapping
// Run with: npm run extract
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeStarter } from "./java-src.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, "..");
const repo = path.resolve(appRoot, process.env.LEETCODE_DIR ?? "../leetcode");
const outDir = path.join(appRoot, "generated", "lc");
const indexFile = path.join(appRoot, "generated", "lc-index.json");
const verifiedFile = path.join(appRoot, "src", "data", "lc-verified.json");
const translationsDir = path.join(appRoot, "src", "data", "translations");

if (!fs.existsSync(repo)) {
  console.log(`leetcode folder not found at ${repo}, skipping`);
  process.exit(0);
}

// ----------------------------------------------------------------- sections

export const SECTIONS = {
  leetcode: "LeetCode",
  lcof: "Coding Interviews (2nd Edition)",
  lcof2: "Coding Interviews (Special Edition)",
  lcci: "Cracking the Coding Interview",
  lcp: "LeetCode Contest (LCP)",
  lcs: "LeetCode Contest (LCS)",
  basic: "Basic Algorithms",
};

// LeetCode tags -> the topic names the app already uses.
const TOPIC_MAP = {
  Array: "Arrays", String: "Strings", "Hash Table": "Hashing", "Two Pointers": "Two Pointers",
  "Sliding Window": "Sliding Window", Stack: "Stacks", Queue: "Queues", "Linked List": "Linked Lists",
  Tree: "Trees", "Binary Tree": "Trees", "Binary Search Tree": "Binary Search Trees",
  "Heap (Priority Queue)": "Heaps", Graph: "Graphs", "Breadth-First Search": "BFS", "Depth-First Search": "DFS",
  Backtracking: "Backtracking", "Dynamic Programming": "Dynamic Programming", Greedy: "Greedy",
  "Binary Search": "Binary Search", Sorting: "Sorting", "Bit Manipulation": "Bit Manipulation", Math: "Math",
  Matrix: "Matrix", Recursion: "Recursion", Design: "Design", "Prefix Sum": "Prefix Sum", Simulation: "Simulation",
  "Union Find": "Union Find", Counting: "Counting", Trie: "Trie", "Monotonic Stack": "Monotonic Stack",
  "Divide and Conquer": "Divide and Conquer", Memoization: "Dynamic Programming", "Segment Tree": "Segment Tree",
  "Binary Indexed Tree": "Binary Indexed Tree", "Topological Sort": "Graphs", "Shortest Path": "Graphs",
  "Number Theory": "Math", Combinatorics: "Math", Geometry: "Math", Interactive: "Interactive",
  "Ordered Set": "Ordered Set", Enumeration: "Enumeration", "String Matching": "Strings",
  "Hash Function": "Hashing", "Rolling Hash": "Hashing", "Monotonic Queue": "Queues", "Doubly-Linked List": "Linked Lists",
  "Bucket Sort": "Sorting", "Counting Sort": "Sorting", "Radix Sort": "Sorting", "Merge Sort": "Sorting", Quickselect: "Sorting",
  Bitmask: "Bit Manipulation", "Game Theory": "Math", "Brainteaser": "Math", Probability: "Math", Randomized: "Math",
  "Data Stream": "Design", Iterator: "Design", Concurrency: "Concurrency", "Line Sweep": "Intervals",
};

// Blind 75 by LeetCode number.
export const BLIND75 = [
  1, 121, 217, 238, 53, 152, 153, 33, 15, 11, 371, 191, 338, 268, 190, 70, 322, 300, 1143, 139, 377, 198, 213, 91,
  62, 55, 133, 207, 417, 200, 128, 269, 261, 323, 57, 56, 435, 252, 253, 206, 141, 21, 23, 19, 143, 73, 54, 48, 79,
  3, 424, 76, 242, 49, 20, 125, 5, 647, 271, 104, 100, 226, 124, 102, 297, 572, 105, 98, 230, 235, 208, 211, 212,
  347, 295,
];

// ----------------------------------------------------------------- small helpers

const slug = (s) =>
  s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-");
const norm = (s) => s.toLowerCase().replace(/\b(a|an|the|in|of)\b/g, "").replace(/[^a-z0-9]/g, "");
const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null);
const between = (s, a, b) => {
  const i = s.indexOf(a);
  if (i < 0) return "";
  const j = s.indexOf(b, i + a.length);
  return s.slice(i + a.length, j < 0 ? undefined : j);
};

function frontmatter(md) {
  const m = /^---\n([\s\S]*?)\n---/.exec(md.replace(/\r/g, ""));
  const out = { difficulty: null, tags: [] };
  if (!m) return out;
  const d = /difficulty:\s*(.+)/.exec(m[1]);
  if (d) out.difficulty = d[1].trim();
  const t = /tags:\n((?:\s+- .+\n?)+)/.exec(m[1]);
  if (t) out.tags = t[1].split("\n").map((l) => l.replace(/^\s*-\s*/, "").trim()).filter(Boolean);
  return out;
}

const DIFF = { Easy: "Easy", Medium: "Medium", Hard: "Hard", 简单: "Easy", 中等: "Medium", 困难: "Hard" };

const ENTITIES = { nbsp: " ", lt: "<", gt: ">", amp: "&", quot: '"', "#39": "'", apos: "'", le: "<=", ge: ">=", ne: "!=", times: "x", minus: "-" };
function decode(s) {
  return s.replace(/&(#\d+|#x[\da-f]+|\w+);/gi, (m, e) => {
    if (ENTITIES[e] !== undefined) return ENTITIES[e];
    if (e[0] === "#") return String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return m;
  });
}

/** Cleans README description HTML for display. */
function cleanHtml(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+="[^"]*"/gi, "")
    .replace(/href="\/[^"]*"/g, "")
    .trim();
}

/** Examples: pairs of Input/Output text taken from the description HTML. */
function extractExamples(html) {
  const marked = html
    .replace(/<(strong|b)>\s*(Input|输入)\s*[:：]?\s*<\/\1>\s*[:：]?/gi, "\u0001IN ")
    .replace(/<(strong|b)>\s*(Output|输出)\s*[:：]?\s*<\/\1>\s*[:：]?/gi, "\u0001OUT ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|pre|div|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  const text = decode(marked);
  const out = [];
  const re = /\u0001IN\s*([\s\S]*?)\u0001OUT\s*([^\n\u0001]*)/g;
  let m;
  while ((m = re.exec(text))) {
    const input = m[1].trim();
    const output = m[2].trim();
    if (input && output) out.push({ input, output });
  }
  return out;
}

/** Splits "a = [1,2], b = \"x, y\", c = 3" into ["[1,2]", "\"x, y\"", "3"]. */
function splitArgs(input) {
  const s = input.replace(/\s*\n\s*/g, " ").trim();
  const parts = [];
  let depth = 0, quote = null, start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === "[" || c === "{" || c === "(") depth++;
    else if (c === "]" || c === "}" || c === ")") depth--;
    else if (c === "," && depth === 0 && /^\s*[A-Za-z_]\w*\s*=/.test(s.slice(i + 1))) {
      parts.push(s.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(s.slice(start));
  return parts.map((p) => {
    const eq = /^\s*[A-Za-z_]\w*\s*=\s*([\s\S]*)$/.exec(p);
    return (eq ? eq[1] : p).trim();
  });
}

/** Design-problem examples look like two arrays on separate lines. */
function splitDesign(input) {
  const s = input.trim();
  if (!s.startsWith("[")) return null;
  const arrays = [];
  let depth = 0, quote = null, start = -1;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"') quote = c;
    else if (c === "[") { if (depth === 0) start = i; depth++; }
    else if (c === "]") { depth--; if (depth === 0) arrays.push(s.slice(start, i + 1)); }
  }
  if (arrays.length === 2 && /^\[\s*"/.test(arrays[0])) return arrays;
  return null;
}

const jstr = (s) => '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n") + '"';

// ----------------------------------------------------------------- Java source analysis

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/\/\/[^\n]*/g, (m) => " ".repeat(m.length));
}

function topClasses(src) {
  const code = stripComments(src);
  const out = [];
  const re = /(^|\n)\s*(?:public\s+|final\s+|abstract\s+)*(class|interface)\s+(\w+)/g;
  let m;
  while ((m = re.exec(code))) out.push(m[3]);
  return out;
}

function splitParams(p) {
  const out = [];
  let depth = 0, cur = "";
  for (const c of p) {
    if (c === "<") depth++;
    if (c === ">") depth--;
    if (c === "," && depth === 0) { out.push(cur); cur = ""; } else cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

/** Public methods declared directly in class `cls`: [{name, params}] */
function publicMethods(src, cls) {
  const code = stripComments(src);
  const start = new RegExp(`\\bclass\\s+${cls}\\b[^{]*\\{`).exec(code);
  if (!start) return [];
  const body = code.slice(start.index + start[0].length);
  const out = [];
  const re = /public\s+(?:static\s+|final\s+|synchronized\s+)*([\w<>\[\],.?\s]+?)\s+(\w+)\s*\(([^)]*)\)/g;
  let m;
  while ((m = re.exec(body))) {
    if (m[2] === cls) continue;
    out.push({ name: m[2], returns: m[1].trim(), params: splitParams(m[3]) });
  }
  return out;
}

/** "Definition for ..." comment blocks describe helper classes LeetCode provides (Node, etc.). */
function providedDefinitions(src) {
  const blocks = [];
  const re = /\/\*\*?([\s\S]*?)\*\//g;
  let m;
  while ((m = re.exec(src))) {
    if (!/Definition for/i.test(m[1])) continue;
    const text = m[1].split("\n").map((l) => l.replace(/^\s*\*\s?/, "")).join("\n");
    const cls = /(?:public\s+)?class\s+(\w+)/.exec(text);
    if (!cls || cls[1] === "ListNode" || cls[1] === "TreeNode") continue;
    const at = text.indexOf(cls[0]);
    let depth = 0, end = -1;
    for (let i = text.indexOf("{", at); i < text.length; i++) {
      if (text[i] === "{") depth++;
      if (text[i] === "}" && --depth === 0) { end = i; break; }
    }
    if (end > 0) blocks.push(text.slice(at, end + 1).replace(/^public\s+/, ""));
  }
  return blocks;
}

// ----------------------------------------------------------------- tests from examples

function buildTests(src, examples, anyOrder, keep) {
  const classes = topClasses(src);
  const methods = [];
  const lines = [];
  examples.forEach((ex, idx) => {
    if (keep && !keep.includes(idx)) return;
    const design = splitDesign(ex.input);
    let call = null;
    if (design) {
      call = `LC.design(${jstr(design[0])}, ${jstr(design[1])}, ${jstr(ex.output)});`;
    } else if (classes.includes("Solution")) {
      const args = splitArgs(ex.input);
      const candidates = publicMethods(src, "Solution").filter((m) => m.params.length === args.length);
      if (!candidates.length) return;
      const m = candidates[0];
      call = `LC.check(Solution.class, ${jstr(m.name)}, new String[]{${args.map(jstr).join(", ")}}, ${jstr(ex.output)}, ${anyOrder});`;
    }
    if (!call) return;
    const name = `example${idx + 1}`;
    methods.push(idx);
    lines.push(`  @Test\n  void ${name}() throws Throwable {\n    ${call}\n  }\n`);
  });
  if (!lines.length) return { source: null, indices: [] };
  const source = `import org.junit.jupiter.api.Test;\nimport static org.junit.jupiter.api.Assertions.*;\nimport java.util.*;\n\n/** Generated from the examples in the problem description. */\nclass SolutionTest {\n\n${lines.join("\n")}}\n`;
  return { source, indices: methods };
}

// ----------------------------------------------------------------- reading problems

function readSolutions(dir) {
  const files = fs.readdirSync(dir).filter((f) => /^(Solution\d*|Main)\.java$/.test(f)).sort();
  return files.map((f) => ({ file: f, code: fs.readFileSync(path.join(dir, f), "utf8").replace(/\r/g, "") }));
}

function approachFromReadme(md) {
  const sol = between(md, "<!-- solution:start -->", "<!-- solution:end -->") || between(md, "## Solutions", "<!-- problem:end -->");
  let text = md.slice(md.indexOf("<!-- solution:start -->"));
  if (!sol) return "";
  text = md
    .slice(md.indexOf("<!-- solution:start -->"), md.lastIndexOf("<!-- solution:end -->"))
    .replace(/<!-- tabs:start -->[\s\S]*?<!-- tabs:end -->/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text.replace(/^###\s+/gm, "## ");
}

function parseReadme(md) {
  const fm = frontmatter(md);
  const titleLine = /^#\s+\[([^\]]+)\]\(([^)]+)\)/m.exec(md);
  const description = between(md, "<!-- description:start -->", "<!-- description:end -->");
  return {
    difficulty: DIFF[fm.difficulty] ?? null,
    tags: fm.tags,
    title: titleLine ? titleLine[1].trim() : null,
    url: titleLine ? titleLine[2] : null,
    descriptionHtml: cleanHtml(description),
    approach: approachFromReadme(md),
  };
}

function loadJson(p, fallback) {
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return fallback;
  }
}

const verified = loadJson(verifiedFile, {});
const translations = {};
if (fs.existsSync(translationsDir)) {
  for (const f of fs.readdirSync(translationsDir).filter((x) => x.endsWith(".json"))) {
    Object.assign(translations, loadJson(path.join(translationsDir, f), {}));
  }
}

// Titles already in the app (java-solutions + their hand-written content) so we can skip duplicates.
const existing = new Map();
{
  const gen = loadJson(path.join(appRoot, "src", "data", "problems.generated.json"), []);
  const contentDir = path.join(appRoot, "src", "data", "content");
  const titles = new Map(gen.map((g) => [g.id, g.title]));
  if (fs.existsSync(contentDir)) {
    for (const f of fs.readdirSync(contentDir).filter((x) => x.endsWith(".json"))) {
      for (const c of loadJson(path.join(contentDir, f), [])) if (c.title) titles.set(c.id, c.title);
    }
  }
  for (const [id, t] of titles) existing.set(norm(t), id);
}

const problems = [];
const mainByNumber = new Map(); // LeetCode number -> parsed main-site README + dir

function emit(p) {
  problems.push(p);
}

function makeProblem({ id, section, number, label, dir, readme, solutions, sourcePath, translation }) {
  const main = solutions[0];
  const classes = topClasses(main.code);
  const examples = translation?.examples ?? extractExamples(readme.descriptionHtml);
  const design = examples.length && splitDesign(examples[0].input);
  const className = classes.includes("Solution") ? "Solution" : design ? JSON.parse(design[0])[0] : classes[0];
  const anyOrder = /any order/i.test(readme.descriptionHtml) || Boolean(translation?.anyOrder);
  const keep = verified[id]?.keep;
  const { source: test, indices } = buildTests(main.code, examples, anyOrder, keep);
  const extraJava = providedDefinitions(main.code);
  const title = translation?.title ?? readme.title ?? label;
  const topics = [...new Set((readme.tags ?? []).map((t) => TOPIC_MAP[t] ?? t))];
  return {
    id,
    section,
    number,
    className: className ?? "Solution",
    pkg: "",
    sourcePath,
    title,
    platform: SECTIONS[section],
    difficulty: translation?.difficulty ?? readme.difficulty ?? "Medium",
    topics: topics.length ? topics : translation?.topics ?? ["Algorithms"],
    url: readme.url,
    statementHtml: translation?.statement ? null : readme.descriptionHtml,
    statement: translation?.statement ?? "",
    approach: translation?.approach ?? readme.approach,
    solution: main.code,
    alternatives: solutions.slice(1).map((s) => ({ file: s.file, code: s.code })),
    starter: makeStarter(main.code, className ?? "Solution"),
    test,
    testClassName: test ? "SolutionTest" : null,
    exampleCount: examples.length,
    testedExamples: indices,
    extraJava,
    needsTranslation: Boolean(readme.chineseOnly && !translation),
  };
}

// --- main LeetCode problems
const solDir = path.join(repo, "solution");
const duplicates = {}; // existing app id -> LeetCode number
for (const range of fs.readdirSync(solDir).filter((d) => /^\d{4}-\d{4}$/.test(d)).sort()) {
  for (const name of fs.readdirSync(path.join(solDir, range)).sort()) {
    const dir = path.join(solDir, range, name);
    const md = read(path.join(dir, "README_EN.md"));
    if (!md) continue;
    const readme = parseReadme(md);
    const number = parseInt(name, 10);
    mainByNumber.set(number, { readme, dir });
    const solutions = fs.existsSync(path.join(dir, "Solution.java")) ? readSolutions(dir) : [];
    if (!solutions.length) continue;
    const title = readme.title?.replace(/^\d+\.\s*/, "") ?? name;
    const dup = existing.get(norm(title));
    if (dup) {
      duplicates[dup] = number;
      continue;
    }
    emit(
      makeProblem({
        id: `lc-${String(number).padStart(4, "0")}-${slug(title)}`,
        section: "leetcode",
        number,
        label: name,
        dir,
        readme: { ...readme, title },
        solutions,
        sourcePath: `leetcode/solution/${range}/${name}`,
      }),
    );
  }
}

// --- Chinese-first collections (lcof, lcof2, lcp, lcs) and lcci (English)
const SAME_AS_MAIN = /本题与主站\s*(\d+)(?:\s|&nbsp;)*题/;
for (const section of ["lcof", "lcof2", "lcci", "lcp", "lcs"]) {
  const base = path.join(repo, section);
  if (!fs.existsSync(base)) continue;
  for (const name of fs.readdirSync(base).sort()) {
    const dir = path.join(base, name);
    if (!fs.statSync(dir).isDirectory()) continue;
    const solutions = readSolutions(dir);
    if (!solutions.length) continue;
    const id = `${section}-${slug(name.replace(/^[^\d]*/, "")) || slug(name)}`.replace(/-+$/, "");
    const en = read(path.join(dir, "README_EN.md"));
    const zh = read(path.join(dir, "README.md")) ?? "";
    let readme;
    let label = name;
    const translation = translations[`${section}/${name}`];
    if (en) {
      readme = parseReadme(en);
    } else {
      const sameAs = SAME_AS_MAIN.exec(zh);
      const main = sameAs && mainByNumber.get(parseInt(sameAs[1], 10));
      const zhParsed = parseReadme(zh);
      if (main) {
        readme = { ...main.readme, chineseOnly: false };
        readme.title = main.readme.title?.replace(/^\d+\.\s*/, "");
      } else {
        readme = { ...zhParsed, chineseOnly: true };
      }
      readme.difficulty = readme.difficulty ?? zhParsed.difficulty;
      readme.url = zhParsed.url;
      // The examples' values are language independent, so the Chinese README is fine for tests.
      if (!main) readme.descriptionHtml = zhParsed.descriptionHtml;
    }
    // Readable label like "Offer 07" / "Offer II 001" / "LCP 01" / "01.01"
    const num = /(\d+(?:\.\d+)?(?:\s*-\s*[IVX]+)?)/.exec(name.replace(/^剑指\s*Offer\s*II/, ""));
    const prefix = { lcof: "Offer ", lcof2: "Offer II ", lcci: "", lcp: "LCP ", lcs: "LCS " }[section];
    label = `${prefix}${num ? num[1].replace(/\s+/g, "") : ""}`.trim();
    const baseTitle = translation?.title ?? (readme.title ? readme.title.replace(/^[\d.\s]+/, "") : name);
    const p = makeProblem({
      id,
      section,
      number: null,
      label,
      dir,
      readme,
      solutions,
      sourcePath: `leetcode/${section}/${name}`,
      translation: translation ? { ...translation } : undefined,
    });
    p.title = section === "lcci" ? (readme.title ?? name) : `${label}. ${baseTitle}`;
    emit(p);
  }
}

// --- basic algorithms
{
  const base = path.join(repo, "basic");
  for (const group of ["sorting", "searching"]) {
    const gdir = path.join(base, group);
    if (!fs.existsSync(gdir)) continue;
    for (const name of fs.readdirSync(gdir).sort()) {
      const dir = path.join(gdir, name);
      const solutions = readSolutions(dir);
      if (!solutions.length) continue;
      const translation = translations[`basic/${name}`];
      const zh = parseReadme(read(path.join(dir, "README_EN.md")) ?? read(path.join(dir, "README.md")) ?? "");
      const readme = { ...zh, chineseOnly: !read(path.join(dir, "README_EN.md")), difficulty: "Easy", tags: [group === "sorting" ? "Sorting" : "Binary Search"] };
      const p = makeProblem({
        id: `basic-${slug(name.replace(/([a-z])([A-Z])/g, "$1 $2"))}`,
        section: "basic",
        number: null,
        label: name.replace(/([a-z])([A-Z])/g, "$1 $2"),
        dir,
        readme,
        solutions,
        sourcePath: `leetcode/basic/${group}/${name}`,
        translation,
      });
      p.title = translation?.title ?? name.replace(/([a-z])([A-Z])/g, "$1 $2");
      emit(p);
    }
  }
}

// ----------------------------------------------------------------- write

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
const seen = new Set();
const index = [];
for (const p of problems) {
  if (seen.has(p.id)) p.id = `${p.id}-${seen.size}`;
  seen.add(p.id);
  fs.writeFileSync(path.join(outDir, `${p.id}.json`), JSON.stringify(p));
  index.push({
    id: p.id,
    title: p.title,
    section: p.section,
    number: p.number,
    platform: p.platform,
    difficulty: p.difficulty,
    topics: p.topics,
    hasTests: Boolean(p.test),
    needsTranslation: p.needsTranslation,
  });
}
const byNumber = Object.fromEntries(index.filter((p) => p.number).map((p) => [p.number, p.id]));
for (const [appId, n] of Object.entries(duplicates)) byNumber[n] = appId;
const blind75 = BLIND75.map((n) => byNumber[n]).filter(Boolean);
fs.writeFileSync(indexFile, JSON.stringify({ sections: SECTIONS, problems: index, blind75, duplicates }));

const count = (s) => index.filter((p) => p.section === s).length;
console.log(
  `leetcode: ${index.length} problems (${Object.keys(SECTIONS).map((s) => `${s} ${count(s)}`).join(", ")}), ` +
    `with generated tests ${index.filter((p) => p.hasTests).length}, needing translation ${index.filter((p) => p.needsTranslation).length}, ` +
    `skipped as duplicates ${Object.keys(duplicates).length}, Blind 75 matched ${blind75.length}/75`,
);
