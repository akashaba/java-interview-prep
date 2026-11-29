"use client";
import { useMemo } from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import type {
  ArrayPanel, GridPanel, ListPanel, MapPanel, Panel, SetPanel, StackPanel, TextPanel, Tone, TreePanel, VarsPanel,
} from "@/lib/types";

/*
 * Visual building blocks shared by hand-made walkthroughs and generated code traces.
 * Every element is keyed by a stable identity so Framer Motion animates it between
 * snapshots (moving, recolouring, entering, leaving) instead of re-mounting it.
 */

export const TONE_STYLE: Record<Tone, { bg: string; border: string; text: string }> = {
  active: { bg: "rgba(79,157,255,0.22)", border: "#4f9dff", text: "#ffffff" },
  good: { bg: "rgba(63,185,80,0.22)", border: "#3fb950", text: "#ffffff" },
  bad: { bg: "rgba(248,81,73,0.22)", border: "#f85149", text: "#ffffff" },
  done: { bg: "rgba(124,92,255,0.16)", border: "rgba(124,92,255,0.6)", text: "#e6edf3" },
  muted: { bg: "rgba(0,0,0,0)", border: "#2a3441", text: "rgba(139,152,168,0.6)" },
};
const BASE = { bg: "#1c2430", border: "#2a3441", text: "#e6edf3" };
const POINTER_COLORS = ["#4f9dff", "#f0883e", "#3fb950", "#db61a2", "#d29922", "#a371f7", "#39c5cf"];
const spring = { type: "spring" as const, stiffness: 420, damping: 34 };

const tone = (t?: Tone) => (t ? TONE_STYLE[t] : BASE);
export const show = (v: unknown) => (v === null || v === undefined ? "null" : String(v));

function Label({ text }: { text?: string }) {
  return text ? <div className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">{text}</div> : null;
}

