"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft, BookOpen, Building2, CheckCircle2, Circle, Eye, EyeOff, FileText, Lightbulb, ListChecks, Loader2, NotebookPen, PenTool, Video,
} from "lucide-react";
import type { Design, DesignWork } from "@/lib/types";
import { useProgress } from "@/lib/progress";
import { DifficultyBadge, Empty, Markdown } from "../ui";
import VideoPanel from "../VideoPanel";

// React Flow measures the DOM, so the canvas only renders in the browser.
const DesignCanvas = dynamic(() => import("./DesignCanvas"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-muted"><Loader2 size={16} className="mr-2 animate-spin" /> Loading canvas</div>,
});

type LeftTab = "question" | "explanation" | "notes" | "video";
type RightTab = "diagram" | "answer";

const EMPTY: DesignWork = { answer: {}, diagram: { nodes: [], edges: [] } };

export const ANSWER_SECTIONS: { key: string; title: string; hint: string }[] = [
  { key: "requirements", title: "Requirements", hint: "Functional and non-functional requirements, plus the assumptions you agreed on." },
  { key: "estimation", title: "Back-of-the-envelope estimation", hint: "Users, average and peak QPS, storage, bandwidth." },
  { key: "api", title: "API design", hint: "Endpoints or methods, with parameters and responses." },
  { key: "data", title: "Data model", hint: "Tables or collections, keys, and which database and why." },
  { key: "highLevel", title: "High-level design", hint: "Walk through the main flows on your diagram." },
  { key: "deepDive", title: "Deep dive", hint: "The hardest parts: scaling, consistency, failure handling." },
  { key: "tradeoffs", title: "Trade-offs and bottlenecks", hint: "Single points of failure, what you would improve with more time." },
];

const isEmptyWork = (w: DesignWork) =>
  !w.diagram.nodes.length && !w.diagram.edges.length && Object.values(w.answer).every((v) => !v.trim());

