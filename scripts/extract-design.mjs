// Reads ../system-design-notes (one folder per chapter: Readme.md + images/) and writes
//   generated/design/index.json      chapter list
//   generated/design/<id>.md         notes, with HTML image blocks turned into markdown images
//   public/design-img/<id>/*.webp    diagrams, resized and converted (much smaller than the PNGs)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.resolve(appRoot, process.env.DESIGN_NOTES_DIR ?? "../system-design-notes");
const outDir = path.join(appRoot, "generated", "design");
const imgRoot = path.join(appRoot, "public", "design-img");

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Notes use <div>/<p> wrappers around <img> tags; react-markdown shows no raw HTML, so convert them. */
function convert(md, id, images) {
  const out = [];
  let fence = false;
  for (const raw of md.split(/\r?\n/)) {
    if (/^\s*```/.test(raw)) { fence = !fence; out.push(raw); continue; }
    if (fence) { out.push(raw); continue; }
    const line = raw;
    if (/<img\b/i.test(line)) {
      for (const m of line.matchAll(/<img\b[^>]*>/gi)) {
        const tag = m[0];
        const file = /src\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
        if (!file) continue;
        const alt = (/alt\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? "").replace(/[-_]/g, " ");
        const name = path.basename(decodeURI(file));
        if (images.has(name)) out.push("", `![${alt}](/design-img/${id}/${webp(name)})`, "");
      }
      continue;
    }
    if (/^\s*<\/?(div|p|center)\b[^>]*>\s*$/i.test(line)) continue;
    // Markdown image syntax pointing into ./images
    out.push(line.replace(/!\[([^\]]*)\]\(\.?\/?images\/([^)\s]+)\)/g, (_, alt, f) => `![${alt}](/design-img/${id}/${webp(path.basename(decodeURI(f)))})`));
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
const webp = (name) => name.replace(/\.(png|jpe?g|gif)$/i, "") + ".webp";

async function main() {
  if (!fs.existsSync(src)) { console.log("system-design-notes not found; using the committed generated/design data."); return; }
  // Loaded only when there is something to convert (sharp comes with Next.js).
  const { default: sharp } = await import("sharp");
  fs.mkdirSync(outDir, { recursive: true });
  const dirs = fs.readdirSync(src, { withFileTypes: true }).filter((d) => d.isDirectory() && /^\d+\./.test(d.name)).map((d) => d.name).sort();
  const index = [];
  let converted = 0, kept = 0;
  for (const dir of dirs) {
    const number = Number(/^(\d+)/.exec(dir)[1]);
    const readme = path.join(src, dir, "Readme.md");
    if (!fs.existsSync(readme)) continue;
    const md = fs.readFileSync(readme, "utf8");
    const heading = /^#\s+(.+)$/m.exec(md)?.[1] ?? dir.replace(/^\d+\.\s*/, "");
    const title = heading.replace(/^Chapter\s+\d+\s*[:\-.]\s*/i, "").replace(/\*\*/g, "").trim();
    const id = `sd-${String(number).padStart(2, "0")}-${slugify(dir.replace(/^\d+\.\s*/, ""))}`;

    const imgDir = path.join(src, dir, "images");
    const files = fs.existsSync(imgDir) ? fs.readdirSync(imgDir).filter((f) => /\.(png|jpe?g|gif)$/i.test(f)) : [];
    const outImg = path.join(imgRoot, id);
    fs.mkdirSync(outImg, { recursive: true });
    for (const f of files) {
      const from = path.join(imgDir, f), to = path.join(outImg, webp(f));
      if (fs.existsSync(to) && fs.statSync(to).mtimeMs >= fs.statSync(from).mtimeMs) { kept++; continue; }
      await sharp(from).resize({ width: 1400, withoutEnlargement: true }).webp({ quality: 78 }).toFile(to);
      converted++;
    }

    // Drop the chapter title line; the page shows the title itself.
    const body = convert(md.replace(/^#\s+.+\r?\n/, ""), id, new Set(files));
    fs.writeFileSync(path.join(outDir, `${id}.md`), body);
    const sections = [...body.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].replace(/\*\*/g, "").trim());
    index.push({ id, number, title, folder: dir, sections, images: files.length });
  }
  fs.writeFileSync(path.join(outDir, "index.json"), JSON.stringify(index, null, 2) + "\n");
  console.log(`system design: ${index.length} chapters, images converted ${converted}, unchanged ${kept}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