/** A cell that tweens its colours and pops when its value changes. */
function Cell({ value, t, className = "h-11 min-w-11", round }: { value: unknown; t?: Tone; className?: string; round?: boolean }) {
  const s = tone(t);
  return (
    <motion.div
      layout
      animate={{ backgroundColor: s.bg, borderColor: s.border, color: s.text }}
      transition={{ duration: 0.25 }}
      className={`relative flex items-center justify-center overflow-hidden border px-1 font-mono text-sm ${round ? "rounded-full" : "rounded-md"} ${className}`}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={show(value)}
          initial={{ y: -10, opacity: 0, scale: 0.8 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 10, opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="whitespace-nowrap"
        >
          {show(value)}
        </motion.span>
      </AnimatePresence>
    </motion.div>
  );
}

export function PanelView({ name, panel }: { name: string; panel: Panel }) {
  const label = panel.label ?? name;
  switch (panel.kind) {
    case "array": return <ArrayView id={name} p={panel} label={label} />;
    case "grid": return <GridView p={panel} label={label} />;
    case "map": return <MapView p={panel} label={label} />;
    case "set": return <SetView p={panel} label={label} />;
    case "stack":
    case "queue": return <StackView p={panel} label={label} />;
    case "list": return <ListView id={name} p={panel} label={label} />;
    case "tree": return <TreeView p={panel} label={label} />;
    case "vars": return <VarsView p={panel} label={label} />;
    case "text": return <TextView p={panel} label={label} />;
    default: return null;
  }
}

function pointerColor(names: string[], n: string) {
  return POINTER_COLORS[Math.max(0, names.indexOf(n)) % POINTER_COLORS.length];
}

function ArrayView({ id, p, label }: { id: string; p: ArrayPanel; label: string }) {
  const names = Object.keys(p.pointers ?? {});
  const ptrs = Object.entries(p.pointers ?? {}).filter(([, v]) => v !== null && v !== undefined) as [string, number][];
  const byIdx = new Map<number, string[]>();
  ptrs.forEach(([n, idx]) => byIdx.set(idx, [...(byIdx.get(idx) ?? []), n]));
  const w = p.window;
  const outside = ptrs.filter(([, idx]) => idx < 0 || idx >= p.values.length);
  return (
    <div>
      <Label text={label} />
      <LayoutGroup id={`arr-${id}`}>
        <div className="overflow-x-auto pb-1">
          <div className="relative inline-flex gap-1">
            {w ? (
              <motion.div
                layout
                transition={spring}
                className="pointer-events-none absolute -top-1 rounded-lg border-2 border-warn/70 bg-warn/5"
                animate={{ left: `calc(${w[0]} * 3rem - 4px)`, width: `calc(${w[1] - w[0] + 1} * 3rem - 0.25rem + 8px)` }}
                style={{ height: "calc(2.75rem + 8px)" }}
              />
            ) : null}
            {p.values.map((v, idx) => (
              <div key={idx} className="flex w-11 flex-col items-center">
                <Cell value={v} t={p.marks?.[idx] as Tone | undefined} />
                {p.showIndex !== false ? <div className="mt-0.5 font-mono text-[10px] text-muted">{idx}</div> : null}
                <div className="flex min-h-4 flex-col items-center">
                  {(byIdx.get(idx) ?? []).map((n) => (
                    <motion.span
                      key={n}
                      layoutId={`ptr-${id}-${n}`}
                      transition={spring}
                      className="font-mono text-[11px] font-semibold leading-tight"
                      style={{ color: pointerColor(names, n) }}
                    >
                      ^{n}
                    </motion.span>
                  ))}
                </div>
              </div>
            ))}
            {p.values.length === 0 ? <div className="font-mono text-sm text-muted">[ ] empty</div> : null}
          </div>
        </div>
      </LayoutGroup>
      {outside.length ? (
        <div className="mt-1 font-mono text-[11px] text-muted">{outside.map(([n, idx]) => `${n} = ${idx} (outside the array)`).join(", ")}</div>
      ) : null}
    </div>
  );
}

function GridView({ p, label }: { p: GridPanel; label: string }) {
  return (
    <div>
      <Label text={label} />
      <div className="overflow-x-auto">
        <table className="border-separate border-spacing-1">
          {p.colLabels ? (
            <thead>
              <tr>
                {p.rowLabels ? <th /> : null}
                {p.colLabels.map((c, i) => <th key={i} className="px-1 font-mono text-[11px] font-normal text-muted">{c}</th>)}
              </tr>
            </thead>
          ) : null}
          <tbody>
            {p.values.map((row, r) => (
              <tr key={r}>
                {p.rowLabels ? <td className="pr-1 text-right font-mono text-[11px] text-muted">{p.rowLabels[r]}</td> : null}
                {row.map((v, c) => (
                  <td key={c}>
                    <Cell value={v} t={p.marks?.[`${r},${c}`]} className="h-9 min-w-9 text-xs" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MapView({ p, label }: { p: MapPanel; label: string }) {
  return (
    <div>
      <Label text={label} />
      <motion.div layout className="flex flex-wrap gap-1.5">
        {p.entries.length === 0 ? <span className="font-mono text-sm text-muted">{"{ } empty"}</span> : null}
        <AnimatePresence initial={false}>
          {p.entries.map(([k, v]) => {
            const s = tone(p.marks?.[String(k)]);
            return (
              <motion.div
                key={String(k)}
                layout
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1, backgroundColor: s.bg, borderColor: s.border, color: s.text }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={{ duration: 0.25 }}
                className="flex overflow-hidden rounded-md border font-mono text-xs"
              >
                <span className="border-r border-line/70 px-2 py-1">{show(k)}</span>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={show(v)} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 0.9, y: 0 }} exit={{ opacity: 0 }} className="px-2 py-1">
                    {show(v)}
                  </motion.span>
                </AnimatePresence>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

function SetView({ p, label }: { p: SetPanel; label: string }) {
  return (
    <div>
      <Label text={label} />
      <motion.div layout className="flex flex-wrap gap-1.5">
        {p.values.length === 0 ? <span className="font-mono text-sm text-muted">{"{ } empty"}</span> : null}
        <AnimatePresence initial={false}>
          {p.values.map((v) => {
            const s = tone(p.marks?.[String(v)]);
            return (
              <motion.div
                key={String(v)}
                layout
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1, backgroundColor: s.bg, borderColor: s.border, color: s.text }}
                exit={{ opacity: 0, scale: 0.5 }}
                className="rounded-full border px-2.5 py-1 font-mono text-xs"
              >
                {show(v)}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

function StackView({ p, label }: { p: StackPanel; label: string }) {
  const isStack = p.kind === "stack";
  // Key items by position-from-bottom so pushes/pops animate at the right end.
  const items = p.values.map((v, i) => ({ v, i }));
  const ordered = isStack ? [...items].reverse() : items;
  return (
    <div>
      <Label text={`${label} (${isStack ? "top first" : "front on the left"})`} />
      <motion.div layout className={isStack ? "inline-flex flex-col gap-1" : "flex flex-wrap items-center gap-1"}>
        {items.length === 0 ? <span className="font-mono text-sm text-muted">empty</span> : null}
        <AnimatePresence initial={false} mode="popLayout">
          {ordered.map(({ v, i }) => {
            const s = tone(p.marks?.[i]);
            return (
              <motion.div
                key={`${i}:${show(v)}`}
                layout
                initial={{ opacity: 0, [isStack ? "y" : "x"]: isStack ? -16 : 16 }}
                animate={{ opacity: 1, x: 0, y: 0, backgroundColor: s.bg, borderColor: s.border, color: s.text }}
                exit={{ opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.25 }}
                className="flex h-9 min-w-14 items-center justify-center rounded-md border px-3 font-mono text-sm"
              >
                {show(v)}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

function ListView({ id, p, label }: { id: string; p: ListPanel; label: string }) {
  const names = Object.keys(p.pointers ?? {});
  const ptrs = Object.entries(p.pointers ?? {}).filter(([, v]) => v !== null && v !== undefined) as [string, number][];
  return (
    <div>
      <Label text={label} />
      <LayoutGroup id={`list-${id}`}>
        <div className="overflow-x-auto pb-1">
          <motion.div layout className="inline-flex items-start">
            <AnimatePresence initial={false}>
              {p.values.map((v, idx) => {
                const key = p.ids?.[idx] ?? `${idx}`;
                return (
                  <motion.div
                    key={String(key)}
                    layout
                    initial={{ opacity: 0, y: -12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.6 }}
                    transition={spring}
                    className="flex items-start"
                  >
                    <div className="flex flex-col items-center">
                      <Cell value={v} t={p.marks?.[idx]} className="h-10 min-w-10" round />
                      <div className="flex min-h-4 flex-col items-center">
                        {ptrs.filter(([, i2]) => i2 === idx).map(([n]) => (
                          <motion.span key={n} layoutId={`lptr-${id}-${n}`} transition={spring} className="font-mono text-[11px] font-semibold" style={{ color: pointerColor(names, n) }}>
                            ^{n}
                          </motion.span>
                        ))}
                      </div>
                    </div>
                    <span className="mx-1 mt-2.5 font-mono text-muted">{"->"}</span>
                  </motion.div>
                );
              })}
            </AnimatePresence>
            <span className="mt-2.5 font-mono text-xs text-muted">
              {p.cycleTo !== null && p.cycleTo !== undefined ? `(back to node ${p.cycleTo})` : "null"}
            </span>
          </motion.div>
        </div>
      </LayoutGroup>
    </div>
  );
}

function TreeView({ p, label }: { p: TreePanel; label: string }) {
  const layout = useMemo(() => {
    type N = { idx: number; key: string; val: string | number; depth: number; left?: N; right?: N; x?: number };
    const vals = p.values;
    if (!vals.length || vals[0] === null) return null;
    const mk = (i: number, depth: number): N => ({ idx: i, key: String(p.ids?.[i] ?? i), val: vals[i] as string | number, depth });
    const root = mk(0, 0);
    const q: N[] = [root];
    let i = 1;
    while (q.length && i < vals.length) {
      const n = q.shift()!;
      if (i < vals.length && vals[i] !== null) { n.left = mk(i, n.depth + 1); q.push(n.left); }
      i++;
      if (i < vals.length && vals[i] !== null) { n.right = mk(i, n.depth + 1); q.push(n.right); }
      i++;
    }
    let x = 0, maxD = 0;
    const all: N[] = [];
    const walk = (n?: N) => { if (!n) return; walk(n.left); n.x = x++; maxD = Math.max(maxD, n.depth); all.push(n); walk(n.right); };
    walk(root);
    return { all, width: x, depth: maxD };
  }, [p.values, p.ids]);
  if (!layout) return <div><Label text={label} /><span className="font-mono text-sm text-muted">empty tree</span></div>;
  const DX = 44, DY = 58, R = 16;
  const W = Math.max(1, layout.width) * DX + 20, H = (layout.depth + 1) * DY + 22;
  const pos = (n: { x?: number; depth: number }) => ({ cx: (n.x ?? 0) * DX + DX / 2 + 10, cy: n.depth * DY + R + 8 });
  const edges = layout.all.flatMap((n) => [n.left, n.right].filter(Boolean).map((c) => ({ from: n, to: c! })));
  return (
    <div>
      <Label text={label} />
      <div className="overflow-x-auto">
        <motion.svg animate={{ width: W, height: H }} width={W} height={H}>
          <AnimatePresence initial={false}>
            {edges.map(({ from, to }) => {
              const a = pos(from), b = pos(to);
              return (
                <motion.line
                  key={`${from.key}-${to.key}`}
                  initial={{ opacity: 0 }}
                  animate={{ x1: a.cx, y1: a.cy, x2: b.cx, y2: b.cy, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={spring}
                  stroke="#3a4656"
                  strokeWidth={1.5}
                />
              );
            })}
          </AnimatePresence>
          <AnimatePresence initial={false}>
            {layout.all.map((n) => {
              const { cx, cy } = pos(n);
              const t = p.marks?.[n.idx] as Tone | undefined;
              const s = tone(t);
              const lbl = p.labels?.[n.idx];
              return (
                <motion.g key={n.key} initial={{ opacity: 0, x: cx, y: cy }} animate={{ opacity: 1, x: cx, y: cy }} exit={{ opacity: 0 }} transition={spring}>
                  <motion.circle r={R} animate={{ fill: t ? s.bg : "#1c2430", stroke: t ? s.border : "#3a4656" }} strokeWidth={t ? 2 : 1.5} />
                  <text y={4} textAnchor="middle" fontSize={12} fontFamily="var(--font-geist-mono)" fill="#e6edf3">{show(n.val)}</text>
                  {lbl ? <text y={R + 13} textAnchor="middle" fontSize={10} fontWeight={600} fontFamily="var(--font-geist-mono)" fill="#4f9dff">{lbl}</text> : null}
                </motion.g>
              );
            })}
          </AnimatePresence>
        </motion.svg>
      </div>
    </div>
  );
}

function VarsView({ p, label }: { p: VarsPanel; label: string }) {
  return (
    <div>
      <Label text={label} />
      <motion.div layout className="flex flex-wrap gap-1.5">
        <AnimatePresence initial={false}>
          {Object.entries(p.values).map(([k, v]) => {
            const s = tone(p.marks?.[k]);
            return (
              <motion.div
                key={k}
                layout
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1, backgroundColor: s.bg, borderColor: s.border }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.22 }}
                className="flex items-center rounded-md border px-2.5 py-1 font-mono text-xs"
              >
                <span className="text-muted">{k} = </span>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={show(v)} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="ml-1 font-semibold">
                    {show(v)}
                  </motion.span>
                </AnimatePresence>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

function TextView({ p, label }: { p: TextPanel; label: string }) {
  return (
    <div>
      <Label text={label} />
      <pre className="whitespace-pre-wrap rounded-md border border-line bg-panel-2 px-3 py-2 font-mono text-sm">{p.value}</pre>
    </div>
  );
}
