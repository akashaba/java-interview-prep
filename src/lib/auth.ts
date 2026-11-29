import "server-only";
import { cookies } from "next/headers";
import { authEnabled, isInvited, LOCAL_USER, SESSION_COOKIE, verifySession, type SessionUser } from "./session";

/** The signed-in user, the local user when sign-in is off, or null. */
export async function getUser(): Promise<SessionUser | null> {
  if (!authEnabled()) return LOCAL_USER;
  const user = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  // Removing someone from ALLOWED_USERS locks them out right away, even with a valid cookie.
  return user && isInvited(user.login) ? user : null;
}

/** For route handlers: the user, or a 401 response to return. */
export async function requireUser(): Promise<SessionUser | Response> {
  return (await getUser()) ?? Response.json({ error: "Please sign in." }, { status: 401 });
}
