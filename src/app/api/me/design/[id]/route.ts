import { requireUser } from "@/lib/auth";
import { isDesignId } from "@/lib/design";
import { getDesignWork, isDesignWork, setDesignWork } from "@/lib/store";

/** GET -> { work: DesignWork | null } */
export async function GET(_req: Request, ctx: RouteContext<"/api/me/design/[id]">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  if (!isDesignId(id)) return Response.json({ error: "Unknown design question" }, { status: 404 });
  return Response.json({ work: await getDesignWork(user.id, id) });
}

/** PUT { work: DesignWork | null } (null clears it) */
export async function PUT(req: Request, ctx: RouteContext<"/api/me/design/[id]">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  if (!isDesignId(id)) return Response.json({ error: "Unknown design question" }, { status: 404 });
  const text = await req.text();
  if (text.length > 500_000) return Response.json({ error: "Design is too large to save." }, { status: 413 });
  let body: { work?: unknown };
  try { body = JSON.parse(text); } catch { return Response.json({ error: "Bad request" }, { status: 400 }); }
  if (body.work === null) {
    await setDesignWork(user.id, id, null);
    return Response.json({ ok: true });
  }
  if (!isDesignWork(body.work)) return Response.json({ error: "Bad request" }, { status: 400 });
  await setDesignWork(user.id, id, body.work);
  return Response.json({ ok: true });
}
