"use client";
import Editor, { loader, type OnMount } from "@monaco-editor/react";

// Serve Monaco from /public so the editor works without a CDN.
loader.config({ paths: { vs: "/monaco/vs" } });

export default function CodeEditor({
  value,
  onChange,
  readOnly,
  height = "100%",
  onRun,
}: {
  value: string;
  onChange?: (v: string) => void;
  readOnly?: boolean;
  height?: string | number;
  onRun?: () => void;
}) {
  const onMount: OnMount = (editor, monaco) => {
    if (onRun) editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, onRun);
  };
  return (
    <Editor
      height={height}
      language="java"
      theme="vs-dark"
      value={value}
      onChange={(v) => onChange?.(v ?? "")}
      onMount={onMount}
      loading={<div className="p-4 text-sm text-muted">Loading editor...</div>}
      options={{
        readOnly,
        minimap: { enabled: false },
        // Phones: smaller text, slimmer gutter and wrapped lines so code fits without sideways scrolling.
        ...(typeof window !== "undefined" && window.innerWidth < 640
          ? { fontSize: 12.5, lineNumbersMinChars: 2, folding: false, wordWrap: "on" as const, lineDecorationsWidth: 4 }
          : { fontSize: 13.5 }),
        fontFamily: "var(--font-geist-mono), Consolas, monospace",
        scrollBeyondLastLine: false,
        tabSize: 2,
        automaticLayout: true,
        padding: { top: 10 },
        renderLineHighlight: readOnly ? "none" : "line",
        domReadOnly: readOnly,
      }}
    />
  );
}
