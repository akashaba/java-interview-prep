"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CircleDot, Circle, Search, FlaskConical, Clapperboard, X, Code2, Video } from "lucide-react";
import type { Difficulty, ProblemSummary, SectionId } from "@/lib/types";
import { useProgress } from "@/lib/progress";
import { DifficultyBadge } from "./ui";
import AccountMenu from "./AccountMenu";

const DIFFS: Difficulty[] = ["Easy", "Medium", "Hard"];
const PAGE = 100;

type Tab = "all" | "blind75" | SectionId;
const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: "all", label: "All", hint: "Every question in the app" },
  { id: "blind75", label: "Blind 75", hint: "The classic 75-question interview list, in its usual order" },
  { id: "mine", label: "My Solutions", hint: "Questions from your java-solutions repository" },
  { id: "leetcode", label: "LeetCode", hint: "LeetCode problems not already in your solutions" },
  { id: "lcof", label: "Coding Interviews", hint: "Coding Interviews, 2nd edition (Jianzhi Offer)" },
  { id: "lcof2", label: "Coding Interviews II", hint: "Coding Interviews, special edition" },
  { id: "lcci", label: "Cracking the Coding Interview", hint: "Cracking the Coding Interview, 6th edition" },
  { id: "lcp", label: "LCP", hint: "LeetCode Cup contest problems" },
  { id: "lcs", label: "LCS", hint: "LeetCode season contest problems" },
  { id: "basic", label: "Basic Algorithms", hint: "Sorting and searching fundamentals" },
];

