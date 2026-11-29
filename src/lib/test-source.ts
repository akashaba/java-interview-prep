import type { Problem } from "./types";

/** Names of methods declared in a snippet of Java (used to tag custom tests in results). */
export function methodNames(code: string): string[] {
  const out: string[] = [];
  const re = /\bvoid\s+(\w+)\s*\(/g;
  let m;
  while ((m = re.exec(code))) out.push(m[1]);
  return out;
}

const EXTRA_IMPORTS = [
  "import org.junit.jupiter.api.*;",
  "import static org.junit.jupiter.api.Assertions.*;",
  "import java.util.*;",
];

/**
 * The test class that custom tests are injected into.
 * - useOriginal: keep the repository's @Test methods
 * - otherwise: same class shell (constructor, fields, imports) with the @Test methods removed
 */
export function buildTestClass(p: Problem, useOriginal: boolean): string {
  const cls = p.testClassName ?? `${p.className}Test`;
  let src = p.test;
  if (!src) {
    src = `${p.pkg ? `package ${p.pkg};\n\n` : ""}class ${cls} {\n}\n`;
  } else if (!useOriginal) {
    src = stripTestMethods(src);
  }
  return addImports(src, p);
}

function addImports(src: string, p: Problem): string {
  const needed = EXTRA_IMPORTS.filter((imp) => !src.includes(imp));
  // util helpers are handy in custom tests (TreeNode, ListNode...).
  // LeetCode-style problems use the default-package ListNode/TreeNode, like leetcode.com.
  if (p.pkg !== "util" && !p.leetcodeStyle) {
    for (const helper of ["ListNode", "TreeNode"]) {
      const line = `import util.${helper};`;
      if (!src.includes(line) && !new RegExp(`class\\s+${helper}\\b`).test(p.solution)) needed.push(line);
    }
  }
  if (!needed.length) return src;
  const pkg = /^\s*package\s+[\w.]+\s*;\s*\n/m.exec(src);
  const at = pkg ? pkg.index + pkg[0].length : 0;
  return src.slice(0, at) + needed.join("\n") + "\n" + src.slice(at);
}

/** Remove every method annotated with @Test (keeps constructors, fields, helpers). */
export function stripTestMethods(src: string): string {
  let out = src;
  for (;;) {
    const i = out.search(/@Test\b/);
    if (i < 0) break;
    const open = out.indexOf("{", i);
    if (open < 0) break;
    let depth = 0, j = open;
    for (; j < out.length; j++) {
      if (out[j] === "{") depth++;
      else if (out[j] === "}" && --depth === 0) break;
    }
    out = out.slice(0, i) + out.slice(j + 1);
  }
  return out;
}
