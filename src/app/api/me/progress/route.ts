import { requireUser } from "@/lib/auth";
import { getProgress, setProgress } from "@/lib/store";

export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  return Response.json(await getProgress(user.id));
}

/** POST { id, state: "solved" | "attempted" } */
export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { id, state } = (await req.json()) as { id?: string; state?: string };
  if (typeof id !== "string" || !/^[\w.-]{1,200}$/.test(id) || (state !== "solved" && state !== "attempted")) {
    return Response.json({ error: "Bad request" }, { status: 400 });
  }
  await setProgress(user.id, id, state);
  return Response.json({ ok: true });
}
