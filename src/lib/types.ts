export type Difficulty = "Easy" | "Medium" | "Hard";

/** Extracted automatically from the java-solutions repo (scripts/extract.mjs). */
export interface GeneratedProblem {
  id: string;
  className: string;
  pkg: string;
  sourcePath: string;
  title: string;
  platform: string;
  difficulty: Difficulty | null;
  topics: string[];
  solution: string;
  starter: string;
  test: string | null;
  testClassName: string | null;
}

/* ---------------- Visualizer ----------------
 * A visualization is a set of named panels plus a list of frames.
 * Each frame lists only what changed: `set.<panel>` is shallow-merged onto that panel.
 */
export type Tone = "active" | "good" | "bad" | "done" | "muted";

export interface ArrayPanel {
  kind: "array";
  label?: string;
  values: (number | string | null)[];
  /** pointer name -> index, drawn as arrows under the cells */
  pointers?: Record<string, number | null>;
  /** cell index -> tone */
  marks?: Record<string, Tone>;
  /** inclusive window [l, r] drawn as a bracket */
  window?: [number, number] | null;
  showIndex?: boolean;
}
export interface GridPanel {
  kind: "grid";
  label?: string;
  values: (number | string | null)[][];
  /** "r,c" -> tone */
  marks?: Record<string, Tone>;
  rowLabels?: string[];
  colLabels?: string[];
}
export interface MapPanel {
  kind: "map";
  label?: string;
  entries: [string | number, string | number | boolean | null][];
  /** keys to highlight */
  marks?: Record<string, Tone>;
}
export interface StackPanel {
  kind: "stack" | "queue";
  label?: string;
  values: (number | string)[];
  marks?: Record<string, Tone>;
}
export interface ListPanel {
  kind: "list";
  label?: string;
  values: (number | string)[];
  pointers?: Record<string, number | null>;
  marks?: Record<string, Tone>;
  /** index the last node points back to (cycle) */
  cycleTo?: number | null;
  /** stable identities (object ids) so nodes animate when the list is rewired */
  ids?: (number | string)[];
}
export interface TreePanel {
  kind: "tree";
  label?: string;
  /** level-order with nulls, LeetCode style */
  values: (number | string | null)[];
  /** stable identities per position (object ids) */
  ids?: (number | string)[];
  /** text labels shown under specific nodes, by position */
  labels?: Record<string, string>;
  marks?: Record<string, Tone>;
}
export interface SetPanel {
  kind: "set";
  label?: string;
  values: (number | string)[];
  marks?: Record<string, Tone>;
}
export interface VarsPanel {
  kind: "vars";
  label?: string;
  values: Record<string, string | number | boolean | null>;
  marks?: Record<string, Tone>;
}
export interface TextPanel {
  kind: "text";
  label?: string;
  value: string;
}
export type Panel = ArrayPanel | GridPanel | MapPanel | StackPanel | ListPanel | TreePanel | VarsPanel | TextPanel | SetPanel;

export interface VizFrame {
  msg: string;
  /** 1-based code line to highlight */
  line?: number;
  set?: Record<string, Partial<Panel>>;
}
export interface Viz {
  input: string;
  panels: Record<string, Panel>;
  frames: VizFrame[];
}

/** Hand-written learning content: src/data/content/*.json (arrays of these). */
export interface ProblemContent {
  id: string;
  title?: string;
  difficulty?: Difficulty;
  topics?: string[];
  statement: string;
  examples?: { input: string; output: string; explanation?: string }[];
  constraints?: string[];
  approach: string;
  complexity?: { time: string; space: string };
  hints?: string[];
  video?: string;
  videoQuery?: string;
  viz?: Viz;
  /** Full JUnit test class, for solutions that shipped without tests. */
  tests?: string;
  /** Describes a bug in the repository reference solution (its tests are expected to fail). */
  referenceBug?: string;
  /** When true, `tests` replaces the repository test file (used when a repo test asserts a wrong answer). */
  replaceTests?: boolean;
}

export type SectionId = "mine" | "leetcode" | "lcof" | "lcof2" | "lcci" | "lcp" | "lcs" | "basic";

export interface Problem extends Omit<GeneratedProblem, "difficulty"> {
  difficulty: Difficulty;
  section: SectionId;
  /** LeetCode number when known */
  number: number | null;
  /** Statement as HTML (from LeetCode READMEs). When set it replaces the markdown statement. */
  statementHtml: string | null;
  /** Other reference solutions (Solution2.java...) */
  alternatives: { file: string; code: string }[];
  url: string | null;
  /** LeetCode-style source: default package, implicit imports, provided helper classes */
  leetcodeStyle: boolean;
  extraJava: string[];
  statement: string;
  examples: { input: string; output: string; explanation?: string }[];
  constraints: string[];
  approach: string;
  complexity: { time: string; space: string } | null;
  hints: string[];
  video: string | null;
  videoQuery: string;
  viz: Viz | null;
  referenceBug: string | null;
  hasContent: boolean;
}

export interface ProblemSummary {
  id: string;
  title: string;
  platform: string;
  section: SectionId;
  number: number | null;
  blind75: boolean;
  difficulty: Difficulty;
  topics: string[];
  hasTests: boolean;
  hasViz: boolean;
}

export interface CustomTest {
  id: string;
  name: string;
  code: string;
  createdAt: string;
}

// ------------------------------------------------------------------ system design

export interface DesignSummary {
  id: string;
  /** Chapter number in the notes */
  number: number;
  title: string;
  /** "fundamental" chapters teach a technique; "case" chapters are full design questions */
  kind: "fundamental" | "case";
  /** "notes": a chapter from ../system-design-notes; "added": a popular question written for this app */
  source: "notes" | "added";
  difficulty: Difficulty;
  topics: string[];
  /** Companies candidates report being asked this at */
  companies: string[];
  images: number;
}

export interface Design extends DesignSummary {
  prompt: string;
  clarify: string[];
  functional: string[];
  nonFunctional: string[];
  hints: string[];
  keyDecisions: string[];
  videoQuery: string;
  /** The chapter notes as markdown, images pointing at /design-img */
  notes: string;
  /** Second-level headings of the notes, for the outline */
  sections: string[];
}

/** What a person saves for one design question. */
export interface DesignWork {
  answer: Record<string, string>;
  diagram: { nodes: DiagramNode[]; edges: DiagramEdge[] };
  updatedAt?: string;
}

export interface DiagramNode {
  id: string;
  kind: string;
  label: string;
  x: number;
  y: number;
  /** Free text shown under the label, e.g. "Redis, 3 replicas" */
  note?: string;
  /** Sticky notes and groups can be resized */
  w?: number;
  h?: number;
}

export interface DiagramEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  label?: string;
  /** Dashed edges for async flows (queues, events) */
  dashed?: boolean;
}
