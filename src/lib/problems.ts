import "server-only";
import fs from "node:fs";
import path from "node:path";
import generated from "@/data/problems.generated.json";
import type { Difficulty, GeneratedProblem, Problem, ProblemContent, ProblemSummary, SectionId } from "./types";

const CONTENT_DIR = path.join(process.cwd(), "src", "data", "content");
const LC_DIR = path.join(process.cwd(), "generated", "lc");
const LC_INDEX = path.join(process.cwd(), "generated", "lc-index.json");

function loadContent(): Map<string, ProblemContent> {
  const map = new Map<string, ProblemContent>();
  if (!fs.existsSync(CONTENT_DIR)) return map;
  for (const f of fs.readdirSync(CONTENT_DIR).sort()) {
    if (!f.endsWith(".json")) continue;
    const items = JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, f), "utf8")) as ProblemContent[];
    for (const c of items) map.set(c.id, c);
  }
  return map;
}

// ------------------------------------------------------------ the original java-solutions problems

let mineCache: { list: Problem[]; byId: Map<string, Problem> } | null = null;

function buildMine() {
  const content = loadContent();
  const list: Problem[] = (generated as GeneratedProblem[]).map((g) => {
    const c = content.get(g.id);
    const title = c?.title ?? g.title;
    const test = c?.replaceTests && c.tests ? c.tests : (g.test ?? c?.tests ?? null);
    return {
      ...g,
      section: "mine" as const,
      number: null,
      title,
      difficulty: (c?.difficulty ?? g.difficulty ?? "Easy") as Difficulty,
      topics: c?.topics?.length ? c.topics : g.topics,
      test,
      testClassName: g.testClassName ?? (test ? `${g.className}Test` : null),
      statement: c?.statement ?? "",
      statementHtml: null,
      examples: c?.examples ?? [],
      constraints: c?.constraints ?? [],
      approach: c?.approach ?? "",
      complexity: c?.complexity ?? null,
      hints: c?.hints ?? [],
      video: c?.video ?? null,
      videoQuery: c?.videoQuery ?? `${title} ${g.platform} java solution`,
      viz: c?.viz ?? null,
      referenceBug: c?.referenceBug ?? null,
      hasContent: Boolean(c),
      alternatives: [],
      url: null,
      leetcodeStyle: false,
      extraJava: [],
    };
  });
  list.sort((a, b) => a.title.localeCompare(b.title));
  return { list, byId: new Map(list.map((p) => [p.id, p])) };
}

function mine() {
  // Re-read in dev so content edits show up without a restart.
  if (!mineCache || process.env.NODE_ENV !== "production") mineCache = buildMine();
  return mineCache;
}

export function getProblems(): Problem[] {
  return mine().list;
}

// ------------------------------------------------------------ LeetCode collection (one file per problem)

interface LcIndexEntry {
  id: string;
  title: string;
  section: SectionId;
  number: number | null;
  platform: string;
  difficulty: Difficulty;
  topics: string[];
  hasTests: boolean;
  needsTranslation: boolean;
}
interface LcIndex {
  problems: LcIndexEntry[];
  blind75: string[];
  duplicates: Record<string, number>;
}

let lcIndexCache: { mtime: number; data: LcIndex } | null = null;

function lcIndex(): LcIndex {
  if (!fs.existsSync(LC_INDEX)) return { problems: [], blind75: [], duplicates: {} };
  const mtime = fs.statSync(LC_INDEX).mtimeMs;
  if (!lcIndexCache || lcIndexCache.mtime !== mtime) {
    lcIndexCache = { mtime, data: JSON.parse(fs.readFileSync(LC_INDEX, "utf8")) };
  }
  return lcIndexCache.data;
}

function loadLc(id: string): Problem | undefined {
  if (!/^[\w.-]+$/.test(id)) return undefined;
  const file = path.join(LC_DIR, `${id}.json`);
  if (!fs.existsSync(file)) return undefined;
  const g = JSON.parse(fs.readFileSync(file, "utf8"));
  return {
    id: g.id,
    className: g.className,
    pkg: "",
    sourcePath: g.sourcePath,
    title: g.title,
    platform: g.platform,
    difficulty: g.difficulty,
    topics: g.topics,
    solution: g.solution,
    starter: g.starter,
    test: g.test,
    testClassName: g.testClassName,
    section: g.section,
    number: g.number,
    statement: g.statement ?? "",
    statementHtml: g.statementHtml,
    examples: [],
    constraints: [],
    approach: g.approach ?? "",
    complexity: null,
    hints: [],
    video: null,
    videoQuery: `${g.number ? `leetcode ${g.number} ` : ""}${g.title} java`,
    viz: null,
    referenceBug: null,
    hasContent: true,
    alternatives: g.alternatives ?? [],
    url: g.url,
    leetcodeStyle: true,
    extraJava: g.extraJava ?? [],
  };
}

// ------------------------------------------------------------ public API

export function getProblem(id: string): Problem | undefined {
  return mine().byId.get(id) ?? loadLc(id);
}

export function getSummaries(): ProblemSummary[] {
  const idx = lcIndex();
  const blind = new Set(idx.blind75);
  const fromMine: ProblemSummary[] = mine().list.map((p) => ({
    id: p.id,
    title: p.title,
    platform: p.platform,
    section: "mine",
    number: idx.duplicates[p.id] ?? null,
    blind75: blind.has(p.id),
    difficulty: p.difficulty,
    topics: p.topics,
    hasTests: Boolean(p.test),
    hasViz: Boolean(p.viz),
  }));
  const fromLc: ProblemSummary[] = idx.problems
    .filter((p) => !p.needsTranslation)
    .map((p) => ({
      id: p.id,
      title: p.title,
      platform: p.platform,
      section: p.section,
      number: p.number,
      blind75: blind.has(p.id),
      difficulty: p.difficulty,
      topics: p.topics,
      hasTests: p.hasTests,
      hasViz: false,
    }));
  return [...fromMine, ...fromLc];
}

/** Blind 75 ids in the usual study order. */
export function getBlind75Order(): string[] {
  return lcIndex().blind75;
}
