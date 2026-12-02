"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CheckCircle2, Circle, CircleDot, Image as ImageIcon, Search, Video, X } from "lucide-react";
import type { DesignSummary, Difficulty } from "@/lib/types";
import { useProgress } from "@/lib/progress";
import { useVideoIds } from "@/lib/videos";
import { DifficultyBadge } from "./ui";
import AccountMenu from "./AccountMenu";
import AppNav from "./AppNav";

const DIFFS: Difficulty[] = ["Easy", "Medium", "Hard"];

export default function DesignBrowser({ designs }: { designs: DesignSummary[] }) {
  const [q, setQ] = useState("");
  const [diff, setDiff] = useState<Difficulty | null>(null);
  const [status, setStatus] = useState<"all" | "todo" | "done">("all");
  const [videoOnly, setVideoOnly] = useState(false);
  const [company, setCompany] = useState<string | null>(null);
  const { all: progress } = useProgress();
  const videos = useVideoIds();

  const filtered = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return designs.filter((d) => {
      if (diff && d.difficulty !== diff) return false;
      if (status === "done" && progress[d.id] !== "solved") return false;
      if (status === "todo" && progress[d.id] === "solved") return false;
      if (videoOnly && !videos.has(d.id)) return false;
      if (company && !d.companies.includes(company)) return false;
      if (words.length) {
        const hay = `${d.number} ${d.title} ${d.topics.join(" ")} ${d.companies.join(" ")}`.toLowerCase();
        if (!words.every((w) => hay.includes(w))) return false;
      }
      return true;
    });
  }, [designs, q, diff, status, videoOnly, company, progress, videos]);

  // Companies by how many questions they are reported for.
  const companies = useMemo(() => {
    const n = new Map<string, number>();
    for (const d of designs) for (const c of d.companies) n.set(c, (n.get(c) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [designs]);

  const done = designs.filter((d) => progress[d.id] === "solved").length;
  const videoCount = designs.filter((d) => videos.has(d.id)).length;
  const anyFilter = q || diff || status !== "all" || videoOnly || company;
  const groups: { title: string; hint: string; items: DesignSummary[] }[] = [
    { title: "Fundamentals", hint: "Techniques every design builds on", items: filtered.filter((d) => d.kind === "fundamental") },
    { title: "Case studies", hint: "Full design questions from your notes", items: filtered.filter((d) => d.kind === "case" && d.source === "notes") },
    { title: "More interview questions", hint: "Popular questions at big tech companies, written for this app", items: filtered.filter((d) => d.source === "added") },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-5 sm:py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <AppNav active="design" />
          <h1 className="mt-3 text-2xl font-semibold">System design</h1>
          <p className="mt-1 text-sm text-muted">
            Read the case study, watch a walkthrough, then sketch your own design and compare it with the notes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-3 rounded-lg border border-line bg-panel px-4 py-2.5 max-sm:px-3">
            <CheckCircle2 size={18} className="text-good" />
            <div className="text-sm">
              <span className="font-semibold">{done}</span>
              <span className="text-muted"> / {designs.length} done</span>
            </div>
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-panel-2 max-sm:hidden">
              <div className="h-full bg-good" style={{ width: `${(done / Math.max(1, designs.length)) * 100}%` }} />
            </div>
          </div>
          <AccountMenu />
        </div>
      </header>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2 focus-within:border-accent max-sm:basis-full sm:min-w-64">
          <Search size={16} className="text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name, topic or company, e.g. chat, caching, Uber"
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted"
          />
        </label>
        <select
          value={diff ?? ""}
          onChange={(e) => setDiff((e.target.value || null) as Difficulty | null)}
          className="min-w-0 rounded-lg border border-line bg-panel px-3 py-2 text-sm text-fg outline-none focus:border-accent max-sm:flex-1 max-sm:px-2 max-sm:text-xs"
        >
          <option value="">All difficulties</option>
          {DIFFS.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          className="min-w-0 rounded-lg border border-line bg-panel px-3 py-2 text-sm text-fg outline-none focus:border-accent max-sm:flex-1 max-sm:px-2 max-sm:text-xs"
        >
          <option value="all">Any status</option>
          <option value="todo">Not done</option>
          <option value="done">Done</option>
        </select>
        <select
          value={company ?? ""}
          onChange={(e) => setCompany(e.target.value || null)}
          className="min-w-0 rounded-lg border border-line bg-panel px-3 py-2 text-sm text-fg outline-none focus:border-accent max-sm:flex-1 max-sm:px-2 max-sm:text-xs"
        >
          <option value="">All companies</option>
          {companies.map(([c, n]) => <option key={c} value={c}>{c} ({n})</option>)}
        </select>
        <button
          onClick={() => setVideoOnly((v) => !v)}
          aria-pressed={videoOnly}
          title="Only questions with a video attached"
          className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-sm max-sm:px-2 max-sm:text-xs ${
            videoOnly ? "border-accent bg-accent/15 text-accent" : "border-line bg-panel text-muted hover:border-muted hover:text-fg"
          }`}
        >
          <Video size={15} /> With video
          <span className="rounded-full bg-panel-2 px-1.5 text-[11px] text-muted">{videoCount}</span>
        </button>
        {anyFilter ? (
          <button
            onClick={() => { setQ(""); setDiff(null); setStatus("all"); setVideoOnly(false); setCompany(null); }}
            className="flex items-center gap-1 rounded-lg px-2 py-2 text-sm text-muted hover:text-fg"
          >
            <X size={14} /> Clear
          </button>
        ) : null}
      </div>

      <div className="flex flex-col gap-6">
        {groups.map((g) =>
          g.items.length ? (
            <section key={g.title}>
              <div className="mb-2 flex items-baseline gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide">{g.title}</h2>
                <span className="text-xs text-muted">{g.hint}</span>
              </div>
              <div className="overflow-hidden rounded-xl border border-line">
                {g.items.map((d) => (
                  <Link
                    key={d.id}
                    href={`/design/${d.id}`}
                    className="grid grid-cols-[2rem_1fr_6rem_4.5rem] items-center gap-3 border-b border-line/60 px-4 py-3 text-sm last:border-0 hover:bg-panel max-md:grid-cols-[1.25rem_1fr_4.5rem] max-md:gap-2 max-md:px-3"
                  >
                    <span>
                      {progress[d.id] === "solved" ? (
                        <CheckCircle2 size={16} className="text-good" />
                      ) : progress[d.id] === "attempted" ? (
                        <CircleDot size={16} className="text-warn" />
                      ) : (
                        <Circle size={16} className="text-line" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        <span className="mr-1.5 font-mono text-xs text-muted">{d.number}.</span>
                        {videos.has(d.id) ? (
                          <span title="Video attached" className="mr-1.5 inline-flex align-[-2px] text-accent">
                            <Video size={15} aria-label="Video attached" />
                          </span>
                        ) : null}
                        {d.title}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {d.topics.join(" · ")}
                        {d.companies.length ? <span className="text-muted/80 max-sm:hidden"> · Asked at {d.companies.join(", ")}</span> : null}
                      </span>
                    </span>
                    <span><DifficultyBadge d={d.difficulty} /></span>
                    <span className="flex items-center gap-1 text-xs text-muted max-md:hidden" title={`${d.images} diagrams in the notes`}>
                      {d.images ? <><ImageIcon size={14} /> {d.images}</> : null}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null,
        )}
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-line px-4 py-10 text-center text-sm text-muted">No questions match these filters.</div>
        ) : null}
      </div>
    </div>
  );
}
