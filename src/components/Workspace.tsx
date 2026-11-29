"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle, ArrowLeft, BookOpen, CheckCircle2, Clapperboard, ExternalLink, Eye, EyeOff, FileCode2, Lightbulb, Loader2, Play, RotateCcw, Video,
} from "lucide-react";
import type { CustomTest, Problem } from "@/lib/types";
import type { RunResponse } from "@/lib/java-runner-types";
import { useProgress } from "@/lib/progress";
import { DifficultyBadge, Empty, HtmlStatement, Markdown } from "./ui";
import Visualizer from "./Visualizer";
import TraceView from "./anim/TraceView";
import VideoPanel from "./VideoPanel";
import { ResultsView, TestsView } from "./TestConsole";

const CodeEditor = dynamic(() => import("./CodeEditor"), { ssr: false });

type LeftTab = "description" | "approach" | "animation" | "video" | "solution";
type BottomTab = "results" | "tests";

export default function Workspace({ problem: p }: { problem: Problem }) {
  const [left, setLeft] = useState<LeftTab>("description");
  // Phones show one pane at a time: the learning tabs or the editor.
  const [pane, setPane] = useState<"learn" | "code">("learn");
  const [bottom, setBottom] = useState<BottomTab>("results");
  const [code, setCode] = useState(p.starter);
  const [loaded, setLoaded] = useState(false);
  const [result, setResult] = useState<RunResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [tests, setTests] = useState<CustomTest[]>([]);
  const [split, setSplit] = useState(44);
  const [consoleH, setConsoleH] = useState(38);
  const { all: progress, mark } = useProgress();

  // Saved code comes from the server, so it follows the signed-in user between devices.
  const lastSaved = useRef<string | null>(null);
  const pending = useRef<string | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/me/code/${p.id}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { code: null }))
      .then((j: { code: string | null }) => {
        if (!live) return;
        const c = j.code ?? p.starter;
        pending.current = null;
        lastSaved.current = c;
        setCode(c);
        setLoaded(true);
      })
      .catch(() => { if (live) setLoaded(true); });
    fetch(`/api/problems/${p.id}/tests`).then((r) => (r.ok ? r.json() : [])).then((t) => { if (live) setTests(t); });
    return () => { live = false; };
  }, [p.id, p.starter]);

  const flush = useCallback(() => {
    const c = pending.current;
    if (c == null || c === lastSaved.current) return;
    lastSaved.current = c;
    fetch(`/api/me/code/${p.id}`, {
      method: "PUT",
      keepalive: true,
      body: JSON.stringify({ code: c === p.starter ? null : c }),
    }).catch(() => {});
  }, [p.id, p.starter]);

  useEffect(() => {
    if (!loaded || code === lastSaved.current) return;
    pending.current = code;
    const t = setTimeout(flush, 800);
    return () => clearTimeout(t);
  }, [code, loaded, flush]);

  // Leaving the page or switching question before the timer fires still saves.
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, [flush]);

  // The editor's Ctrl+Enter handler is registered once, so it reads the latest code through a ref.
  const codeRef = useRef(code);
  useEffect(() => {
    codeRef.current = code;
  }, [code]);

  const run = useCallback(async (draft?: string) => {
    setRunning(true); setError(null); setBottom("results");
    try {
      const r = await fetch("/api/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: p.id, code: codeRef.current, draft }),
      });
      const j = await r.json();
      if (!r.ok) { setError(j.error ?? "Run failed"); setResult(null); return; }
      setResult(j);
      if (draft == null) mark(p.id, j.ok ? "solved" : "attempted");
    } catch (e) {
      setError(String(e));
    } finally {
      setRunning(false);
    }
  }, [p.id, mark]);

  const reset = () => {
    if (confirm("Reset the editor to the starter code? Your current code will be lost.")) setCode(p.starter);
  };

  const dragSplit = (e: React.PointerEvent) => {
    const el = e.currentTarget.parentElement!;
    const rect = el.getBoundingClientRect();
    const move = (ev: PointerEvent) => setSplit(Math.min(70, Math.max(25, ((ev.clientX - rect.left) / rect.width) * 100)));
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const dragConsole = (e: React.PointerEvent) => {
    const el = e.currentTarget.parentElement!;
    const rect = el.getBoundingClientRect();
    const move = (ev: PointerEvent) => setConsoleH(Math.min(75, Math.max(15, ((rect.bottom - ev.clientY) / rect.height) * 100)));
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const tabs: { id: LeftTab; label: string; icon: React.ReactNode }[] = [
    { id: "description", label: "Question", icon: <BookOpen size={14} /> },
    { id: "approach", label: "Explanation", icon: <Lightbulb size={14} /> },
    { id: "animation", label: "Animation", icon: <Clapperboard size={14} /> },
    { id: "video", label: "Video", icon: <Video size={14} /> },
    { id: "solution", label: "Solution", icon: <FileCode2 size={14} /> },
  ];

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-2 border-b border-line bg-panel px-2 py-2 sm:gap-3 sm:px-4">
        <Link href="/" aria-label="Back to questions" className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-sm text-muted hover:bg-panel-2 hover:text-fg">
          <ArrowLeft size={15} /> <span className="max-sm:hidden">Questions</span>
        </Link>
        <div className="h-5 w-px shrink-0 bg-line" />
        <h1 className="min-w-0 truncate text-sm font-semibold sm:text-base">{p.section === "leetcode" && p.number ? `${p.number}. ` : ""}{p.title}</h1>
        <DifficultyBadge d={p.difficulty} />
        {progress[p.id] === "solved" ? <span className="flex shrink-0 items-center gap-1 text-xs text-good"><CheckCircle2 size={14} /> <span className="max-sm:hidden">Solved</span></span> : null}
        <div className="ml-auto flex shrink-0 rounded-lg border border-line bg-panel-2 p-0.5 text-xs lg:hidden">
          {(["learn", "code"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setPane(v)}
              className={`rounded-md px-2.5 py-1 ${pane === v ? "bg-accent text-white" : "text-muted"}`}
            >
              {v === "learn" ? "Learn" : "Code"}
            </button>
          ))}
        </div>
        <div className="ml-auto hidden gap-1.5 lg:flex">
          {p.topics.map((t) => <span key={t} className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">{t}</span>)}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 max-lg:flex-col">
        {/* Left: learning */}
        <section className={`flex min-h-0 flex-col max-lg:w-full max-lg:flex-1 lg:w-[var(--left-w)] ${pane === "code" ? "max-lg:hidden" : ""}`} style={{ ["--left-w" as string]: `${split}%` }}>
          <nav className="flex gap-0.5 overflow-x-auto border-b border-line bg-panel px-2">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setLeft(t.id)}
                className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm ${
                  left === t.id ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"
                }`}
              >
                {t.icon}{t.label}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
            {left === "description" ? <Description p={p} /> : null}
            {left === "approach" ? <Approach p={p} onAnimate={() => setLeft("animation")} /> : null}
            {left === "animation" ? (
              <AnimationTab p={p} editorCode={code} />
            ) : null}
            {left === "video" ? <VideoPanel id={p.id} query={p.videoQuery} /> : null}
            {left === "solution" ? <SolutionView p={p} /> : null}
          </div>
        </section>

        <div onPointerDown={dragSplit} className="w-1.5 cursor-col-resize bg-line/40 hover:bg-accent/60 max-lg:hidden" />

        {/* Right: code + console */}
        <section className={`flex min-h-0 min-w-0 flex-1 flex-col border-line lg:border-l ${pane === "learn" ? "max-lg:hidden" : ""}`}>
          <div className="flex items-center gap-2 border-b border-line bg-panel px-3 py-1.5">
            <span className="truncate font-mono text-xs text-muted">{p.className}.java</span>
            <span className="rounded bg-panel-2 px-1.5 py-0.5 text-[10px] uppercase text-muted max-sm:hidden">Java</span>
            <button onClick={reset} className="ml-auto flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted hover:bg-panel-2 hover:text-fg">
              <RotateCcw size={13} /> Reset
            </button>
            <button
              onClick={() => run()}
              disabled={running}
              className="flex items-center gap-1.5 rounded-md bg-good px-3 py-1.5 text-sm font-medium text-white hover:bg-good/85 disabled:opacity-50"
              title="Ctrl+Enter"
            >
              {running ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
              Run tests
            </button>
          </div>
          <div className="min-h-0" style={{ height: `${100 - consoleH}%` }}>
            <CodeEditor value={code} onChange={setCode} onRun={() => run()} />
          </div>
          <div onPointerDown={dragConsole} className="h-1.5 cursor-row-resize bg-line/40 hover:bg-accent/60" />
          <div className="flex min-h-0 flex-col bg-bg" style={{ height: `${consoleH}%` }}>
            <nav className="flex gap-0.5 border-b border-line bg-panel px-2">
              {(["results", "tests"] as BottomTab[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setBottom(t)}
                  className={`border-b-2 px-3 py-1.5 text-sm capitalize ${bottom === t ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"}`}
                >
                  {t === "results" ? "Test results" : `Tests${tests.length ? ` (+${tests.length} yours)` : ""}`}
                </button>
              ))}
            </nav>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {bottom === "results" ? (
                <ResultsView result={result} error={error} running={running} />
              ) : (
                <TestsView
                  problemId={p.id}
                  className={p.className}
                  testSource={p.test}
                  tests={tests}
                  setTests={setTests}
                  onRunDraft={(c) => run(c)}
                  running={running}
                />
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function AnimationTab({ p, editorCode }: { p: Problem; editorCode: string }) {
  const [mode, setMode] = useState<"walkthrough" | "trace">(p.viz ? "walkthrough" : "trace");
  return (
    <div className="flex flex-col gap-3">
      {p.viz ? (
        <div className="flex w-fit gap-0.5 rounded-lg border border-line bg-panel p-0.5 text-sm">
          <button onClick={() => setMode("walkthrough")} className={`rounded-md px-3 py-1 ${mode === "walkthrough" ? "bg-accent/20 text-fg" : "text-muted hover:text-fg"}`}>Walkthrough</button>
          <button onClick={() => setMode("trace")} className={`rounded-md px-3 py-1 ${mode === "trace" ? "bg-accent/20 text-fg" : "text-muted hover:text-fg"}`}>Code trace</button>
        </div>
      ) : null}
      {mode === "walkthrough" && p.viz ? <Visualizer viz={p.viz} code={p.solution} /> : <TraceView id={p.id} editorCode={editorCode} />}
    </div>
  );
}

function SourceLine({ p }: { p: Problem }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
      <span>{p.platform}</span>
      <span>·</span>
      <span className="font-mono">{p.sourcePath}</span>
      {p.url ? (
        <a href={p.url} target="_blank" rel="noreferrer" className="ml-auto flex items-center gap-1 hover:text-fg">
          Open on {p.url.includes("leetcode") ? "LeetCode" : "the original site"} <ExternalLink size={12} />
        </a>
      ) : null}
    </div>
  );
}

function Description({ p }: { p: Problem }) {
  if (p.statementHtml) {
    return (
      <div className="flex flex-col gap-4">
        <SourceLine p={p} />
        <HtmlStatement html={p.statementHtml} />
      </div>
    );
  }
  if (!p.statement) {
    return (
      <Empty icon={<BookOpen size={28} />} title="Question text not written yet">
        The solution and tests are available. Look at the Solution tab for the method signature.
      </Empty>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <SourceLine p={p} />
      <Markdown>{p.statement}</Markdown>
      {p.examples.map((ex, i) => (
        <div key={i}>
          <div className="mb-1 text-sm font-semibold">Example {i + 1}</div>
          <div className="rounded-lg border border-line bg-panel px-3 py-2 font-mono text-[13px] leading-relaxed">
            <div><span className="text-muted">Input: </span>{ex.input}</div>
            <div><span className="text-muted">Output: </span>{ex.output}</div>
            {ex.explanation ? <div className="mt-1 font-sans text-sm text-muted">{ex.explanation}</div> : null}
          </div>
        </div>
      ))}
      {p.constraints.length ? (
        <div>
          <div className="mb-1 text-sm font-semibold">Constraints</div>
          <ul className="list-disc pl-5 font-mono text-[13px] text-muted">
            {p.constraints.map((c) => <li key={c}>{c}</li>)}
          </ul>
        </div>
      ) : null}
      {p.hints.length ? <Hints hints={p.hints} /> : null}
    </div>
  );
}

function Hints({ hints }: { hints: string[] }) {
  const [shown, setShown] = useState(0);
  return (
    <div className="flex flex-col gap-2">
      {hints.slice(0, shown).map((h, i) => (
        <div key={i} className="anim-pop rounded-lg border border-warn/40 bg-warn/5 px-3 py-2 text-sm">
          <span className="font-semibold text-warn">Hint {i + 1}: </span>{h}
        </div>
      ))}
      {shown < hints.length ? (
        <button onClick={() => setShown((s) => s + 1)} className="flex w-fit items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm text-muted hover:text-fg">
          <Lightbulb size={14} /> {shown === 0 ? "Show a hint" : "Another hint"}
        </button>
      ) : null}
    </div>
  );
}

function Approach({ p, onAnimate }: { p: Problem; onAnimate: () => void }) {
  if (!p.approach) {
    return <Empty icon={<Lightbulb size={28} />} title="Explanation not written yet">Check the Solution tab for the reference code.</Empty>;
  }
  return (
    <div className="flex flex-col gap-4">
      <Markdown>{p.approach}</Markdown>
      {p.complexity ? (
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-line bg-panel px-3 py-2">
            <div className="text-xs uppercase text-muted">Time</div>
            <div className="font-mono text-sm">{p.complexity.time}</div>
          </div>
          <div className="rounded-lg border border-line bg-panel px-3 py-2">
            <div className="text-xs uppercase text-muted">Space</div>
            <div className="font-mono text-sm">{p.complexity.space}</div>
          </div>
        </div>
      ) : null}
      {p.viz ? (
        <button onClick={onAnimate} className="flex w-fit items-center gap-2 rounded-lg bg-accent/15 px-4 py-2 text-sm text-accent hover:bg-accent/25">
          <Clapperboard size={15} /> Watch it step by step
        </button>
      ) : null}
    </div>
  );
}

function SolutionView({ p }: { p: Problem }) {
  const [reveal, setReveal] = useState(false);
  const [pick, setPick] = useState(0);
  if (!reveal) {
    return (
      <Empty icon={<EyeOff size={28} />} title="Try it yourself first">
        <p className="mb-3">The reference solution is hidden so you can attempt the question without spoilers.</p>
        <button onClick={() => setReveal(true)} className="mx-auto flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm text-fg hover:border-accent">
          <Eye size={14} /> Show solution
        </button>
      </Empty>
    );
  }
  return (
    <div className="flex h-full min-h-96 flex-col gap-2">
      <div className="text-xs text-muted">Reference solution from <span className="font-mono">{p.sourcePath}</span></div>
      {p.referenceBug ? (
        <div className="flex gap-2 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-sm">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warn" />
          <div><span className="font-semibold text-warn">Known issue in this reference solution: </span>{p.referenceBug}</div>
        </div>
      ) : null}
      {p.alternatives.length ? (
        <div className="flex gap-0.5 self-start rounded-lg border border-line bg-panel p-0.5 text-xs">
          {[{ file: "Solution 1" }, ...p.alternatives.map((a, i) => ({ file: `Solution ${i + 2}` }))].map((a, i) => (
            <button key={i} onClick={() => setPick(i)} className={`rounded-md px-2.5 py-1 ${pick === i ? "bg-accent/20 text-fg" : "text-muted hover:text-fg"}`}>{a.file}</button>
          ))}
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-line">
        <CodeEditor key={pick} value={pick === 0 ? p.solution : p.alternatives[pick - 1].code} readOnly />
      </div>
    </div>
  );
}
