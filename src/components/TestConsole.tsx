"use client";
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Clock, FlaskConical, Pencil, Play, Plus, Trash2, XCircle,
} from "lucide-react";
import type { CustomTest } from "@/lib/types";
import type { RunResponse, TestResult } from "@/lib/java-runner-types";

const CodeEditor = dynamic(() => import("./CodeEditor"), { ssr: false });

export function ResultsView({ result, error, running }: { result: RunResponse | null; error: string | null; running: boolean }) {
  if (running) return <div className="flex items-center gap-2 p-4 text-sm text-muted"><Clock size={15} className="animate-spin" /> Compiling and running your code...</div>;
  if (error) return <div className="m-3 whitespace-pre-wrap rounded-lg border border-bad/40 bg-bad/10 p-3 text-sm text-bad">{error}</div>;
  if (!result) return <div className="p-4 text-sm text-muted">Press <b>Run tests</b> (or Ctrl+Enter) to compile your code and run the tests.</div>;
  if (result.phase === "compile") {
    return (
      <div className="p-3">
        <div className="mb-2 flex items-center gap-2 font-medium text-bad"><XCircle size={16} /> Compilation failed</div>
        <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-line bg-panel-2 p-3 font-mono text-xs text-bad/90">{result.compileErrors}</pre>
      </div>
    );
  }
  const passed = result.results.filter((r) => r.status === "passed").length;
  const total = result.results.length;
  return (
    <div className="p-3">
      <div className={`mb-3 flex items-center gap-2 font-medium ${result.ok ? "text-good" : "text-bad"}`}>
        {result.ok ? <CheckCircle2 size={17} /> : <XCircle size={17} />}
        {result.ok ? "All tests passed" : `${passed} / ${total} tests passed`}
        <span className="ml-auto text-xs font-normal text-muted">{result.totalMs} ms</span>
      </div>
      {total === 0 ? <div className="text-sm text-warn">No tests ran. {result.stderr}</div> : null}
      <div className="flex flex-col gap-1.5">
        {result.results.map((r) => <ResultRow key={r.method} r={r} />)}
      </div>
      {result.stderr?.trim() ? (
        <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-lg border border-line bg-panel-2 p-2 font-mono text-xs text-warn">{result.stderr}</pre>
      ) : null}
    </div>
  );
}

