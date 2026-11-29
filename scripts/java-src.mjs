// Shared helpers for reading Java source files.
// ---------- tiny Java scanner helpers ----------
// Returns index of the brace that closes the one opened at `open`.
export function matchBrace(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i], n = src[i + 1];
    if (c === "/" && n === "/") { i = src.indexOf("\n", i); if (i < 0) return -1; continue; }
    if (c === "/" && n === "*") { i = src.indexOf("*/", i + 2) + 1; continue; }
    if (c === '"' || c === "'") {
      // text block
      if (c === '"' && src.startsWith('"""', i)) { i = src.indexOf('"""', i + 3) + 2; continue; }
      for (i++; i < src.length && src[i] !== c; i++) if (src[i] === "\\") i++;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") { depth--; if (depth === 0) return i; }
  }
  return -1;
}

export function defaultReturn(type) {
  type = type.trim();
  if (type === "void") return null;
  if (type === "boolean") return "false";
  if (["int", "long", "short", "byte", "double", "float"].includes(type)) return "0";
  if (type === "char") return "' '";
  return "null";
}

// Produce a starter: same class skeleton, non-private method bodies replaced by TODOs,
// private helpers removed. Nested types and fields are kept.
export function makeStarter(src, className, keepMain = false) {
  const classRe = new RegExp(`(^|\\n)[^\\n]*\\b(class|interface)\\s+${className}\\b[^{]*\\{`);
  const m = classRe.exec(src);
  if (!m) return src;
  const open = m.index + m[0].length - 1;
  const close = matchBrace(src, open);
  if (close < 0) return src;
  let body = src.slice(open + 1, close);
  let outBody = "";
  let i = 0;
  while (i < body.length) {
    // find next member boundary: either ';' or '{' at depth 0 (skipping comments/strings)
    let j = i, header = "";
    let found = null;
    for (; j < body.length; j++) {
      const c = body[j], n = body[j + 1];
      if (c === "/" && n === "/") { const e = body.indexOf("\n", j); j = e < 0 ? body.length : e; continue; }
      if (c === "/" && n === "*") { j = body.indexOf("*/", j + 2) + 1; continue; }
      if (c === '"' || c === "'") { for (j++; j < body.length && body[j] !== c; j++) if (body[j] === "\\") j++; continue; }
      if (c === ";") { found = ";"; break; }
      if (c === "{") { found = "{"; break; }
    }
    if (!found) { outBody += body.slice(i); break; }
    header = body.slice(i, j);
    if (found === ";") { outBody += body.slice(i, j + 1); i = j + 1; continue; }
    const end = matchBrace(body, j);
    const code = header.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "").trim();
    const isType = /\b(class|interface|enum|record)\s+\w+/.test(code);
    const sig = /([\w<>\[\], .?]+?)\s+(\w+)\s*\(([^)]*)\)\s*(throws [\w., ]+)?$/.exec(code.replace(/\s+/g, " "));
    const isMethod = !isType && /\)\s*(throws [\w., ]+)?$/.test(code);
    if (!isMethod) { outBody += body.slice(i, end + 1); i = end + 1; continue; }
    const isPrivate = /\bprivate\b/.test(code);
    const isMain = sig && sig[2] === "main";
    if (isPrivate || (isMain && !keepMain)) { i = end + 1; continue; } // drop helper / main
    let ret = null;
    let isCtor = false;
    if (sig) {
      const words = sig[1].trim().split(" ");
      ret = words[words.length - 1];
      if (ret === "public" || ret === "protected" || ret === "static" || ret === "final") isCtor = true;
    } else isCtor = true;
    const indentMatch = /\n([ \t]*)[^\n]*$/.exec(body.slice(0, j));
    const ind = indentMatch ? indentMatch[1] : "  ";
    const dr = isCtor ? null : defaultReturn(ret ?? "void");
    const stub = `{\n${ind}  // TODO: write your solution here\n${dr ? `${ind}  return ${dr};\n` : ""}${ind}}`;
    outBody += body.slice(i, j) + stub;
    i = end + 1;
  }
  outBody = outBody.replace(/\n{3,}/g, "\n\n");
  let result = src.slice(0, open + 1) + outBody + src.slice(close);
  // Strip author banner comments.
  result = result.replace(/\/\*\*?\s*\n?\s*\*?\s*(Created by|@author)[^*]*\*+\/\s*\n/g, "");
  return result;
}

export const cleanSolution = (src) =>
  src.replace(/\/\*\*?\s*\n?\s*\*?\s*(Created by|@author)[^*]*\*+\/\s*\n/g, "");

