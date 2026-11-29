"use client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import type { Difficulty } from "@/lib/types";

export function DifficultyBadge({ d }: { d: Difficulty }) {
  const cls = d === "Easy" ? "text-good bg-good/10" : d === "Medium" ? "text-warn bg-warn/10" : "text-bad bg-bad/10";
  return <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${cls}`}>{d}</span>;
}

export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-dark">
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{children}</ReactMarkdown>
    </div>
  );
}

/** Strips anything executable from statement HTML (it comes from local README files). */
function sanitize(html: string) {
  return html
    .replace(/<\s*(script|style|iframe|object|embed|form)\b[\s\S]*?<\s*\/\s*(script|style|iframe|object|embed|form)\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)\b[^>]*>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*["']/gi, '$1="#"');
}

export function HtmlStatement({ html }: { html: string }) {
  return <div className="prose-dark statement-html" dangerouslySetInnerHTML={{ __html: sanitize(html) }} />;
}

export function Empty({ icon, title, children }: { icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <div className="text-muted">{icon}</div>
      <div className="font-medium">{title}</div>
      {children ? <div className="max-w-sm text-sm text-muted">{children}</div> : null}
    </div>
  );
}
