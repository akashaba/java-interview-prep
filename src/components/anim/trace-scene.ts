import type { TraceStep, TraceValue } from "@/lib/java-runner-types";
import type { ArrayPanel, GridPanel, ListPanel, Panel, Tone, TreePanel } from "@/lib/types";
import type { Scene } from "./StepPlayer";

/*
 * Turns raw execution snapshots (one per executed line) into visual scenes:
 *  - arrays / strings / lists become cell rows; int variables used as `arr[i]` become pointers on them
 *  - 2-D arrays become grids; `grid[r][c]` marks the cell being looked at
 *  - linked nodes become chains, trees become SVG trees; node variables become pointers / highlights
 *  - maps, sets, stacks and queues get their own panels
 *  - everything else is a variables table; values that just changed are highlighted
 */

type Obj = Exclude<TraceValue, number | boolean | string | null>;
const isObj = (v: TraceValue): v is Obj => typeof v === "object" && v !== null;
const MAX_CELLS = 60;

export function repr(v: TraceValue, depth = 0): string {
  if (v === null) return "null";
  if (!isObj(v)) return String(v);
  switch (v.t) {
    case "str": return depth ? JSON.stringify(v.v) : v.v;
    case "chr": return depth ? `'${v.v}'` : v.v;
    case "arr":
    case "list": {
      const inner = v.v.slice(0, 12).map((x) => repr(x, depth + 1)).join(", ");
      return `[${inner}${v.len > 12 ? ", ..." : ""}]`;
    }
    case "set": return `{${v.v.slice(0, 12).map((x) => repr(x, depth + 1)).join(", ")}${v.v.length > 12 ? ", ..." : ""}}`;
    case "map": return `{${v.v.slice(0, 8).map(([k, x]) => `${repr(k, depth + 1)}=${repr(x, depth + 1)}`).join(", ")}${v.v.length > 8 ? ", ..." : ""}}`;
    case "nodes": return v.v.slice(0, 12).map((x) => repr(x, depth + 1)).join(" -> ") + (v.cycle >= 0 ? " -> (cycle)" : v.v.length > 12 ? " -> ..." : "");
    case "tree": return `${v.cls}(${repr(v.v[0] ?? null, depth + 1)})`;
    case "ref": return v.val !== undefined ? `${v.cls}(${repr(v.val, depth + 1)})` : v.cls;
    case "obj": return v.cls;
  }
}

