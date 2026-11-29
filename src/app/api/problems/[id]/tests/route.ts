import { getProblem } from "@/lib/problems";
import { addCustomTest, deleteCustomTest, getCustomTests, updateCustomTest } from "@/lib/store";
import { requireUser } from "@/lib/auth";

function validate(code: unknown, name: unknown): string | null {
  if (typeof code !== "string" || !code.trim()) return "Test code is required.";
  if (code.length > 20_000) return "Test is too long.";
  if (!/@Test\b/.test(code)) return "A test must contain at least one method annotated with @Test.";
  if (typeof name !== "string" || !name.trim()) return "Give the test a name.";
  return null;
}

export async function GET(_req: Request, ctx: RouteContext<"/api/problems/[id]/tests">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  if (!getProblem(id)) return Response.json({ error: "Unknown problem" }, { status: 404 });
  return Response.json(await getCustomTests(user.id, id));
}

export async function POST(req: Request, ctx: RouteContext<"/api/problems/[id]/tests">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  if (!getProblem(id)) return Response.json({ error: "Unknown problem" }, { status: 404 });
  const { name, code } = await req.json();
  const err = validate(code, name);
  if (err) return Response.json({ error: err }, { status: 400 });
  return Response.json(await addCustomTest(user.id, id, name.trim(), code));
}

export async function PUT(req: Request, ctx: RouteContext<"/api/problems/[id]/tests">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const { testId, name, code } = await req.json();
  const err = validate(code, name);
  if (err) return Response.json({ error: err }, { status: 400 });
  const t = await updateCustomTest(user.id, id, String(testId), name.trim(), code);
  if (!t) return Response.json({ error: "Test not found" }, { status: 404 });
  return Response.json(t);
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/problems/[id]/tests">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const testId = new URL(req.url).searchParams.get("testId");
  if (!testId) return Response.json({ error: "testId required" }, { status: 400 });
  const ok = await deleteCustomTest(user.id, id, testId);
  return Response.json({ ok }, { status: ok ? 200 : 404 });
}
