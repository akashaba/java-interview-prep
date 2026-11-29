// Copies the Monaco editor build into public/ so the editor works offline (no CDN).
import fs from "node:fs";
import path from "node:path";

const src = path.resolve("node_modules/monaco-editor/min/vs");
const dest = path.resolve("public/monaco/vs");
if (fs.existsSync(path.join(dest, "loader.js"))) process.exit(0);
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.cpSync(src, dest, { recursive: true });
console.log("monaco copied to public/monaco/vs");
