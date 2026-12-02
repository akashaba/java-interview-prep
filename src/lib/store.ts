import "server-only";
import crypto from "node:crypto";
import type { CustomTest } from "./types";

import { kv } from "./kv";

/** What a person saves: progress, code per question, custom tests and attached videos. */

export type ProgressState = "solved" | "attempted";

export async function getProgress(user: string): Promise<Record<string, ProgressState>> {
  return (await kv.all(user, "progress")) as Record<string, ProgressState>;
}

export async function setProgress(user: string, problemId: string, state: ProgressState): Promise<void> {
  // Never downgrade a solved question back to attempted.
  if (state === "attempted" && (await kv.get(user, "progress", problemId)) === "solved") return;
  await kv.set(user, "progress", problemId, state);
}

export async function getCode(user: string, problemId: string): Promise<string | null> {
  const v = await kv.get(user, "code", problemId);
  return typeof v === "string" ? v : null;
}

export async function setCode(user: string, problemId: string, code: string | null): Promise<void> {
  if (code == null) await kv.del(user, "code", problemId);
  else await kv.set(user, "code", problemId, code);
}

export async function getCustomTests(user: string, problemId: string): Promise<CustomTest[]> {
  return ((await kv.get(user, "tests", problemId)) as CustomTest[] | undefined) ?? [];
}

async function saveTests(user: string, problemId: string, list: CustomTest[]) {
  if (list.length) await kv.set(user, "tests", problemId, list);
  else await kv.del(user, "tests", problemId);
}

export async function addCustomTest(user: string, problemId: string, name: string, code: string): Promise<CustomTest> {
  const list = await getCustomTests(user, problemId);
  const t: CustomTest = { id: crypto.randomUUID(), name, code, createdAt: new Date().toISOString() };
  await saveTests(user, problemId, [...list, t]);
  return t;
}

export async function updateCustomTest(user: string, problemId: string, testId: string, name: string, code: string): Promise<CustomTest | null> {
  const list = await getCustomTests(user, problemId);
  const t = list.find((x) => x.id === testId);
  if (!t) return null;
  t.name = name;
  t.code = code;
  await saveTests(user, problemId, list);
  return t;
}

export async function deleteCustomTest(user: string, problemId: string, testId: string): Promise<boolean> {
  const list = await getCustomTests(user, problemId);
  const next = list.filter((t) => t.id !== testId);
  if (next.length === list.length) return false;
  await saveTests(user, problemId, next);
  return true;
}

export async function getVideo(user: string, problemId: string): Promise<string | null> {
  const v = await kv.get(user, "video", problemId);
  return typeof v === "string" ? v : null;
}

/** Ids of the questions this person attached a video to. */
export async function getVideoIds(user: string): Promise<string[]> {
  return Object.keys(await kv.all(user, "video"));
}

export async function setVideo(user: string, problemId: string, videoId: string | null): Promise<void> {
  if (videoId) await kv.set(user, "video", problemId, videoId);
  else await kv.del(user, "video", problemId);
}

// ---------------------------------------------------------------- export / import

export interface Backup {
  app: "java-interview-prep";
  version: 1;
  exportedAt: string;
  progress: Record<string, ProgressState>;
  code: Record<string, string>;
  tests: Record<string, CustomTest[]>;
  videos: Record<string, string>;
}

export async function exportAll(user: string): Promise<Backup> {
  return {
    app: "java-interview-prep",
    version: 1,
    exportedAt: new Date().toISOString(),
    progress: await getProgress(user),
    code: (await kv.all(user, "code")) as Record<string, string>,
    tests: (await kv.all(user, "tests")) as Record<string, CustomTest[]>,
    videos: (await kv.all(user, "video")) as Record<string, string>,
  };
}

/** Merges a backup in: solved wins over attempted, imported code and videos replace, tests are added unless already present. */
export async function importAll(user: string, b: Partial<Backup>): Promise<{ progress: number; code: number; tests: number; videos: number }> {
  const n = { progress: 0, code: 0, tests: 0, videos: 0 };
  for (const [id, st] of Object.entries(b.progress ?? {})) {
    if (st !== "solved" && st !== "attempted") continue;
    await setProgress(user, id, st);
    n.progress++;
  }
  for (const [id, code] of Object.entries(b.code ?? {})) {
    if (typeof code !== "string" || code.length > 200_000) continue;
    await setCode(user, id, code);
    n.code++;
  }
  for (const [id, list] of Object.entries(b.tests ?? {})) {
    if (!Array.isArray(list)) continue;
    const cur = await getCustomTests(user, id);
    const have = new Set(cur.map((t) => t.code));
    const add = list.filter((t) => t && typeof t.code === "string" && typeof t.name === "string" && !have.has(t.code));
    if (!add.length) continue;
    await saveTests(user, id, [...cur, ...add.map((t) => ({ id: crypto.randomUUID(), name: t.name, code: t.code, createdAt: t.createdAt ?? new Date().toISOString() }))]);
    n.tests += add.length;
  }
  for (const [id, v] of Object.entries(b.videos ?? {})) {
    if (typeof v !== "string" || !/^[w-]{11}$/.test(v)) continue;
    await setVideo(user, id, v);
    n.videos++;
  }
  return n;
}

/** Accepts a YouTube URL in any common shape (or a bare id) and returns the 11-char id. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.hostname.endsWith("youtu.be")) return u.pathname.slice(1, 12) || null;
    if (u.hostname.includes("youtube.com") || u.hostname.includes("youtube-nocookie.com")) {
      const v = u.searchParams.get("v");
      if (v && /^[\w-]{11}$/.test(v)) return v;
      const m = /\/(embed|shorts|live|v)\/([\w-]{11})/.exec(u.pathname);
      if (m) return m[2];
    }
  } catch {
    /* not a URL */
  }
  return null;
}