function ResultRow({ r }: { r: TestResult }) {
  const [open, setOpen] = useState(r.status !== "passed");
  const icon =
    r.status === "passed" ? <CheckCircle2 size={15} className="text-good" />
    : r.status === "timeout" ? <Clock size={15} className="text-warn" />
    : r.status === "error" ? <AlertTriangle size={15} className="text-bad" />
    : <XCircle size={15} className="text-bad" />;
  const hasDetail = Boolean(r.message || r.stdout);
  return (
    <div className="rounded-lg border border-line bg-panel">
      <button onClick={() => hasDetail && setOpen((o) => !o)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm">
        {icon}
        <span className="font-mono text-[13px]">{r.name}</span>
        {r.custom ? <span className="rounded bg-accent-2/20 px-1.5 text-[10px] uppercase text-accent-2">custom</span> : null}
        <span className="ml-auto text-xs text-muted">{r.ms} ms</span>
        {hasDetail ? (open ? <ChevronDown size={14} className="text-muted" /> : <ChevronRight size={14} className="text-muted" />) : null}
      </button>
      {open && hasDetail ? (
        <div className="border-t border-line px-3 py-2">
          {r.message ? <pre className="whitespace-pre-wrap font-mono text-xs text-bad/90">{r.message}</pre> : null}
          {r.stdout ? (
            <>
              <div className="mt-2 text-[11px] uppercase text-muted">Your output</div>
              <pre className="whitespace-pre-wrap font-mono text-xs text-fg/80">{r.stdout}</pre>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** First @Test method of the original test file, used as a starting template. */
function templateFrom(testSource: string | null, className: string, existing: string[]): string {
  let n = 1;
  while (existing.includes(`customTest${n}`)) n++;
  const name = `customTest${n}`;
  if (testSource) {
    const i = testSource.search(/@Test\b/);
    const open = i >= 0 ? testSource.indexOf("{", i) : -1;
    if (open > 0) {
      let depth = 0, j = open;
      for (; j < testSource.length; j++) {
        if (testSource[j] === "{") depth++;
        else if (testSource[j] === "}" && --depth === 0) break;
      }
      const method = testSource.slice(i, j + 1).replace(/void\s+\w+\s*\(/, `void ${name}(`);
      const lines = method.split("\n");
      const indent = Math.min(...lines.slice(1).filter((l) => l.trim()).map((l) => l.match(/^ */)![0].length));
      return "// Copied from the first built-in test. Change the inputs and expected values.\n" +
        lines.map((l, k) => (k === 0 ? l : l.slice(Math.max(0, indent - 2)))).join("\n");
    }
  }
  const v = className.charAt(0).toLowerCase() + className.slice(1);
  return `@Test
void ${name}() {
  ${className} ${v} = new ${className}();
  // call your method and check the answer, for example:
  // assertEquals(expected, ${v}.yourMethod(input));
  // assertArrayEquals(new int[]{1, 2}, ${v}.yourMethod(new int[]{2, 1}));
}`;
}

export function TestsView({
  problemId, className, testSource, tests, setTests, onRunDraft, running,
}: {
  problemId: string;
  className: string;
  testSource: string | null;
  tests: CustomTest[];
  setTests: (t: CustomTest[]) => void;
  onRunDraft: (code: string) => void;
  running: boolean;
}) {
  const [showBuiltIn, setShowBuiltIn] = useState(false);
  const [editing, setEditing] = useState<{ id: string | null; name: string; code: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const builtInNames = useMemo(() => {
    if (!testSource) return [];
    const out: string[] = [];
    const re = /@Test\s+(?:public\s+)?void\s+(\w+)/g;
    let m;
    while ((m = re.exec(testSource))) out.push(m[1]);
    return out;
  }, [testSource]);
  const existingNames = useMemo(
    () => [...builtInNames, ...tests.flatMap((t) => [...t.code.matchAll(/void\s+(\w+)\s*\(/g)].map((m) => m[1]))],
    [builtInNames, tests],
  );

  const startNew = () => {
    setErr(null);
    setEditing({ id: null, name: `My test ${tests.length + 1}`, code: templateFrom(testSource, className, existingNames) });
  };

  const save = async () => {
    if (!editing) return;
    setErr(null);
    const isNew = !editing.id;
    const r = await fetch(`/api/problems/${problemId}/tests`, {
      method: isNew ? "POST" : "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ testId: editing.id, name: editing.name, code: editing.code }),
    });
    const j = await r.json();
    if (!r.ok) { setErr(j.error); return; }
    setTests(isNew ? [...tests, j] : tests.map((t) => (t.id === j.id ? j : t)));
    setEditing(null);
  };

  const remove = async (t: CustomTest) => {
    if (!confirm(`Delete the test "${t.name}"?`)) return;
    await fetch(`/api/problems/${problemId}/tests?testId=${t.id}`, { method: "DELETE" });
    setTests(tests.filter((x) => x.id !== t.id));
  };

  return (
    <div className="flex flex-col gap-3 p-3 text-sm">
      <section className="rounded-lg border border-line bg-panel">
        <button onClick={() => setShowBuiltIn((s) => !s)} className="flex w-full items-center gap-2 px-3 py-2 text-left">
          {showBuiltIn ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <FlaskConical size={15} className="text-muted" />
          <span className="font-medium">Built-in tests</span>
          <span className="text-muted">({builtInNames.length})</span>
        </button>
        {showBuiltIn ? (
          testSource ? (
            <div className="h-72 border-t border-line"><CodeEditor value={testSource} readOnly /></div>
          ) : (
            <div className="border-t border-line px-3 py-2 text-muted">This question has no built-in tests. Add your own below.</div>
          )
        ) : null}
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className="font-medium">Your tests</span>
          <span className="text-muted">({tests.length})</span>
          {!editing ? (
            <button onClick={startNew} className="ml-auto flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent/85">
              <Plus size={14} /> Add test
            </button>
          ) : null}
        </div>
        {tests.length === 0 && !editing ? (
          <div className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-muted">
            Add your own JUnit test cases. They are saved for this question and run together with the built-in tests.
          </div>
        ) : null}
        {tests.map((t) => (
          <div key={t.id} className="flex items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2">
            <FlaskConical size={14} className="text-accent-2" />
            <span className="truncate">{t.name}</span>
            <span className="ml-auto flex gap-1">
              <IconBtn label="Run only this test" onClick={() => onRunDraft(t.code)} disabled={running}><Play size={14} /></IconBtn>
              <IconBtn label="Edit" onClick={() => { setErr(null); setEditing({ id: t.id, name: t.name, code: t.code }); }}><Pencil size={14} /></IconBtn>
              <IconBtn label="Delete" onClick={() => remove(t)}><Trash2 size={14} /></IconBtn>
            </span>
          </div>
        ))}

        {editing ? (
          <div className="flex flex-col gap-2 rounded-lg border border-accent/50 bg-panel p-3">
            <input
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              placeholder="Test name"
              className="rounded-md border border-line bg-panel-2 px-2 py-1.5 outline-none focus:border-accent"
            />
            <div className="h-56 overflow-hidden rounded-md border border-line">
              <CodeEditor value={editing.code} onChange={(code) => setEditing((e) => (e ? { ...e, code } : e))} />
            </div>
            <p className="text-xs text-muted">
              Write one or more methods marked <code>@Test</code>. Assertions like <code>assertEquals</code>, <code>assertArrayEquals</code>, <code>assertTrue</code> and helpers <code>TreeNode</code> / <code>ListNode</code> are available. Fields from the built-in test class can be used too.
            </p>
            {err ? <div className="text-bad">{err}</div> : null}
            <div className="flex gap-2">
              <button onClick={save} className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white">Save test</button>
              <button onClick={() => onRunDraft(editing.code)} disabled={running} className="flex items-center gap-1 rounded-md border border-line px-3 py-1.5 text-xs disabled:opacity-40">
                <Play size={13} /> Try it
              </button>
              <button onClick={() => setEditing(null)} className="rounded-md px-3 py-1.5 text-xs text-muted hover:text-fg">Cancel</button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function IconBtn({ children, label, onClick, disabled }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button title={label} aria-label={label} onClick={onClick} disabled={disabled} className="rounded p-1 text-muted hover:bg-panel-2 hover:text-fg disabled:opacity-40">
      {children}
    </button>
  );
}
