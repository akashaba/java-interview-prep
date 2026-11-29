"use client";
import { useEffect, useState } from "react";
import { ExternalLink, Link2, Search, Trash2, Video } from "lucide-react";
import { Empty } from "./ui";

interface VideoState { videoId: string | null; source: string | null; canSearch: boolean; error?: string }

export default function VideoPanel({ id, query }: { id: string; query: string }) {
  const [state, setState] = useState<VideoState | null>(null);
  const [url, setUrl] = useState("");
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/problems/${id}/video`).then((r) => r.json()).then((j) => live && setState(j));
    return () => { live = false; };
  }, [id]);

  const save = async (value: string) => {
    setBusy(true); setErr(null);
    const r = await fetch(`/api/problems/${id}/video`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: value }) });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) { setErr(j.error); return; }
    setState((s) => ({ canSearch: s?.canSearch ?? false, videoId: j.videoId, source: j.videoId ? "saved" : null }));
    setUrl(""); setEditing(false);
  };

  const autoFind = async () => {
    setBusy(true); setErr(null);
    const j = await fetch(`/api/problems/${id}/video?search=1`).then((r) => r.json());
    setBusy(false);
    if (j.error) setErr(j.error);
    else if (!j.videoId) setErr("No video found.");
    setState(j);
  };

  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  if (!state) return <div className="p-4 text-sm text-muted">Loading...</div>;

  const form = (
    <div className="flex w-full max-w-lg flex-col gap-2">
      <div className="flex gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2 focus-within:border-accent">
          <Link2 size={15} className="text-muted" />
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && url && save(url)}
            placeholder="Paste a YouTube link"
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted"
          />
        </label>
        <button disabled={!url || busy} onClick={() => save(url)} className="rounded-lg bg-accent px-3 text-sm font-medium text-white disabled:opacity-40">
          Attach
        </button>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <a href={searchUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-muted hover:text-fg">
          <ExternalLink size={14} /> Search YouTube for &quot;{query}&quot;
        </a>
        {state.canSearch ? (
          <button onClick={autoFind} disabled={busy} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-muted hover:text-fg disabled:opacity-40">
            <Search size={14} /> Find one automatically
          </button>
        ) : null}
      </div>
      {err ? <div className="text-sm text-bad">{err}</div> : null}
    </div>
  );

  if (!state.videoId) {
    return (
      <Empty icon={<Video size={28} />} title="No video attached yet">
        <p className="mb-4">
          Find a walkthrough you like on YouTube, copy its link and paste it here. It is saved for this question and plays right inside the app.
          {state.canSearch ? "" : " Add a YOUTUBE_API_KEY to .env.local to find videos automatically."}
        </p>
        <div className="flex justify-center">{form}</div>
      </Empty>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="aspect-video w-full overflow-hidden rounded-xl border border-line bg-black">
        <iframe
          className="h-full w-full"
          src={`https://www.youtube-nocookie.com/embed/${state.videoId}?rel=0`}
          title="Video explanation"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
      {editing ? form : (
        <div className="flex flex-wrap gap-2 text-sm">
          <button onClick={() => setEditing(true)} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-muted hover:text-fg">
            <Link2 size={14} /> Use a different video
          </button>
          <button onClick={() => save("")} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-muted hover:text-bad">
            <Trash2 size={14} /> Remove
          </button>
          <a href={`https://www.youtube.com/watch?v=${state.videoId}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-muted hover:text-fg">
            <ExternalLink size={14} /> Open on YouTube
          </a>
        </div>
      )}
    </div>
  );
}
