import fs from "node:fs";
const f = "src/components/ui.tsx";
let s = fs.readFileSync(f, "utf8");
s = s.replace(`import remarkGfm from "remark-gfm";`, `import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";`);
s = s.replace(`<ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown>`, `<ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{children}</ReactMarkdown>`);
s = s.replace(`export function Empty(`, `/** Strips anything executable from statement HTML (it comes from local README files). */
function sanitize(html: string) {
  return html
    .replace(/<\s*(script|style|iframe|object|embed|form)[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)[^>]*>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"');
}

export function HtmlStatement({ html }: { html: string }) {
  return <div className="prose-dark statement-html" dangerouslySetInnerHTML={{ __html: sanitize(html) }} />;
}

export function Empty(`);
fs.writeFileSync(f, s);
