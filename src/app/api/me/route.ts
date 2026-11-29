import { getUser } from "@/lib/auth";
import { authEnabled } from "@/lib/session";

/** GET -> the signed-in user (or null) and whether sign-in is on. */
export async function GET() {
  return Response.json({ user: await getUser(), authEnabled: authEnabled() });
}
