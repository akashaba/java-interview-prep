"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Loader2, Wand2 } from "lucide-react";
import type { TraceResponse } from "@/lib/java-runner-types";
import StepPlayer from "./StepPlayer";
import { buildScenes } from "./trace-scene";

/**
 * Runs the code on the question's first test under a debugger and animates every executed line.
 * Defaults to the reference solution; "Animate my code" traces whatever is in the editor.
 */
export default function TraceView({ id, editorCode }: { id: string; editorCode: string }) {
  const [data, setData] = useState<TraceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [mine, setMine] = useState(false);

  const load = useCallback(async (code?: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/trace", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(code === undefined ? { id } : { id, code }),
      });
      setData((await res.json()) as TraceResponse);
    } catch (e) {
      setData({ steps: [], truncated: false, error: e instanceof Error ? e.message : String(e) });
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let live = true;
    fetch("/api/trace", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) })
      .then((r) => r.json())
      .then((d: TraceResponse) => { if (live) { setData(d); setLoading(false); } })
      .catch((e) => { if (live) { setData({ steps: [], truncated: false, error: String(e) }); setLoading(false); } });
    return () => { live = false; };
  }, [id]);

  const scenes = useMemo(() => (data?.code && data.steps.length ? buildScenes(data.steps, data.code) : []), [data]);

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
      <span>
        Tracing {mine ? "your code" : "the reference solution"}
        {data?.testName ? <> on test <code className="text-fg/80">{data.testName}</code></> : null}
        {data?.truncated ? " (first steps only)" : null}
      </span>
      <div className="ml-auto flex gap-2">
        {mine ? (
          <button onClick={() => { setMine(false); load(); }} className="rounded-md border border-line px-2.5 py-1 hover:text-fg">Show reference</button>
        ) : null}
        <button
          onClick={() => { setMine(true); load(editorCode); }}
          disabled={loading}
          className="flex items-center gap-1.5 rounded-md bg-accent/15 px-2.5 py-1 text-accent hover:bg-accent/25 disabled:opacity-50"
        >
          <Wand2 size={13} /> Animate my code
        </button>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="flex flex-col gap-3">
        {toolbar}
        <div className="flex items-center gap-2 rounded-xl border border-line bg-panel p-6 text-sm text-muted">
          <Loader2 size={16} className="animate-spin" /> Running the code under the debugger. The first run of a question takes a few seconds.
        </div>
      </div>
    );
  }
  if (!scenes.length) {
    return (
      <div className="flex flex-col gap-3">
        {toolbar}
        <div className="flex gap-3 rounded-xl border border-warn/40 bg-warn/5 p-4 text-sm">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-warn" />
          <pre className="whitespace-pre-wrap font-sans">{data?.error || "The code finished without running any lines of the solution."}</pre>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {toolbar}
      {/* key: a new trace starts again from step 1 */}
      <StepPlayer key={`${mine}-${data?.code?.length}-${data?.steps.length}`} scenes={scenes} code={data?.code} />
    </div>
  );
}
