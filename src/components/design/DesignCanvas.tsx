"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background, ConnectionMode, Controls, Handle, MarkerType, MiniMap, NodeResizer, Position, ReactFlow, ReactFlowProvider,
  addEdge, applyEdgeChanges, applyNodeChanges, useReactFlow,
  type Connection, type Edge, type EdgeChange, type Node, type NodeChange, type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { MousePointerClick, Trash2 } from "lucide-react";
import type { DiagramEdge, DiagramNode, DesignWork } from "@/lib/types";
import { PARTS, PART_BY_KIND, PART_GROUPS } from "./palette";

type Diagram = DesignWork["diagram"];
type PartData = { kind: string; label: string; note?: string };
type PartNode = Node<PartData, "part" | "note">;
type FlowEdge = Edge<{ dashed?: boolean }>;

const DND_TYPE = "application/x-design-part";
const newId = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const edgeStyle = (dashed?: boolean) => (dashed ? { strokeDasharray: "6 4" } : undefined);
const EDGE_DEFAULTS = { type: "smoothstep", markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 } } as const;

function toFlow(d: Diagram): { nodes: PartNode[]; edges: FlowEdge[] } {
  return {
    nodes: d.nodes.map((n) => ({
      id: n.id,
      type: n.kind === "note" ? "note" : "part",
      position: { x: n.x, y: n.y },
      data: { kind: n.kind, label: n.label, note: n.note },
      ...(n.kind === "note" ? { style: { width: n.w ?? 180, height: n.h ?? 110 } } : {}),
    })),
    edges: d.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? null,
      targetHandle: e.targetHandle ?? null,
      label: e.label,
      data: { dashed: e.dashed },
      style: edgeStyle(e.dashed),
      ...EDGE_DEFAULTS,
    })),
  };
}

function toDiagram(nodes: PartNode[], edges: FlowEdge[]): Diagram {
  return {
    nodes: nodes.map((n): DiagramNode => {
      const out: DiagramNode = { id: n.id, kind: n.data.kind, label: n.data.label, x: Math.round(n.position.x), y: Math.round(n.position.y) };
      if (n.data.note) out.note = n.data.note;
      if (n.type === "note") {
        out.w = Math.round(n.measured?.width ?? (Number(n.style?.width) || 180));
        out.h = Math.round(n.measured?.height ?? (Number(n.style?.height) || 110));
      }
      return out;
    }),
    edges: edges.map((e): DiagramEdge => {
      const out: DiagramEdge = { id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle ?? null, targetHandle: e.targetHandle ?? null };
      if (typeof e.label === "string" && e.label) out.label = e.label;
      if (e.data?.dashed) out.dashed = true;
      return out;
    }),
  };
}

const SIDES = [
  { id: "t", pos: Position.Top },
  { id: "r", pos: Position.Right },
  { id: "b", pos: Position.Bottom },
  { id: "l", pos: Position.Left },
];

function PartNodeView({ data, selected }: NodeProps<PartNode>) {
  const def = PART_BY_KIND.get(data.kind) ?? PART_BY_KIND.get("service")!;
  const Icon = def.icon;
  return (
    <div
      className="min-w-[132px] max-w-[220px] rounded-lg border bg-panel px-3 py-2 shadow-md"
      style={{ borderColor: selected ? "var(--accent)" : `${def.color}99`, boxShadow: selected ? "0 0 0 1px var(--accent)" : undefined }}
    >
      {SIDES.map((s) => <Handle key={s.id} id={s.id} type="source" position={s.pos} />)}
      <div className="flex items-center gap-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md" style={{ background: `${def.color}22`, color: def.color }}>
          <Icon size={16} />
        </span>
        <span className="text-[13px] font-medium leading-tight text-fg">{data.label}</span>
      </div>
      {data.note ? <div className="mt-1 whitespace-pre-wrap text-[11px] leading-snug text-muted">{data.note}</div> : null}
    </div>
  );
}

function NoteNodeView({ data, selected }: NodeProps<PartNode>) {
  return (
    <div className="h-full w-full overflow-hidden rounded-md border border-[#e3b34166] bg-[#e3b3411a] p-2 text-[12px] leading-snug text-fg">
      <NodeResizer isVisible={selected} minWidth={110} minHeight={60} lineStyle={{ borderColor: "var(--accent)" }} handleStyle={{ width: 8, height: 8 }} />
      {SIDES.map((s) => <Handle key={s.id} id={s.id} type="source" position={s.pos} />)}
      <div className="whitespace-pre-wrap">{data.label || <span className="text-muted">Empty note</span>}</div>
    </div>
  );
}

const NODE_TYPES = { part: PartNodeView, note: NoteNodeView };

export default function DesignCanvas(props: { value: Diagram; onChange: (d: Diagram) => void }) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}

