// Prints compact solutions (+ first test) for content writing: node scripts/dump.mjs id1 id2 ...  or --from N --count M
import fs from "node:fs";
const ps = JSON.parse(fs.readFileSync("src/data/problems.generated.json", "utf8"));
const args = process.argv.slice(2);
let sel;
if (args[0] === "--from") sel = ps.slice(+args[1], +args[1] + +args[3]);
else sel = args.map((a) => ps.find((p) => p.id === a)).filter(Boolean);
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*(import|package) .*$/gm, "").replace(/\n\s*\n+/g, "\n").trim();
for (const p of sel) {
  console.log(`=== ${p.id} | ${p.platform} ${p.difficulty ?? "?"} | tests:${p.test ? "yes" : "NO"} | pkg ${p.pkg}`);
  console.log(strip(p.solution));
  if (p.test) { const m = /@Test[\s\S]*?\n  \}/.exec(p.test); if (m) console.log("--- first test:\n" + strip(m[0])); }
}
