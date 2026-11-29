# Java Interview Prep

A local Next.js app for practising coding interview questions in Java. It combines two sources:

- `../java-solutions`: your own solutions (LeetCode, HackerRank, Codility and fundamentals), 318 questions with hand-written explanations and walkthroughs.
- `../leetcode` (the doocs/leetcode layout), 3,592 problems (3,348 with tests): every LeetCode problem not already in your solutions, plus the Coding Interviews (2nd and special editions), Cracking the Coding Interview, LCP and LCS contest sets and basic algorithms. Only the English README and the Java solution are used; the 91 problems that only had Chinese text were translated to English.

The home page has a tab per section, plus a **Blind 75** tab in the list's usual order.

For every question you get:

- **Question**: the problem statement, examples, constraints and progressive hints
- **Explanation**: how to approach it, alternatives, and time/space complexity
- **Animation**: a step-by-step player with play/pause, step, scrub and speed controls, with the current code line highlighted. Two modes:
  - **Code trace** (every question): runs the code on the first test under a debugger and animates each executed line: arrays and strings with index pointers, grids, maps, sets, stacks and queues, linked lists and trees. **Animate my code** traces whatever is in your editor.
  - **Walkthrough** (your 318 questions): the hand-made explanation of the idea.
- **Video**: attach any YouTube walkthrough; it plays inside the app
- **Solution**: the reference solution from the repo (hidden until you choose to see it)
- **Editor + tests**: a Java editor with a starter stub. Run the tests, and add your own JUnit tests

Questions can be searched by name or topic and filtered by topic, difficulty, platform and solved status. Progress and your code are saved on the server (locally: `data/user-data.json`).

## Requirements

- Node.js 20+
- A JDK (17 or newer; 21 recommended) with `java` and `javac` on `PATH`, or `JAVA_HOME` set
- `../java-solutions` next to this folder (or set `JAVA_SOLUTIONS_DIR`)
- `../leetcode` next to this folder (or set `LEETCODE_DIR`)

No Maven or JUnit download is needed: the app ships a small JUnit-compatible layer (`java-runner/`) that runs the repo's existing `@Test` classes.

## Run it

```powershell
npm install
```

```powershell
npm run dev
```

Then open http://localhost:3000.

`npm run dev` first copies the Monaco editor into `public/` (so the editor works offline) and regenerates the question lists from `../java-solutions` and `../leetcode` (the LeetCode part is written to the git-ignored `generated/` folder).

## Hosting it online

See [DEPLOY.md](DEPLOY.md): Render + Neon Postgres, with GitHub sign-in for the people you invite. Each person's progress, code, tests and videos are stored on the server, so they follow you between devices. The account button on the question list can export and import everything as a JSON file.

Locally (no sign-in configured) the app is a single user and saves to `data/user-data.json`.

## Optional: find videos automatically

By default you attach a video by pasting a YouTube link on a question's Video tab. To also get a "Find one automatically" button, create `.env.local`:

```
YOUTUBE_API_KEY=your-key-here
```

## How running code works

`POST /api/run` writes your class and the question's test class to a temp folder, compiles them with `javac` (the repo's `src/main/java` is on the source path, so helpers like `util.TreeNode` resolve), and runs `java-runner/TestRunner`, which executes every `@Test` method with a 4-second limit per test and reports pass/fail/error with messages and printed output.

LeetCode-style solutions compile the way LeetCode does: default package, `java.util`, `java.util.function`, `java.util.stream`, `java.math`, `java.text` and `java.util.concurrent` imported, and `ListNode`, `TreeNode` and `Pair` available. Helper classes that a problem defines only in a comment (such as `Node`) are added automatically.

LeetCode tests are generated from each problem's examples (`LC.check` converts the example text to the method's parameter types; design problems use `LC.design`). A generated test is only shown if the reference solution passes it, so every test you see is known to be correct. Problems whose inputs can't be generated (graph `Node` inputs, interactive problems such as `Reader4` or `ArrayReader`, "return any valid answer" problems) have no built-in tests; add your own on the Tests tab.

`POST /api/trace` compiles with debug info and runs `java-runner/tracer/Tracer.java`, which uses the JDK's debugger interface (JDI) to record the variables after every executed line (up to 400 steps). Traces are cached in `.cache/traces`.

This runs Java code on your machine, so keep the app on localhost.

## Your own tests

On a question's **Tests** tab, click **Add test**. The editor is pre-filled with a copy of the first built-in test to edit. Custom tests are saved in `data/user-data.json` (git-ignored) together with attached videos, and run alongside the built-in tests.

## Where things live

| Path | What |
| --- | --- |
| `scripts/extract.mjs` | Reads `../java-solutions` and writes `src/data/problems.generated.json` (code, tests, starter stubs) |
| `src/data/content/batch-*.json` | Hand-written content per question: statement, explanation, hints, animation frames, extra tests |
| `scripts/extract-leetcode.mjs` | Reads `../leetcode` and writes `generated/lc/*.json` and `generated/lc-index.json` |
| `scripts/verify-lc.mjs` | Runs every LeetCode reference solution against its generated tests and writes `src/data/lc-verified.json` (`npm run verify:lc`, about 1.5 hours; `--only id1,id2` for a few) |
| `src/data/translations/*.json` | English title, statement and explanation for the Chinese-only problems, keyed by `section/folder name` |
| `src/components/anim/` | The step player (`StepPlayer.tsx`), the Framer Motion panels (`panels.tsx`) and trace-to-scene conversion (`trace-scene.ts`) |
| `src/components/Visualizer.tsx` | Hand-made walkthroughs on the step player |
| `src/lib/java-runner.ts`, `java-runner/` | The Java compile/run pipeline and the JUnit-compatible layer |
| `scripts/check-content.mjs` | Validates all content files (`node scripts/check-content.mjs --missing`) |
| `scripts/verify-all.mjs` | Runs every reference solution against its tests (`npm run verify`) |

### Content format

Each entry in `src/data/content/*.json` has an `id` (from the generated list) plus `statement`, `approach`, `complexity`, optional `examples`, `constraints`, `hints`, `video` (a YouTube id), `videoQuery`, and `viz`.

`viz` is `{ input, panels, frames }`. `panels` declares named panels (`array`, `grid`, `map`, `stack`, `queue`, `list`, `tree`, `vars`, `text`); each frame has a `msg` and a `set` object that changes only what differs from the previous frame.

`tests` supplies a full JUnit test class for solutions that had none. `replaceTests: true` replaces a repo test file (used where a repo test asserts a wrong answer). `referenceBug` documents a bug in the reference solution; it is shown on the Solution tab, and `npm run verify` expects those tests to fail.

## Reference solution fixes

Building this app turned up 12 bugs in `java-solutions`, which were fixed there: Convert Sorted Array to BST, Insertion Sort Part 1, Longest Subarray with Sum K (and its test, which expected the wrong answer), Maximum Level Sum, Minimum Spanning Tree (Kruskal now uses Union-Find), Project Euler #2 and #6, Radix Sort, Search a 2D Matrix II, Zombie Clusters, 01 Matrix (integer overflow) and Print in Reverse (recursive version).

If you find another bug, you can still document it with the `referenceBug` field instead of changing the repo.
