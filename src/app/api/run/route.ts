import { getProblem } from "@/lib/problems";
import { getCustomTests } from "@/lib/store";
import { injectTests, runJavaTests } from "@/lib/java-runner";
import { buildTestClass, methodNames } from "@/lib/test-source";
import { requireUser } from "@/lib/auth";

interface Body {
  id: string;
  code: string;
  /** which tests to run */
  scope?: "all" | "original" | "custom";
  /** run only this custom test (by id) — used for "Try this test" while editing */
  draft?: string;
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const body = (await req.json()) as Body;
  const p = getProblem(body.id);
  if (!p) return Response.json({ error: "Unknown problem" }, { status: 404 });
  if (typeof body.code !== "string" || body.code.length > 200_000) {
    return Response.json({ error: "Code missing or too large" }, { status: 400 });
  }
  const scope = body.scope ?? "all";
  const custom = body.draft != null ? [body.draft] : scope === "original" ? [] : (await getCustomTests(user.id, p.id)).map((t) => t.code);
  const useOriginal = body.draft == null && scope !== "custom";

  const base = buildTestClass(p, useOriginal);
  const testCode = injectTests(base, custom);
  const customNames = new Set(custom.flatMap(methodNames));

  if (!useOriginal && custom.length === 0) {
    return Response.json({ error: "No custom tests to run yet. Add one below." }, { status: 400 });
  }
  if (!p.test && custom.length === 0) {
    return Response.json({ error: "This question has no tests yet. Add a test to run your code." }, { status: 400 });
  }

  try {
    const result = await runJavaTests({
      pkg: p.pkg,
      className: p.className,
      code: body.code,
      testClassName: p.testClassName ?? `${p.className}Test`,
      testCode,
      customMethodNames: customNames,
      leetcodeStyle: p.leetcodeStyle,
      extraJava: p.extraJava,
    });
    return Response.json(result);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const hint = /ENOENT|not recognized/.test(msg)
      ? "Java was not found. Install a JDK (17+) and make sure javac/java are on PATH or JAVA_HOME is set."
      : msg;
    return Response.json({ error: hint }, { status: 500 });
  }
}
