import "server-only";
import fs from "node:fs";
import path from "node:path";
import content from "@/data/design-content.json";
import type { Design, DesignSummary, Difficulty } from "./types";

/*
 * Two kinds of design questions:
 *  - chapters from ../system-design-notes (notes in generated/design/<id>.md, listed in generated/design/index.json)
 *  - questions added for this app (source "added" in design-content.json, notes in src/data/design-notes/<id>.md)
 */
const NOTES_DIR = path.join(process.cwd(), "generated", "design");
const ADDED_DIR = path.join(process.cwd(), "src", "data", "design-notes");

interface IndexEntry { id: string; number: number; title: string; sections: string[]; images: number; notesFile: string; source: "notes" | "added" }
interface Content {
  source?: "added";
  number?: number;
  title?: string;
  kind: "fundamental" | "case";
  difficulty: Difficulty;
  topics: string[];
  companies?: string[];
  prompt: string;
  clarify: string[];
  functional: string[];
  nonFunctional: string[];
  hints: string[];
  keyDecisions: string[];
  videoQuery: string;
}

const extra = content as Record<string, Content>;
const sectionsOf = (md: string) => [...md.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].replace(/\*\*/g, "").trim());

let cache: { mtime: number; index: IndexEntry[] } | null = null;
function index(): IndexEntry[] {
  const file = path.join(NOTES_DIR, "index.json");
  const mtime = fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0;
  if (cache && cache.mtime === mtime && process.env.NODE_ENV === "production") return cache.index;

  const fromNotes: IndexEntry[] = mtime
    ? (JSON.parse(fs.readFileSync(file, "utf8")) as Omit<IndexEntry, "notesFile" | "source">[]).map((e) => ({
        id: e.id, number: e.number, title: e.title, sections: e.sections, images: e.images,
        notesFile: path.join(NOTES_DIR, `${e.id}.md`), source: "notes" as const,
      }))
    : [];
  const added: IndexEntry[] = Object.entries(extra)
    .filter(([, c]) => c.source === "added")
    .map(([id, c]) => {
      const notesFile = path.join(ADDED_DIR, `${id}.md`);
      const md = fs.existsSync(notesFile) ? fs.readFileSync(notesFile, "utf8") : "";
      return { id, number: c.number ?? 0, title: c.title ?? id, sections: sectionsOf(md), images: 0, notesFile, source: "added" as const };
    });
  const all = [...fromNotes, ...added].sort((a, b) => a.number - b.number);
  cache = { mtime, index: all };
  return all;
}

function summary(e: IndexEntry): DesignSummary {
  const c = extra[e.id];
  return {
    id: e.id,
    number: e.number,
    title: e.title,
    kind: c?.kind ?? "case",
    source: e.source,
    difficulty: c?.difficulty ?? "Medium",
    topics: c?.topics ?? [],
    companies: c?.companies ?? [],
    images: e.images,
  };
}

export function getDesigns(): DesignSummary[] {
  return index().map(summary);
}

export function isDesignId(id: string): boolean {
  return index().some((e) => e.id === id);
}

export function getDesign(id: string): Design | null {
  const e = index().find((x) => x.id === id);
  if (!e) return null;
  const c = extra[e.id];
  return {
    ...summary(e),
    prompt: c?.prompt ?? `Design: ${e.title}.`,
    clarify: c?.clarify ?? [],
    functional: c?.functional ?? [],
    nonFunctional: c?.nonFunctional ?? [],
    hints: c?.hints ?? [],
    keyDecisions: c?.keyDecisions ?? [],
    videoQuery: c?.videoQuery ?? `${e.title} system design`,
    notes: fs.existsSync(e.notesFile) ? fs.readFileSync(e.notesFile, "utf8") : "",
    sections: e.sections,
  };
}
