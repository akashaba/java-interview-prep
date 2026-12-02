"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, LogOut, Upload, UserRound } from "lucide-react";
import { reloadProgress } from "@/lib/progress";

interface Me {
  user: { login: string; name: string; avatar: string | null } | null;
  authEnabled: boolean;
}

/** Who is signed in, plus backup (export / import) and sign out. */
export default function AccountMenu() {
  const [me, setMe] = useState<Me | null>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/me").then((r) => r.json()).then(setMe).catch(() => {});
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const onImport = async (f: File) => {
    setNote("Importing...");
    const r = await fetch("/api/me/import", { method: "POST", body: await f.text() });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setNote(j.error ?? "Import failed."); return; }
    const n = j.imported as { progress: number; code: number; tests: number; videos: number; designs?: number };
    setNote(`Imported ${n.progress} progress marks, ${n.code} saved solutions, ${n.tests} tests, ${n.videos} videos and ${n.designs ?? 0} designs.`);
    reloadProgress();
  };

  const name = me?.user ? (me.authEnabled ? me.user.name : "Local") : "Account";

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-lg border border-line bg-panel px-2.5 py-2 text-sm hover:border-muted"
        aria-expanded={open}
      >
        {me?.user?.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={me.user.avatar} alt="" className="h-5 w-5 rounded-full" />
        ) : (
          <UserRound size={16} className="text-muted" />
        )}
        <span className="max-w-32 truncate">{name}</span>
        <ChevronDown size={14} className="text-muted" />
      </button>
      {open ? (
        <div className="absolute right-0 z-20 mt-2 w-72 rounded-xl border border-line bg-panel p-1.5 shadow-xl">
          {me?.authEnabled && me.user ? (
            <div className="px-2.5 py-2 text-xs text-muted">Signed in as <b className="text-fg">{me.user.login}</b></div>
          ) : (
            <div className="px-2.5 py-2 text-xs text-muted">Running locally: progress is saved on this computer.</div>
          )}
          <a href="/api/me/export" className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-panel-2">
            <Download size={15} className="text-muted" /> Export progress
          </a>
          <button onClick={() => file.current?.click()} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-panel-2">
            <Upload size={15} className="text-muted" /> Import progress
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ""; }}
          />
          {note ? <div className="px-2.5 py-2 text-xs text-muted">{note}</div> : null}
          {me?.authEnabled ? (
            <form action="/api/auth/logout" method="post" className="border-t border-line pt-1.5 mt-1.5">
              <button className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-panel-2">
                <LogOut size={15} className="text-muted" /> Sign out
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