export default function DesignWorkspace({ design: d }: { design: Design }) {
  const [left, setLeft] = useState<LeftTab>("question");
  const [right, setRight] = useState<RightTab>("diagram");
  const [pane, setPane] = useState<"learn" | "design">("learn");
  const [split, setSplit] = useState(42);
  const [work, setWork] = useState<DesignWork>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const { all: progress, mark } = useProgress();
  const done = progress[d.id] === "solved";

  // Saved work comes from the server so it follows the signed-in user between devices.
  const lastSaved = useRef<string>("");
  const pending = useRef<DesignWork | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/me/design/${d.id}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { work: null }))
      .then((j: { work: DesignWork | null }) => {
        if (!live) return;
        const w = j.work ? { answer: j.work.answer ?? {}, diagram: j.work.diagram ?? EMPTY.diagram } : EMPTY;
        lastSaved.current = JSON.stringify(w);
        pending.current = null;
        setWork(w);
        setLoaded(true);
      })
      .catch(() => { if (live) setLoaded(true); });
    return () => { live = false; };
  }, [d.id]);

  const flush = useCallback(() => {
    const w = pending.current;
    if (!w) return;
    const json = JSON.stringify(w);
    pending.current = null;
    if (json === lastSaved.current) return;
    lastSaved.current = json;
    setSaveState("saving");
    fetch(`/api/me/design/${d.id}`, {
      method: "PUT",
      keepalive: json.length < 60_000,
      body: JSON.stringify({ work: isEmptyWork(w) ? null : w }),
    })
      .then((r) => setSaveState(r.ok ? "saved" : "error"))
      .catch(() => setSaveState("error"));
  }, [d.id]);

  useEffect(() => {
    if (!loaded) return;
    if (JSON.stringify(work) === lastSaved.current) return;
    pending.current = work;
    const t = setTimeout(flush, 1000);
    return () => clearTimeout(t);
  }, [work, loaded, flush]);

  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, [flush]);

  // The first real edit counts as an attempt.
  useEffect(() => {
    if (loaded && !progress[d.id] && !isEmptyWork(work) && JSON.stringify(work) !== lastSaved.current) mark(d.id, "attempted");
  }, [work, loaded, progress, d.id, mark]);

  const setDiagram = useCallback((diagram: DesignWork["diagram"]) => {
    setWork((w) => (JSON.stringify(w.diagram) === JSON.stringify(diagram) ? w : { ...w, diagram }));
  }, []);
  const setAnswer = (key: string, value: string) => setWork((w) => ({ ...w, answer: { ...w.answer, [key]: value } }));

  // "Not done" goes back to attempted (the work is still there).
  const toggleDone = () => mark(d.id, done ? "attempted" : "solved", true);

  const dragSplit = (e: React.PointerEvent) => {
    const el = e.currentTarget.parentElement!;
    const rect = el.getBoundingClientRect();
    const move = (ev: PointerEvent) => setSplit(Math.min(65, Math.max(25, ((ev.clientX - rect.left) / rect.width) * 100)));
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const tabs: { id: LeftTab; label: string; icon: React.ReactNode }[] = [
    { id: "question", label: "Question", icon: <BookOpen size={14} /> },
    { id: "explanation", label: "Explanation", icon: <Lightbulb size={14} /> },
    { id: "notes", label: "Notes", icon: <FileText size={14} /> },
    { id: "video", label: "Video", icon: <Video size={14} /> },
  ];

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-2 border-b border-line bg-panel px-2 py-2 sm:gap-3 sm:px-4">
        <Link href="/design" aria-label="Back to system design" className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-sm text-muted hover:bg-panel-2 hover:text-fg">
          <ArrowLeft size={15} /> <span className="max-sm:hidden">System design</span>
        </Link>
        <div className="h-5 w-px shrink-0 bg-line" />
        <h1 className="min-w-0 truncate text-sm font-semibold sm:text-base">{d.number}. {d.title}</h1>
        <DifficultyBadge d={d.difficulty} />
        <button
          onClick={toggleDone}
          title={done ? "Mark as not done" : "Mark as done"}
          className={`flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs ${done ? "border-good/50 text-good" : "border-line text-muted hover:text-fg"}`}
        >
          {done ? <CheckCircle2 size={14} /> : <Circle size={14} />}
          <span className="max-sm:hidden">{done ? "Done" : "Mark as done"}</span>
        </button>
        <div className="ml-auto flex shrink-0 rounded-lg border border-line bg-panel-2 p-0.5 text-xs lg:hidden">
          {(["learn", "design"] as const).map((v) => (
            <button key={v} onClick={() => setPane(v)} className={`rounded-md px-2.5 py-1 ${pane === v ? "bg-accent text-white" : "text-muted"}`}>
              {v === "learn" ? "Learn" : "Design"}
            </button>
          ))}
        </div>
        <div className="ml-auto hidden gap-1.5 lg:flex">
          {d.topics.map((t) => <span key={t} className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">{t}</span>)}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 max-lg:flex-col">
        {/* Left: learning */}
        <section className={`flex min-h-0 flex-col max-lg:w-full max-lg:flex-1 lg:w-[var(--left-w)] ${pane === "design" ? "max-lg:hidden" : ""}`} style={{ ["--left-w" as string]: `${split}%` }}>
          <nav className="flex gap-0.5 overflow-x-auto border-b border-line bg-panel px-2">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setLeft(t.id)}
                className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm ${left === t.id ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"}`}
              >
                {t.icon}{t.label}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5" id="design-left-scroll">
            {left === "question" ? <QuestionTab d={d} onStart={() => { setPane("design"); }} /> : null}
            {left === "explanation" ? <ExplanationTab d={d} onNotes={() => setLeft("notes")} /> : null}
            {left === "notes" ? <NotesTab d={d} /> : null}
            {left === "video" ? <VideoPanel id={d.id} query={d.videoQuery} /> : null}
          </div>
        </section>

        <div onPointerDown={dragSplit} className="w-1.5 cursor-col-resize bg-line/40 hover:bg-accent/60 max-lg:hidden" />

        {/* Right: your design */}
        <section className={`flex min-h-0 min-w-0 flex-1 flex-col border-line lg:border-l ${pane === "learn" ? "max-lg:hidden" : ""}`}>
          <div className="flex items-center gap-1 border-b border-line bg-panel px-2">
            {([
              { id: "diagram", label: "Diagram", icon: <PenTool size={14} /> },
              { id: "answer", label: "Written answer", icon: <NotebookPen size={14} /> },
            ] as const).map((t) => (
              <button
                key={t.id}
                onClick={() => setRight(t.id)}
                className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm ${right === t.id ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"}`}
              >
                {t.icon}{t.label}
              </button>
            ))}
            <span className="ml-auto pr-2 text-xs text-muted" aria-live="polite">
              {!loaded ? "Loading..." : saveState === "saving" ? "Saving..." : saveState === "saved" ? "Saved" : saveState === "error" ? <span className="text-bad">Not saved, retrying on next change</span> : ""}
            </span>
          </div>
          <div className="min-h-0 flex-1">
            {!loaded ? null : right === "diagram" ? (
              <DesignCanvas key={d.id} value={work.diagram} onChange={setDiagram} />
            ) : (
              <AnswerTab work={work} setAnswer={setAnswer} onCompare={() => { setLeft("explanation"); setPane("learn"); }} />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function Bullets({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <div className="mb-1 text-sm font-semibold">{title}</div>
      <ul className="list-disc space-y-1 pl-5 text-sm text-fg/90">
        {items.map((x) => <li key={x}>{x}</li>)}
      </ul>
    </div>
  );
}

function QuestionTab({ d, onStart }: { d: Design; onStart: () => void }) {
  const [shown, setShown] = useState(0);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span>
          {d.source === "added"
            ? "Popular interview question, written for this app"
            : `${d.kind === "fundamental" ? "Fundamentals" : "Case study"} · Chapter ${d.number} of the system design notes`}
        </span>
        {d.companies.length ? (
          <span className="flex flex-wrap items-center gap-1">
            <Building2 size={12} /> Reported at
            {d.companies.map((c) => <span key={c} className="rounded-full border border-line px-1.5 py-0.5 text-[11px] text-fg/80">{c}</span>)}
          </span>
        ) : null}
      </div>
      <div className="rounded-xl border border-accent/30 bg-accent/5 px-4 py-3">
        <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-accent">Interview question</div>
        <p className="text-[15px] leading-relaxed">{d.prompt}</p>
      </div>
      <Bullets title="Questions to ask the interviewer" items={d.clarify} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Bullets title="Functional requirements" items={d.functional} />
        <Bullets title="Non-functional requirements" items={d.nonFunctional} />
      </div>
      {d.hints.length ? (
        <div className="flex flex-col gap-2">
          {d.hints.slice(0, shown).map((h, i) => (
            <div key={i} className="anim-pop rounded-lg border border-warn/40 bg-warn/5 px-3 py-2 text-sm">
              <span className="font-semibold text-warn">Hint {i + 1}: </span>{h}
            </div>
          ))}
          {shown < d.hints.length ? (
            <button onClick={() => setShown((s) => s + 1)} className="flex w-fit items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm text-muted hover:text-fg">
              <Lightbulb size={14} /> {shown === 0 ? "Show a hint" : "Another hint"}
            </button>
          ) : null}
        </div>
      ) : null}
      <button onClick={onStart} className="flex w-fit items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white lg:hidden">
        <PenTool size={15} /> Start designing
      </button>
    </div>
  );
}

function ExplanationTab({ d, onNotes }: { d: Design; onNotes: () => void }) {
  const [reveal, setReveal] = useState(false);
  if (!reveal) {
    return (
      <Empty icon={<EyeOff size={28} />} title="Try it yourself first">
        <p className="mb-3">The key decisions are hidden so you can design without spoilers. Sketch your answer, then compare.</p>
        <button onClick={() => setReveal(true)} className="mx-auto flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm text-fg hover:border-accent">
          <Eye size={14} /> Show the key decisions
        </button>
      </Empty>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 text-sm font-semibold"><ListChecks size={16} className="text-good" /> Key decisions a strong answer covers</div>
      <ol className="flex flex-col gap-2">
        {d.keyDecisions.map((k, i) => (
          <li key={i} className="flex gap-3 rounded-lg border border-line bg-panel px-3 py-2 text-sm leading-relaxed">
            <span className="font-mono text-xs text-muted">{i + 1}</span>
            <span>{k}</span>
          </li>
        ))}
      </ol>
      <button onClick={onNotes} className="flex w-fit items-center gap-2 rounded-lg bg-accent/15 px-4 py-2 text-sm text-accent hover:bg-accent/25">
        <FileText size={15} /> Read the full notes with diagrams
      </button>
    </div>
  );
}

function NotesTab({ d }: { d: Design }) {
  const box = useRef<HTMLDivElement>(null);
  const jump = (title: string) => {
    const h = [...(box.current?.querySelectorAll("h2") ?? [])].find((el) => el.textContent?.trim() === title);
    h?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  if (!d.notes.trim()) return <Empty icon={<FileText size={28} />} title="No notes for this chapter yet" />;
  return (
    <div className="flex flex-col gap-3">
      {d.sections.length > 2 ? (
        <select
          defaultValue=""
          onChange={(e) => { if (e.target.value) jump(e.target.value); e.target.value = ""; }}
          className="w-fit max-w-full rounded-lg border border-line bg-panel px-3 py-1.5 text-sm text-fg outline-none focus:border-accent"
        >
          <option value="" disabled>Jump to a section</option>
          {d.sections.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      ) : null}
      <div ref={box} className="design-notes">
        <Markdown>{d.notes}</Markdown>
      </div>
    </div>
  );
}

function AnswerTab({ work, setAnswer, onCompare }: { work: DesignWork; setAnswer: (k: string, v: string) => void; onCompare: () => void }) {
  return (
    <div className="h-full overflow-y-auto p-3 sm:p-5">
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <p className="text-sm text-muted">
          Write your answer the way you would talk it through in an interview. Use the diagram tab for the architecture, then{" "}
          <button onClick={onCompare} className="text-accent hover:underline">compare with the key decisions</button>.
        </p>
        {ANSWER_SECTIONS.map((s) => (
          <label key={s.key} className="flex flex-col gap-1">
            <span className="text-sm font-semibold">{s.title}</span>
            <span className="text-xs text-muted">{s.hint}</span>
            <textarea
              value={work.answer[s.key] ?? ""}
              onChange={(e) => setAnswer(s.key, e.target.value)}
              rows={Math.min(18, Math.max(3, (work.answer[s.key] ?? "").split("\n").length + 1))}
              className="w-full resize-y rounded-lg border border-line bg-panel px-3 py-2 font-mono text-[13px] leading-relaxed outline-none focus:border-accent"
            />
          </label>
        ))}
      </div>
    </div>
  );
}
