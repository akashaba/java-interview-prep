export type TestStatus = "passed" | "failed" | "error" | "timeout" | "skipped";
export interface TestResult {
  method: string;
  name: string;
  status: TestStatus;
  message: string;
  stdout: string;
  ms: number;
  custom?: boolean;
}
export interface RunResponse {
  ok: boolean;
  phase: "compile" | "run" | "done";
  compileErrors?: string;
  results: TestResult[];
  stdout?: string;
  stderr?: string;
  totalMs: number;
}

/** A traced value, as produced by java-runner/tracer/Tracer.java. */
export type TraceValue =
  | number
  | boolean
  | string
  | null
  | { t: "str" | "chr"; v: string }
  | { t: "arr"; len: number; v: TraceValue[] }
  | { t: "list"; kind: string; len: number; v: TraceValue[] }
  | { t: "set"; v: TraceValue[] }
  | { t: "map"; kind: string; v: [TraceValue, TraceValue][] }
  | { t: "nodes"; cls: string; v: TraceValue[]; ids: number[]; cycle: number }
  | { t: "tree"; cls: string; v: TraceValue[]; ids: number[] }
  | { t: "ref"; id: number; cls: string; val?: TraceValue }
  | { t: "obj"; cls: string; id?: number };

export interface TraceStep {
  line: number;
  method: string;
  cls: string;
  depth: number;
  vars: Record<string, TraceValue>;
}

export interface TraceResponse {
  steps: TraceStep[];
  truncated: boolean;
  error: string | null;
  /** the code that was traced (line numbers match steps) */
  code?: string;
  testName?: string;
}
