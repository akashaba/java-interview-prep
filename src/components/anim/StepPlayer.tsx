"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import type { Panel } from "@/lib/types";
import { PanelView } from "./panels";

/** One resolved snapshot: the full visual state, an explanation, and the code line it belongs to. */
export interface Scene {
  msg: string;
  line?: number;
  /** small caption above the explanation, e.g. "in dfs(), call depth 3" */
  context?: string;
  panels: Record<string, Panel>;
}

/** Drives a `currentStep` index: play/pause, step, scrub and speed. */
export function useStepPlayer(count: number) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const last = Math.max(0, count - 1);
  const isPlaying = playing && step < last;

  useEffect(() => {
    if (!isPlaying) return;
    const t = setTimeout(() => setStep((s) => Math.min(last, s + 1)), 1200 / speed);
    return () => clearTimeout(t);
  }, [isPlaying, step, last, speed]);

  const go = useCallback((s: number) => { setStep(Math.max(0, Math.min(last, s))); }, [last]);
  const toggle = useCallback(() => {
    if (step >= last) { setStep(0); setPlaying(true); } else setPlaying(!isPlaying);
  }, [step, last, isPlaying]);

  return { step: Math.min(step, last), last, isPlaying, speed, setSpeed, go, toggle, pause: () => setPlaying(false) };
}

export default function StepPlayer({
  scenes,
  code,
  input,
  footer,
}: {
  scenes: Scene[];
  /** source to show next to the visuals; lines are highlighted from scene.line */
  code?: string;
  input?: string;
  footer?: React.ReactNode;
}) {
  const p = useStepPlayer(scenes.length);
  const scene = scenes[p.step];
  const box = useRef<HTMLDivElement>(null);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { p.pause(); p.go(p.step + 1); e.preventDefault(); }
    if (e.key === "ArrowLeft") { p.pause(); p.go(p.step - 1); e.preventDefault(); }
    if (e.key === " ") { p.toggle(); e.preventDefault(); }
  };

  if (!scene) return null;
  const panels = Object.entries(scene.panels);

  return (
    <div ref={box} tabIndex={0} onKeyDown={onKey} className="flex flex-col gap-3 outline-none">
      {input ? (
        <div className="rounded-lg border border-line bg-panel-2/60 px-3 py-2 font-mono text-xs text-muted">
          <span className="text-fg/80">Input:</span> {input}
        </div>
      ) : null}

      {code ? <CodePanel code={code} line={scene.line} /> : null}

      <div className="flex min-h-40 flex-col gap-5 rounded-xl border border-line bg-panel p-3 sm:p-4">
        {panels.length ? panels.map(([key, panel]) => <PanelView key={key} name={key} panel={panel} />) : (
          <div className="text-sm text-muted">No variables yet.</div>
        )}
      </div>

      <motion.div
        key={p.step}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="min-h-16 rounded-lg border-l-4 border-accent bg-accent/5 px-4 py-3 text-sm leading-relaxed"
      >
        <div className="mb-1 flex flex-wrap items-center gap-x-3 text-xs font-semibold uppercase tracking-wide text-accent">
          <span>Step {p.step + 1} of {scenes.length}</span>
          {scene.context ? <span className="font-normal normal-case text-muted">{scene.context}</span> : null}
        </div>
        <span className="whitespace-pre-line">{scene.msg}</span>
      </motion.div>

      {/* sticky so the controls stay reachable while scrolling on a phone */}
      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-2 border-t border-line/60 bg-bg/95 px-1 py-2 backdrop-blur max-sm:-mx-3 max-sm:px-3">
        <Ctl label="First step" onClick={() => { p.pause(); p.go(0); }}><ChevronFirst size={16} /></Ctl>
        <Ctl label="Previous step" onClick={() => { p.pause(); p.go(p.step - 1); }}><ChevronLeft size={16} /></Ctl>
        <button onClick={p.toggle} className="flex items-center gap-1.5 rounded-lg bg-accent px-4 py-1.5 text-sm font-medium text-white hover:bg-accent/85">
          {p.isPlaying ? <Pause size={15} /> : p.step >= p.last ? <RotateCcw size={15} /> : <Play size={15} />}
          {p.isPlaying ? "Pause" : p.step >= p.last ? "Replay" : "Play"}
        </button>
        <Ctl label="Next step" onClick={() => { p.pause(); p.go(p.step + 1); }}><ChevronRight size={16} /></Ctl>
        <Ctl label="Last step" onClick={() => { p.pause(); p.go(p.last); }}><ChevronLast size={16} /></Ctl>
        <input
          type="range" min={0} max={p.last} value={p.step}
          onChange={(e) => { p.pause(); p.go(Number(e.target.value)); }}
          className="min-w-24 flex-1 accent-[var(--accent)] max-sm:order-last max-sm:basis-full sm:mx-2"
          aria-label="Step"
        />
        <select value={p.speed} onChange={(e) => p.setSpeed(Number(e.target.value))} className="rounded-md border border-line bg-panel px-2 py-1 text-xs" aria-label="Speed">
          {[0.5, 1, 1.5, 2, 3, 5].map((s) => <option key={s} value={s}>{s}x</option>)}
        </select>
      </div>
      <p className="text-xs text-muted max-sm:hidden">Click the animation, then use the arrow keys to step and space to play.</p>
      {footer}
    </div>
  );
}

