import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { getProblem } from "@/lib/problems";
import { getCustomTests } from "@/lib/store";
import { injectTests, traceJava } from "@/lib/java-runner";
import { buildTestClass, methodNames } from "@/lib/test-source";
import { requireUser } from "@/lib/auth";

const CACHE = path.join(process.cwd(), ".cache", "traces");

interface Body {
  id: string;
  /** code to trace; defaults to the reference solution */
  code?: string;
}

/**
 * POST -> TraceResponse: runs the first test (built-in, else the user's first custom test)
 * under the tracer and returns one snapshot per executed line.
 */
export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const body = (await req.json()) as Body;
  const p = getProblem(body.id);
  if (!p) return Response.json({ error: "Unknown problem" }, { status: 404 });
  const code = body.code ?? p.solution;
  if (code.length > 200_000) return Response.json({ error: "Code too large" }, { status: 400 });

  const custom = (await getCustomTests(user.id, p.id)).map((t) => t.code);
  const base = buildTestClass(p, true);
  const firstBuiltIn = p.test ? /@Test\s+(?:public\s+)?void\s+(\w+)\s*\(/.exec(p.test)?.[1] : undefined;
  const firstCustom = custom.length ? methodNames(custom[0])[0] : undefined;
  const testMethod = firstBuiltIn ?? firstCustom;
  if (!testMethod) {
    return Response.json({
      steps: [],
      truncated: false,
      error: "This question has no test yet. Add one on the Tests tab: the animation runs the code on that test's input.",
    });
  }
  const testCode = firstBuiltIn ? base : injectTests(base, custom.slice(0, 1));

  const key = crypto.createHash("sha1").update(code + "\u0000" + testCode).digest("hex").slice(0, 16);
  const cacheFile = path.join(CACHE, `${p.id}-${key}.json`);
  if (existsSync(cacheFile)) return new Response(await fs.readFile(cacheFile, "utf8"), { headers: { "content-type": "application/json" } });

  try {
    const result = await traceJava({
      pkg: p.pkg,
      className: p.className,
      code,
      testClassName: p.testClassName ?? `${p.className}Test`,
      testCode,
      testMethod,
      leetcodeStyle: p.leetcodeStyle,
      extraJava: p.extraJava,
    });
    const response = { ...result, code, testName: testMethod };
    if (!result.error && result.steps.length) {
      await fs.mkdir(CACHE, { recursive: true });
      await fs.writeFile(cacheFile, JSON.stringify(response));
    }
    return Response.json(response);
  } catch (e) {
    return Response.json({ steps: [], truncated: false, error: e instanceof Error ? e.message : String(e) });
  }
}
