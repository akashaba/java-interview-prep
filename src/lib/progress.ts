"use client";
import { useCallback, useSyncExternalStore } from "react";

export type ProgressState = "solved" | "attempted";

/*
 * Progress lives on the server (per signed-in user), so it follows you between devices.
 * One shared snapshot per page; it reloads when the tab becomes visible again so work
 * done on another device shows up.
 */

const EMPTY: Record<string, ProgressState> = {};
let snapshot: Record<string, ProgressState> = EMPTY;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Older versions kept progress and code in localStorage under these keys.
const LEGACY_PROGRESS = "prep:progress";
const LEGACY_CODE_PREFIX = "prep:code:";
const MIGRATED = "prep:migrated-to-server";

/** One-time upload of anything this browser saved before progress moved to the server. */
async function migrateLocal() {
  if (localStorage.getItem(MIGRATED)) return;
  let progress: Record<string, string> = {};
  try {
    progress = JSON.parse(localStorage.getItem(LEGACY_PROGRESS) ?? "{}");
  } catch {
    /* ignore */
  }
  const code: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(LEGACY_CODE_PREFIX)) code[k.slice(LEGACY_CODE_PREFIX.length)] = localStorage.getItem(k) ?? "";
  }
  if (Object.keys(progress).length || Object.keys(code).length) {
    const r = await fetch("/api/me/import", { method: "POST", body: JSON.stringify({ progress, code }) });
    if (!r.ok) return;
  }
  localStorage.setItem(MIGRATED, new Date().toISOString());
}

async function load() {
  await migrateLocal().catch(() => {});
  const r = await fetch("/api/me/progress", { cache: "no-store" });
  if (r.ok) {
    snapshot = await r.json();
    emit();
  }
}

export function reloadProgress() {
  loading = load().finally(() => { loading = null; });
  return loading;
}

function onVisible() {
  if (document.visibilityState === "visible") reloadProgress();
}

function subscribe(cb: () => void) {
  if (!listeners.size) {
    document.addEventListener("visibilitychange", onVisible);
    if (!loading) reloadProgress();
  }
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
    if (!listeners.size) document.removeEventListener("visibilitychange", onVisible);
  };
}

export function useProgress() {
  const all = useSyncExternalStore(subscribe, () => snapshot, () => EMPTY);
  /** Solved never drops back to attempted unless force is set (an explicit "mark as not done"). */
  const mark = useCallback((id: string, state: ProgressState, force = false) => {
    if (!force && snapshot[id] === "solved" && state === "attempted") return;
    snapshot = { ...snapshot, [id]: state };
    emit();
    fetch("/api/me/progress", { method: "POST", body: JSON.stringify({ id, state, force }) }).catch(() => {});
  }, []);
  return { all, mark };
}