function Ctl({ children, onClick, label }: { children: React.ReactNode; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} className="rounded-lg border border-line bg-panel p-1.5 text-muted hover:text-fg">
      {children}
    </button>
  );
}

const KEYWORDS = /\b(public|private|protected|static|final|class|interface|new|return|if|else|for|while|do|break|continue|int|long|double|float|boolean|char|void|String|true|false|null|this|var|switch|case|default|try|catch|throw|import|package|extends|implements)\b/g;

function highlight(line: string) {
  // Tiny highlighter: comments, strings, keywords, numbers.
  const parts: { text: string; cls?: string }[] = [];
  const re = /(\/\/.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\b(\d+)\b|([A-Za-z_]\w*)/g;
  let last = 0, m;
  while ((m = re.exec(line))) {
    if (m.index > last) parts.push({ text: line.slice(last, m.index) });
    if (m[1]) parts.push({ text: m[1], cls: "text-[#8b98a8] italic" });
    else if (m[2]) parts.push({ text: m[2], cls: "text-[#a5d6ff]" });
    else if (m[3]) parts.push({ text: m[3], cls: "text-[#79c0ff]" });
    else if (m[4]) parts.push({ text: m[4], cls: KEYWORDS.test(m[4]) ? "text-[#ff7b72]" : undefined });
    KEYWORDS.lastIndex = 0;
    last = re.lastIndex;
  }
  if (last < line.length) parts.push({ text: line.slice(last) });
  return parts;
}

/** Read-only code view; a highlight bar slides to the active line and keeps it in view. */
export function CodePanel({ code, line }: { code: string; line?: number }) {
  const lines = useMemo(() => code.replace(/\r/g, "").split("\n"), [code]);
  const scroller = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    if (!line) return;
    const el = lineRefs.current[line - 1];
    const box = scroller.current;
    if (el && box) {
      const top = el.offsetTop - box.clientHeight / 2 + el.clientHeight / 2;
      box.scrollTo({ top, behavior: "smooth" });
    }
  }, [line]);
  return (
    <div ref={scroller} className="relative max-h-48 overflow-auto sm:max-h-72 rounded-xl border border-line bg-[#0b0f14] py-2 font-mono text-[12.5px] leading-6">
      {lines.map((text, i) => (
        <div key={i} ref={(el) => { lineRefs.current[i] = el; }} className="relative flex">
          {line === i + 1 ? (
            <motion.div layoutId="code-line" transition={{ type: "spring", stiffness: 500, damping: 40 }} className="absolute inset-0 border-l-2 border-accent bg-accent/15" />
          ) : null}
          <span className="relative w-10 shrink-0 select-none pr-3 text-right text-[#4b5563]">{i + 1}</span>
          <span className="relative whitespace-pre pr-4 text-[#e6edf3]">
            {highlight(text).map((part, k) => <span key={k} className={part.cls}>{part.text}</span>)}
          </span>
        </div>
      ))}
    </div>
  );
}
