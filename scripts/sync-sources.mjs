// Refreshes everything the app needs from the sibling source folders, when they exist:
//   ../system-design-notes -> generated/design and public/design-img
//   ../java-solutions -> src/data/problems.generated.json and vendor/java-solutions/src/main/java
//   ../leetcode       -> generated/
// A clone of this repo without those folders (e.g. on the host) keeps the committed copies.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const solutions = path.resolve(appRoot, process.env.JAVA_SOLUTIONS_DIR ?? "../java-solutions");
const leetcode = path.resolve(appRoot, process.env.LEETCODE_DIR ?? "../leetcode");
const run = (script) => execFileSync(process.execPath, [path.join(appRoot, "scripts", script)], { stdio: "inherit", cwd: appRoot });

if (fs.existsSync(solutions)) {
  run("extract.mjs");
  // The runner compiles your own solutions against the repo's helper classes (util.TreeNode...).
  const from = path.join(solutions, "src", "main", "java");
  const to = path.join(appRoot, "vendor", "java-solutions", "src", "main", "java");
  fs.rmSync(path.join(appRoot, "vendor", "java-solutions"), { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true });
} else {
  console.log("java-solutions not found; using the committed copy.");
}

if (fs.existsSync(leetcode)) run("extract-leetcode.mjs");
else console.log("leetcode folder not found; using the committed generated/ data.");

// ../system-design-notes -> generated/design and public/design-img (the script skips itself when the folder is missing)
run("extract-design.mjs");
