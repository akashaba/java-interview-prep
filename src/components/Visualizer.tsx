"use client";
import { useMemo } from "react";
import type { Panel, Viz } from "@/lib/types";
import StepPlayer, { type Scene } from "./anim/StepPlayer";

/** Hand-written walkthrough: frames list only what changed, so fold them into full snapshots. */
function toScenes(viz: Viz): Scene[] {
  const scenes: Scene[] = [];
  let cur: Record<string, Panel> = structuredClone(viz.panels);
  for (const f of viz.frames) {
    if (f.set) {
      cur = { ...cur };
      for (const [k, v] of Object.entries(f.set)) {
        cur[k] = { ...(cur[k] ?? ({ kind: (v as Panel).kind ?? "vars" } as Panel)), ...v } as Panel;
      }
    }
    scenes.push({ msg: f.msg, line: f.line, panels: cur });
  }
  return scenes;
}

export default function Visualizer({ viz, code }: { viz: Viz; code?: string }) {
  const scenes = useMemo(() => toScenes(viz), [viz]);
  const hasLines = viz.frames.some((f) => f.line);
  return <StepPlayer scenes={scenes} input={viz.input} code={hasLines ? code : undefined} />;
}
