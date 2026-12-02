"use client";
import { useEffect, useState } from "react";

/** Ids of the questions (coding and system design) with an attached video; refreshed when the tab becomes visible again. */
export function useVideoIds(): Set<string> {
  const [ids, setIds] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    let live = true;
    const load = () =>
      fetch("/api/me/videos", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : []))
        .then((list: string[]) => { if (live) setIds(new Set(list)); })
        .catch(() => {});
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    load();
    document.addEventListener("visibilitychange", onVisible);
    return () => { live = false; document.removeEventListener("visibilitychange", onVisible); };
  }, []);
  return ids;
}
