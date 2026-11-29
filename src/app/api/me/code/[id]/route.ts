import { requireUser } from "@/lib/auth";
import { getCode, setCode } from "@/lib/store";

export async function GET(_req: Request, ctx: RouteContext<"/api/me/code/[id]">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  return Response.json({ code: await getCode(user.id, id) });
}

/** PUT { code } saves the editor contents; code: null clears it (back to the starter). */
export async function PUT(req: Request, ctx: RouteContext<"/api/me/code/[id]">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const { code } = (await req.json()) as { code?: string | null };
  if (!/^[\w.-]{1,200}$/.test(id)) return Response.json({ error: "Bad id" }, { status: 400 });
  if (code != null && (typeof code !== "string" || code.length > 200_000)) {
    return Response.json({ error: "Code too large" }, { status: 400 });
  }
  await setCode(user.id, id, code ?? null);
  return Response.json({ ok: true });
}
