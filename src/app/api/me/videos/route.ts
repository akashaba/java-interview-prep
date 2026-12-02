import { requireUser } from "@/lib/auth";
import { getVideoIds } from "@/lib/store";

/** GET -> ids of the questions with an attached video */
export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  return Response.json(await getVideoIds(user.id));
}
