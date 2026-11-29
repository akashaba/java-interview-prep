import { requireUser } from "@/lib/auth";
import { exportAll } from "@/lib/store";

/** GET -> a JSON backup of everything the signed-in user saved, as a download. */
export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const date = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(await exportAll(user.id), null, 2), {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="interview-prep-progress-${date}.json"`,
    },
  });
}