/** Primitive-ish cell value. */
function cell(v: TraceValue): number | string | null {
  if (v === null || typeof v === "number" || typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "T" : "F";
  if (v.t === "chr" || v.t === "str") return v.v;
  return repr(v, 1);
}

/** Identifiers used as an index into `name` somewhere in the code: name[i], name.charAt(i), name.get(i). */
function indexUsers(code: string, name: string): Set<string> {
  const out = new Set<string>();
  const n = name.replace(/[$]/g, "\\$");
  const res = [
    new RegExp(`\\b${n}\\s*\\[\\s*([A-Za-z_]\\w*)`, "g"),
    new RegExp(`\\b${n}\\s*\\.\\s*(?:charAt|get|set|remove|codePointAt)\\s*\\(\\s*([A-Za-z_]\\w*)`, "g"),
  ];
  for (const re of res) for (const m of code.matchAll(re)) out.add(m[1]);
  return out;
}

/** (row, col) identifier pairs used as name[r][c]. */
function gridUsers(code: string, name: string): [string, string][] {
  const n = name.replace(/[$]/g, "\\$");
  const re = new RegExp(`\\b${n}\\s*\\[\\s*([A-Za-z_]\\w*)[^\\]\\[]*\\]\\s*\\[\\s*([A-Za-z_]\\w*)`, "g");
  const seen = new Set<string>();
  const out: [string, string][] = [];
  for (const m of code.matchAll(re)) {
    const k = m[1] + "," + m[2];
    if (!seen.has(k)) { seen.add(k); out.push([m[1], m[2]]); }
  }
  return out;
}

const WINDOWS: [string, string][] = [["left", "right"], ["l", "r"], ["lo", "hi"], ["low", "high"], ["start", "end"]];

function isGrid(v: Obj): boolean {
  return v.t === "arr" && v.v.length > 0 && v.v.every((r) => r === null || (isObj(r) && r.t === "arr"));
}

function sameValue(a: TraceValue | undefined, b: TraceValue | undefined) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function frameKey(s: TraceStep) {
  return `${s.depth}:${s.cls}.${s.method}`;
}

function changedIdx(cur: TraceValue[], prev: TraceValue | undefined): Set<number> {
  const out = new Set<number>();
  if (!prev || !isObj(prev) || !("v" in prev) || !Array.isArray(prev.v)) return out;
  const pv = prev.v as TraceValue[];
  if (pv.length !== cur.length && Math.abs(pv.length - cur.length) > 1) return out;
  cur.forEach((x, i) => { if (i < pv.length && !sameValue(x, pv[i])) out.add(i); if (i >= pv.length) out.add(i); });
  return out;
}

export function buildScenes(steps: TraceStep[], code: string): Scene[] {
  const lines = code.replace(/\r/g, "").split("\n");
  const idxCache = new Map<string, Set<string>>();
  const gridCache = new Map<string, [string, string][]>();
  const users = (n: string) => { let s = idxCache.get(n); if (!s) idxCache.set(n, (s = indexUsers(code, n))); return s; };
  const gusers = (n: string) => { let s = gridCache.get(n); if (!s) gridCache.set(n, (s = gridUsers(code, n))); return s; };

  // last snapshot seen for each frame, so "changed" compares within the same call
  const lastInFrame = new Map<string, TraceStep>();
  const scenes: Scene[] = [];

  steps.forEach((step, i) => {
    if (step.line > lines.length) return;
    // implicit constructors report the class header line; nothing happens there
    if (step.method === "<init>" && /^\s*(public\s+|final\s+)*class\b/.test(lines[step.line - 1] ?? "")) return;
    const fk = frameKey(step);
    const prevStep = i > 0 ? steps[i - 1] : undefined;
    const prev = lastInFrame.get(fk);
    lastInFrame.set(fk, step);
    const vars = step.vars;
    const names = Object.keys(vars);
    const ints = names.filter((n) => typeof vars[n] === "number" && Number.isInteger(vars[n]));

    const panels: Record<string, Panel> = {};
    const consumed = new Set<string>();
    const scalars: Record<string, string | number | boolean | null> = {};
    const scalarMarks: Record<string, Tone> = {};

    // ---- node structures: biggest first, so smaller ones nested inside become pointers
    type Struct = { name: string; v: Extract<Obj, { t: "nodes" | "tree" }> };
    const structs: Struct[] = names
      .filter((n) => { const v = vars[n]; return isObj(v) && (v.t === "nodes" || v.t === "tree"); })
      .map((n) => ({ name: n, v: vars[n] as Struct["v"] }))
      .sort((a, b) => b.v.ids.length - a.v.ids.length);
    const shown: { name: string; panel: ListPanel | TreePanel; ids: number[] }[] = [];
    const placePointer = (name: string, id: number): boolean => {
      for (const s of shown) {
        const at = s.ids.indexOf(id);
        if (at < 0) continue;
        if (s.panel.kind === "list") {
          s.panel.pointers = { ...(s.panel.pointers ?? {}), [name]: at };
        } else {
          s.panel.marks = { ...(s.panel.marks ?? {}), [at]: "active" };
          const prevLabel = s.panel.labels?.[at];
          s.panel.labels = { ...(s.panel.labels ?? {}), [at]: prevLabel ? `${prevLabel}, ${name}` : name };
        }
        return true;
      }
      return false;
    };
    for (const s of structs) {
      if (s.v.ids.length && placePointer(s.name, s.v.ids[0])) { consumed.add(s.name); continue; }
      const label = s.name;
      if (s.v.t === "nodes") {
        const panel: ListPanel = {
          kind: "list", label, values: s.v.v.map((x) => cell(x) ?? "null"), ids: s.v.ids,
          pointers: { [s.name]: 0 }, cycleTo: s.v.cycle >= 0 ? s.v.cycle : null,
        };
        panels[s.name] = panel;
        shown.push({ name: s.name, panel, ids: s.v.ids });
      } else {
        // mid-rewiring a node can hang under two parents; repeated ids get a suffix so keys stay unique
        const seen = new Map<number, number>();
        const keys = s.v.ids.map((id, k) => {
          if (s.v.v[k] === null) return `null-${k}`;
          const n = seen.get(id) ?? 0;
          seen.set(id, n + 1);
          return n ? `${id}#${n}` : id;
        });
        const panel: TreePanel = { kind: "tree", label, values: s.v.v.map(cell), ids: keys, labels: { 0: s.name }, marks: {} };
        panels[s.name] = panel;
        shown.push({ name: s.name, panel, ids: s.v.ids });
      }
      consumed.add(s.name);
    }
    // node references (a single node, e.g. `cur`, `node`) point into those structures
    for (const n of names) {
      const v = vars[n];
      if (isObj(v) && v.t === "ref" && placePointer(n, v.id)) consumed.add(n);
    }

    // ---- arrays, strings, collections
    for (const n of names) {
      if (consumed.has(n)) continue;
      const v = vars[n];
      const pv = prev?.vars[n];
      if (!isObj(v)) continue;

      if (v.t === "arr" && isGrid(v)) {
        const rows = v.v.slice(0, 20).map((r) => (r && isObj(r) && r.t === "arr" ? r.v.slice(0, 20).map(cell) : []));
        const marks: Record<string, Tone> = {};
        if (pv && isObj(pv) && pv.t === "arr") {
          rows.forEach((row, r) => {
            const prow = pv.v[r];
            row.forEach((x, c) => {
              if (prow && isObj(prow) && prow.t === "arr" && c < prow.v.length && !sameValue(prow.v[c], v.v[r] && isObj(v.v[r]) ? (v.v[r] as { v: TraceValue[] }).v[c] : undefined)) marks[`${r},${c}`] = "good";
            });
          });
        }
        for (const [rn, cn] of gusers(n)) {
          const r = vars[rn], c = vars[cn];
          if (typeof r === "number" && typeof c === "number" && r >= 0 && c >= 0 && r < rows.length && c < (rows[r]?.length ?? 0)) marks[`${r},${c}`] = "active";
        }
        const panel: GridPanel = { kind: "grid", label: n + (v.len > 20 ? ` (first 20 of ${v.len} rows)` : ""), values: rows, marks };
        panels[n] = panel;
        continue;
      }

      const seq: TraceValue[] | null =
        v.t === "arr" || v.t === "list" ? v.v : v.t === "str" && v.v.length <= MAX_CELLS ? [...v.v].map((ch) => ({ t: "chr" as const, v: ch })) : null;
      if (seq) {
        const len = v.t === "arr" || v.t === "list" ? v.len : seq.length;
        const kind = v.t === "list" ? v.kind : "";
        if (/Stack/.test(kind) || /Deque|Queue|LinkedList/.test(kind)) {
          const isStack = /Stack/.test(kind) || (/ArrayDeque|Deque/.test(kind) && /\.\s*(push|pop)\s*\(/.test(code) && new RegExp(`\\b${n}\\s*\\.\\s*(push|pop)\\b`).test(code));
          panels[n] = {
            kind: isStack ? "stack" : "queue",
            label: n + (/Priority/.test(kind) ? " (heap order)" : "") + (len > MAX_CELLS ? ` (${len} items)` : ""),
            values: seq.slice(0, MAX_CELLS).map((x) => cell(x) ?? "null"),
          };
          continue;
        }
        const changed = changedIdx(seq, pv && isObj(pv) && pv.t === "str" ? { t: "arr", len: pv.v.length, v: [...pv.v].map((ch) => ({ t: "chr" as const, v: ch })) } : pv);
        const marks: Record<string, Tone> = {};
        changed.forEach((k) => { marks[k] = "good"; });
        const pointers: Record<string, number | null> = {};
        for (const p of users(n)) {
          const val = vars[p];
          if (typeof val === "number" && Number.isInteger(val) && val >= -1 && val <= len) pointers[p] = val;
        }
        const panel: ArrayPanel = {
          kind: "array",
          label: n + (v.t === "str" ? " (string)" : "") + (len > seq.length ? ` (first ${seq.length} of ${len})` : ""),
          values: seq.slice(0, MAX_CELLS).map(cell),
          pointers, marks, showIndex: true,
        };
        for (const [a, b] of WINDOWS) {
          const l = pointers[a], r = pointers[b];
          if (typeof l === "number" && typeof r === "number" && l <= r && l >= 0) { panel.window = [l, Math.min(r, len - 1)]; break; }
        }
        for (const k of Object.keys(pointers)) {
          const at = pointers[k];
          if (typeof at === "number" && at >= 0 && at < len && !marks[at]) marks[at] = "active";
        }
        panels[n] = panel;
        continue;
      }

      if (v.t === "set") {
        const before = pv && isObj(pv) && pv.t === "set" ? new Set(pv.v.map((x) => repr(x, 1))) : null;
        const values = v.v.slice(0, MAX_CELLS).map((x) => repr(x, 1));
        const marks: Record<string, Tone> = {};
        if (before) values.forEach((x) => { if (!before.has(x)) marks[x] = "good"; });
        panels[n] = { kind: "set", label: n, values, marks };
        continue;
      }
      if (v.t === "map") {
        const before = pv && isObj(pv) && pv.t === "map" ? new Map(pv.v.map(([k, x]) => [repr(k, 1), repr(x, 1)])) : null;
        const entries = v.v.slice(0, 40).map(([k, x]) => [repr(k, 1), repr(x, 1)] as [string, string]);
        const marks: Record<string, Tone> = {};
        if (before) entries.forEach(([k, x]) => { if (before.get(k) !== x) marks[k] = "good"; });
        panels[n] = { kind: "map", label: n + (v.v.length > 40 ? ` (${v.v.length} entries)` : ""), entries, marks };
        continue;
      }
      if (v.t === "str") { scalars[n] = JSON.stringify(v.v.length > 80 ? v.v.slice(0, 80) + "..." : v.v); }
      else scalars[n] = repr(v);
      if (pv !== undefined && !sameValue(v, pv)) scalarMarks[n] = "active";
    }

    // ---- plain values
    for (const n of names) {
      if (consumed.has(n) || n in panels || n in scalars) continue;
      const v = vars[n];
      if (isObj(v)) { scalars[n] = repr(v); continue; }
      scalars[n] = typeof v === "string" ? JSON.stringify(v) : v;
      if (prev && n in prev.vars && !sameValue(v, prev.vars[n])) scalarMarks[n] = "active";
      else if (prev && !(n in prev.vars)) scalarMarks[n] = "good";
    }
    if (Object.keys(scalars).length) panels["__vars"] = { kind: "vars", label: "Variables", values: scalars, marks: scalarMarks };

    // ---- explanation
    const src = (lines[step.line - 1] ?? "").trim();
    const parts: string[] = [];
    if (prevStep && step.depth > prevStep.depth) parts.push(`Calls ${step.method}()${describeArgs(step, ints)}.`);
    else if (prevStep && step.depth < prevStep.depth) parts.push(`Returns from ${prevStep.method}() back to ${step.method}().`);
    parts.push(`Line ${step.line}: ${src}`);
    if (prev) {
      const changes = names
        .filter((n) => n in prev.vars && !sameValue(vars[n], prev.vars[n]) && !isObj(vars[n]))
        .slice(0, 5)
        .map((n) => `${n}: ${repr(prev.vars[n])} -> ${repr(vars[n])}`);
      const grown = names.filter((n) => isObj(vars[n]) && n in prev.vars && !sameValue(vars[n], prev.vars[n])).slice(0, 3);
      if (changes.length) parts.push(`Changed: ${changes.join(", ")}`);
      if (grown.length) parts.push(`Updated: ${grown.join(", ")}`);
      const fresh = names.filter((n) => !(n in prev.vars)).slice(0, 4);
      if (fresh.length) parts.push(`New: ${fresh.map((n) => `${n} = ${repr(vars[n])}`).join(", ")}`);
    }

    scenes.push({
      msg: parts.join("\n"),
      line: step.line,
      context: `in ${step.method}()${step.depth > 1 ? `, call depth ${step.depth}` : ""}`,
      panels,
    });
  });
  return scenes;
}

function describeArgs(step: TraceStep, ints: string[]) {
  const shown = ints.slice(0, 4).map((n) => `${n} = ${step.vars[n]}`);
  return shown.length ? ` with ${shown.join(", ")}` : "";
}