function Canvas({ value, onChange }: { value: Diagram; onChange: (d: Diagram) => void }) {
  // The canvas owns its state after mounting; the parent remounts it to load a different diagram.
  const initial = useMemo(() => toFlow(value), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [nodes, setNodes] = useState<PartNode[]>(initial.nodes);
  const [edges, setEdges] = useState<FlowEdge[]>(initial.edges);
  const { screenToFlowPosition, fitView } = useReactFlow();
  const wrap = useRef<HTMLDivElement>(null);

  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
  useEffect(() => { onChangeRef.current(toDiagram(nodes, edges)); }, [nodes, edges]);

  // On phones the canvas mounts while its pane is hidden (zero size), so fit the view once it gets a size.
  const nodeCount = useRef(nodes.length);
  useEffect(() => { nodeCount.current = nodes.length; }, [nodes.length]);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    let wasHidden = el.clientWidth === 0;
    const ro = new ResizeObserver(() => {
      const hidden = el.clientWidth === 0;
      if (wasHidden && !hidden && nodeCount.current) requestAnimationFrame(() => fitView({ padding: 0.2, maxZoom: 1.1 }));
      wasHidden = hidden;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitView]);

  const onNodesChange = useCallback((c: NodeChange<PartNode>[]) => setNodes((ns) => applyNodeChanges(c, ns)), []);
  const onEdgesChange = useCallback((c: EdgeChange<FlowEdge>[]) => setEdges((es) => applyEdgeChanges(c, es)), []);
  const onConnect = useCallback(
    (c: Connection) => setEdges((es) => (c.source === c.target ? es : addEdge({ ...c, id: newId("e"), data: {}, ...EDGE_DEFAULTS }, es))),
    [],
  );

  const addPart = useCallback((kind: string, at?: { x: number; y: number }) => {
    const def = PART_BY_KIND.get(kind);
    if (!def) return;
    const r = wrap.current?.getBoundingClientRect();
    const centre = screenToFlowPosition(r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: 300, y: 200 });
    const want = at ?? centre;
    setNodes((ns) => {
      // Clicked parts start at the centre and step to the nearest free spot so they never stack.
      let p = { x: Math.round(want.x - 66), y: Math.round(want.y - 20) };
      if (!at) {
        const busy = (q: { x: number; y: number }) => ns.some((n) => Math.abs(n.position.x - q.x) < 170 && Math.abs(n.position.y - q.y) < 75);
        const steps = [{ x: 0, y: 0 }];
        for (let ring = 1; ring <= 6; ring++)
          for (let dx = -ring; dx <= ring; dx++)
            for (let dy = -ring; dy <= ring; dy++)
              if (Math.max(Math.abs(dx), Math.abs(dy)) === ring) steps.push({ x: dx * 180, y: dy * 85 });
        p = steps.map((s) => ({ x: p.x + s.x, y: p.y + s.y })).find((q) => !busy(q)) ?? p;
      }
      const node: PartNode = {
        id: newId(kind),
        type: kind === "note" ? "note" : "part",
        position: p,
        data: { kind, label: kind === "note" ? "" : def.label },
        selected: true,
        ...(kind === "note" ? { style: { width: 180, height: 110 } } : {}),
      };
      return [...ns.map((n) => ({ ...n, selected: false })), node];
    });
    setEdges((es) => es.map((e) => ({ ...e, selected: false })));
  }, [screenToFlowPosition]);

  const onDrop = (e: React.DragEvent) => {
    const kind = e.dataTransfer.getData(DND_TYPE);
    if (!kind) return;
    e.preventDefault();
    addPart(kind, screenToFlowPosition({ x: e.clientX, y: e.clientY }));
  };

  const selNodes = nodes.filter((n) => n.selected);
  const selEdges = edges.filter((e) => e.selected);
  const selNode = selNodes.length === 1 && !selEdges.length ? selNodes[0] : null;
  const selEdge = selEdges.length === 1 && !selNodes.length ? selEdges[0] : null;

  const patchNode = (id: string, data: Partial<PartData>) => setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...data } } : n)));
  const patchEdge = (id: string, patch: { label?: string; dashed?: boolean }) =>
    setEdges((es) => es.map((e) => {
      if (e.id !== id) return e;
      const dashed = patch.dashed ?? e.data?.dashed;
      return { ...e, label: patch.label ?? e.label, data: { ...e.data, dashed }, style: edgeStyle(dashed) };
    }));
  const removeSelected = () => {
    const gone = new Set(selNodes.map((n) => n.id));
    setNodes((ns) => ns.filter((n) => !n.selected));
    setEdges((es) => es.filter((e) => !e.selected && !gone.has(e.source) && !gone.has(e.target)));
  };
  const clearAll = () => {
    if (!nodes.length || !confirm("Remove everything from the canvas?")) return;
    setNodes([]); setEdges([]);
  };

  return (
    <div className="flex h-full min-h-0 max-md:flex-col">
      {/* Palette: a column on wide screens, a scrolling strip on phones */}
      <aside className="flex shrink-0 flex-col gap-3 overflow-y-auto border-r border-line bg-panel p-2 md:w-44 max-md:flex-row max-md:gap-1 max-md:overflow-x-auto max-md:border-b max-md:border-r-0">
        {PART_GROUPS.map((g) => (
          <div key={g} className="flex flex-col gap-1 max-md:flex-row">
            <div className="px-1 text-[10px] font-semibold uppercase tracking-wide text-muted max-md:hidden">{g}</div>
            {PARTS.filter((p) => p.group === g).map((p) => (
              <button
                key={p.kind}
                draggable
                onDragStart={(e) => { e.dataTransfer.setData(DND_TYPE, p.kind); e.dataTransfer.effectAllowed = "move"; }}
                onClick={() => addPart(p.kind)}
                title={`Add ${p.label.toLowerCase()} (or drag it onto the canvas)`}
                className="flex shrink-0 cursor-grab items-center gap-2 rounded-md border border-transparent px-1.5 py-1 text-left text-xs text-fg hover:border-line hover:bg-panel-2 active:cursor-grabbing max-md:border-line max-md:bg-panel-2"
              >
                <p.icon size={14} style={{ color: p.color }} className="shrink-0" />
                <span className="whitespace-nowrap">{p.label}</span>
              </button>
            ))}
          </div>
        ))}
      </aside>

      <div ref={wrap} className="design-canvas relative min-h-0 min-w-0 flex-1" onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }} onDrop={onDrop}>
        <ReactFlow<PartNode, FlowEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          connectionMode={ConnectionMode.Loose}
          defaultEdgeOptions={EDGE_DEFAULTS}
          deleteKeyCode={["Backspace", "Delete"]}
          colorMode="dark"
          fitView={nodes.length > 0}
          fitViewOptions={{ padding: 0.2, maxZoom: 1.1 }}
          minZoom={0.2}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={20} size={1} color="#2a3441" />
          <Controls showInteractive={false} position="bottom-left" />
          <MiniMap pannable zoomable className="max-md:!hidden" nodeColor={(n) => PART_BY_KIND.get((n.data as PartData).kind)?.color ?? "#8b98a8"} />
        </ReactFlow>

        {!nodes.length ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="max-w-xs text-center text-sm text-muted">
              <MousePointerClick size={26} className="mx-auto mb-2" />
              Click or drag parts from the palette to add them. Connect two parts by dragging from the dot on one edge to another part.
            </div>
          </div>
        ) : null}

        <div className="absolute right-2 top-2 flex max-w-[calc(100%-1rem)] flex-col items-end gap-2">
          <div className="flex gap-1">
            {nodes.length ? (
              <button onClick={() => fitView({ padding: 0.2, maxZoom: 1.1, duration: 300 })} className="rounded-md border border-line bg-panel px-2 py-1 text-xs text-muted hover:text-fg">
                Fit
              </button>
            ) : null}
            <button onClick={clearAll} disabled={!nodes.length} className="rounded-md border border-line bg-panel px-2 py-1 text-xs text-muted hover:text-fg disabled:opacity-40">
              Clear
            </button>
          </div>

          {selNode ? (
            <div className="w-60 rounded-lg border border-line bg-panel p-2.5 shadow-xl">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                {selNode.data.kind === "note" ? "Sticky note" : PART_BY_KIND.get(selNode.data.kind)?.label}
              </div>
              {selNode.data.kind === "note" ? (
                <textarea
                  value={selNode.data.label}
                  onChange={(e) => patchNode(selNode.id, { label: e.target.value })}
                  rows={4}
                  placeholder="Write a note"
                  className="w-full resize-y rounded-md border border-line bg-bg px-2 py-1 text-xs outline-none focus:border-accent"
                />
              ) : (
                <>
                  <input
                    value={selNode.data.label}
                    onChange={(e) => patchNode(selNode.id, { label: e.target.value })}
                    placeholder="Name"
                    className="mb-1.5 w-full rounded-md border border-line bg-bg px-2 py-1 text-xs outline-none focus:border-accent"
                  />
                  <textarea
                    value={selNode.data.note ?? ""}
                    onChange={(e) => patchNode(selNode.id, { note: e.target.value })}
                    rows={2}
                    placeholder="Details, e.g. Redis, 3 replicas, sharded by user_id"
                    className="w-full resize-y rounded-md border border-line bg-bg px-2 py-1 text-xs outline-none focus:border-accent"
                  />
                </>
              )}
              <button onClick={removeSelected} className="mt-1.5 flex items-center gap-1 text-xs text-bad hover:underline">
                <Trash2 size={12} /> Delete
              </button>
            </div>
          ) : null}

          {selEdge ? (
            <div className="w-60 rounded-lg border border-line bg-panel p-2.5 shadow-xl">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">Connection</div>
              <input
                value={typeof selEdge.label === "string" ? selEdge.label : ""}
                onChange={(e) => patchEdge(selEdge.id, { label: e.target.value })}
                placeholder="Label, e.g. write, HTTP, publish"
                className="mb-1.5 w-full rounded-md border border-line bg-bg px-2 py-1 text-xs outline-none focus:border-accent"
              />
              <label className="flex items-center gap-2 text-xs text-muted">
                <input type="checkbox" checked={!!selEdge.data?.dashed} onChange={(e) => patchEdge(selEdge.id, { dashed: e.target.checked })} />
                Dashed (asynchronous)
              </label>
              <button onClick={removeSelected} className="mt-1.5 flex items-center gap-1 text-xs text-bad hover:underline">
                <Trash2 size={12} /> Delete
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
