import { requireUser } from "@/lib/auth";
import { importAll, type Backup } from "@/lib/store";

/** POST <backup JSON> -> merges it into the signed-in user's data. */
export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const text = await req.text();
  if (text.length > 20_000_000) return Response.json({ error: "File too large" }, { status: 413 });
  let backup: Partial<Backup>;
  try {
    backup = JSON.parse(text);
  } catch {
    return Response.json({ error: "That file is not valid JSON." }, { status: 400 });
  }
  if (!backup || typeof backup !== "object" || (backup.app && backup.app !== "java-interview-prep")) {
    return Response.json({ error: "That file is not an interview prep backup." }, { status: 400 });
  }
  return Response.json({ imported: await importAll(user.id, backup) });
}