export default function ProblemBrowser({ problems, blind75 }: { problems: ProblemSummary[]; blind75: string[] }) {
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [topics, setTopics] = useState<string[]>([]);
  const [diff, setDiff] = useState<Difficulty | null>(null);
  const [platform, setPlatform] = useState<string | null>(null);
  const [status, setStatus] = useState<"all" | "todo" | "solved">("all");
  const [videoOnly, setVideoOnly] = useState(false);
  const { all: progress } = useProgress();
  const videos = useVideoIds();

  // The chosen section lives in the URL so the back button from a question returns to it.
  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("section") as Tab | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (s && TABS.some((t) => t.id === s)) setTab(s);
  }, []);
  const pickTab = (t: Tab) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === "all") url.searchParams.delete("section"); else url.searchParams.set("section", t);
    window.history.replaceState(null, "", url);
  };

  const tabCounts = useMemo(() => {
    const m = new Map<Tab, number>([["all", problems.length]]);
    for (const p of problems) {
      m.set(p.section, (m.get(p.section) ?? 0) + 1);
      if (p.blind75) m.set("blind75", (m.get("blind75") ?? 0) + 1);
    }
    return m;
  }, [problems]);
  const inTab = useMemo(() => {
    if (tab === "all") return problems;
    if (tab === "blind75") {
      const order = new Map(blind75.map((id, i) => [id, i]));
      return problems.filter((p) => order.has(p.id)).sort((a, b) => order.get(a.id)! - order.get(b.id)!);
    }
    return problems.filter((p) => p.section === tab);
  }, [problems, blind75, tab]);

  const topicCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of inTab) for (const t of p.topics) m.set(t, (m.get(t) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [inTab]);
  const platforms = useMemo(() => [...new Set(inTab.map((p) => p.platform))], [inTab]);

  const filtered = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return inTab.filter((p) => {
      if (diff && p.difficulty !== diff) return false;
      if (platform && p.platform !== platform) return false;
      if (topics.length && !topics.every((t) => p.topics.includes(t))) return false;
      if (status === "solved" && progress[p.id] !== "solved") return false;
      if (status === "todo" && progress[p.id] === "solved") return false;
      if (videoOnly && !videos.has(p.id)) return false;
      if (words.length) {
        const hay = `${p.number ?? ""} ${p.title} ${p.topics.join(" ")} ${p.platform}`.toLowerCase();
        if (!words.every((w) => hay.includes(w))) return false;
      }
      return true;
    });
  }, [inTab, q, diff, platform, topics, status, progress, videoOnly, videos]);

  // "Show more" paging; resets whenever the filters change.
  const sig = JSON.stringify([tab, q, diff, platform, topics, status, videoOnly]);
  const [paging, setPaging] = useState({ sig, n: PAGE });
  const limit = paging.sig === sig ? paging.n : PAGE;
  const visible = filtered.slice(0, limit);

  const solvedCount = problems.filter((p) => progress[p.id] === "solved").length;
  const toggleTopic = (t: string) => setTopics((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  const anyFilter = q || topics.length || diff || platform || status !== "all" || videoOnly;

  return (
    <div className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-5 sm:py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-accent">
            <Code2 size={22} />
            <span className="text-sm font-semibold uppercase tracking-wider">Java Interview Prep</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold">Practice questions</h1>
          <p className="mt-1 text-sm text-muted">
            Learn the approach, watch it animate step by step, then write and test your own Java solution.
          </p>
        </div>
        <div className="flex items-center gap-2">
        <div className="flex items-center gap-3 rounded-lg border border-line bg-panel px-4 py-2.5 max-sm:px-3">
          <CheckCircle2 size={18} className="text-good" />
          <div className="text-sm">
            <span className="font-semibold">{solvedCount}</span>
            <span className="text-muted"> / {problems.length} solved</span>
          </div>
          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-panel-2 max-sm:hidden">
            <div className="h-full bg-good" style={{ width: `${(solvedCount / Math.max(1, problems.length)) * 100}%` }} />
          </div>
        </div>
        <AccountMenu />
        </div>
      </header>

      <nav className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.filter((t) => t.id === "all" || (tabCounts.get(t.id) ?? 0) > 0).map((t) => (
          <button
            key={t.id}
            title={t.hint}
            onClick={() => pickTab(t.id)}
            className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm ${
              tab === t.id ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"
            }`}
          >
            {t.label}
            <span className="rounded-full bg-panel-2 px-1.5 text-[11px] text-muted">{tabCounts.get(t.id) ?? 0}</span>
          </button>
        ))}
      </nav>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="flex flex-1 items-center gap-2 max-sm:basis-full sm:min-w-64 rounded-lg border border-line bg-panel px-3 py-2 focus-within:border-accent">
          <Search size={16} className="text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name, number or type, e.g. sliding window, tree, 146"
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted"
          />
        </label>
        <Select value={diff ?? ""} onChange={(v) => setDiff((v || null) as Difficulty | null)} options={[["", "All difficulties"], ...DIFFS.map((d) => [d, d] as [string, string])]} />
        <Select value={platform ?? ""} onChange={(v) => setPlatform(v || null)} options={[["", "All platforms"], ...platforms.map((p) => [p, p] as [string, string])]} />
        <Select value={status} onChange={(v) => setStatus(v as typeof status)} options={[["all", "Any status"], ["todo", "Not solved"], ["solved", "Solved"]]} />
        <button
          onClick={() => setVideoOnly((v) => !v)}
          aria-pressed={videoOnly}
          title="Only questions with a video attached"
          className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-sm max-sm:px-2 max-sm:text-xs ${
            videoOnly ? "border-accent bg-accent/15 text-accent" : "border-line bg-panel text-muted hover:border-muted hover:text-fg"
          }`}
        >
          <Video size={15} /> With video
          <span className="rounded-full bg-panel-2 px-1.5 text-[11px] text-muted">{videos.size}</span>
        </button>
        {anyFilter ? (
          <button
            onClick={() => { setQ(""); setTopics([]); setDiff(null); setPlatform(null); setStatus("all"); setVideoOnly(false); }}
            className="flex items-center gap-1 rounded-lg px-2 py-2 text-sm text-muted hover:text-fg"
          >
            <X size={14} /> Clear
          </button>
        ) : null}
      </div>

      <div className="mb-5 flex gap-1.5 max-sm:overflow-x-auto max-sm:pb-1 sm:max-h-32 sm:flex-wrap sm:overflow-y-auto">
        {topicCounts.map(([t, n]) => {
          const on = topics.includes(t);
          return (
            <button
              key={t}
              onClick={() => toggleTopic(t)}
              className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs transition ${
                on ? "border-accent bg-accent/15 text-accent" : "border-line bg-panel text-muted hover:border-muted hover:text-fg"
              }`}
            >
              {t} <span className="opacity-60">{n}</span>
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-xl border border-line">
        <div className="grid grid-cols-[2rem_1fr_7rem_6rem_4.5rem] items-center gap-3 border-b border-line bg-panel px-4 py-2 text-xs uppercase tracking-wide text-muted max-md:grid-cols-[1.25rem_1fr_4.5rem] max-md:gap-2 max-md:px-3">
          <span />
          <span>Question ({filtered.length})</span>
          <span className="max-md:hidden">Platform</span>
          <span>Difficulty</span>
          <span className="max-md:hidden">Extras</span>
        </div>
        {visible.map((p, i) => (
          <Link
            key={p.id}
            href={`/problems/${p.id}`}
            className="grid grid-cols-[2rem_1fr_7rem_6rem_4.5rem] items-center gap-3 border-b border-line/60 px-4 py-2.5 text-sm last:border-0 hover:bg-panel max-md:grid-cols-[1.25rem_1fr_4.5rem] max-md:gap-2 max-md:px-3"
          >
            <span>
              {progress[p.id] === "solved" ? (
                <CheckCircle2 size={16} className="text-good" />
              ) : progress[p.id] === "attempted" ? (
                <CircleDot size={16} className="text-warn" />
              ) : (
                <Circle size={16} className="text-line" />
              )}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-medium">
                {tab === "blind75" ? <span className="mr-2 text-muted">{i + 1}.</span> : null}
                {p.number && (p.section === "leetcode" || p.section === "mine") ? <span className="mr-1.5 font-mono text-xs text-muted">#{p.number}</span> : null}
                {videos.has(p.id) ? (
                  <span title="Video attached" className="mr-1.5 inline-flex align-[-2px] text-accent">
                    <Video size={15} aria-label="Video attached" />
                  </span>
                ) : null}
                {p.title}
              </span>
              <span className="block truncate text-xs text-muted">{p.topics.join(" · ")}</span>
            </span>
            <span className="text-xs text-muted max-md:hidden">{p.platform}</span>
            <span><DifficultyBadge d={p.difficulty} /></span>
            <span className="flex gap-2 text-muted max-md:hidden">
              {p.hasViz ? <span title="Step-by-step animation"><Clapperboard size={15} /></span> : null}
              {p.hasTests ? <span title="Has tests"><FlaskConical size={15} /></span> : null}
            </span>
          </Link>
        ))}
        {filtered.length > limit ? (
          <button
            onClick={() => setPaging({ sig, n: limit + PAGE * 3 })}
            className="w-full bg-panel/50 px-4 py-3 text-sm text-accent hover:bg-panel"
          >
            Show more ({filtered.length - limit} remaining)
          </button>
        ) : null}
        {filtered.length === 0 ? <div className="px-4 py-10 text-center text-sm text-muted">No questions match these filters.</div> : null}
      </div>
    </div>
  );
}

/** Ids of the questions with an attached video; refreshed when the tab becomes visible again. */
function useVideoIds(): Set<string> {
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

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <select
      style={{ maxWidth: "100%" }}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-w-0 rounded-lg border border-line bg-panel px-3 py-2 text-sm text-fg outline-none focus:border-accent max-sm:flex-1 max-sm:basis-0 max-sm:px-2 max-sm:text-xs"
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>{l}</option>
      ))}
    </select>
  );
}
