import { NextResponse, type NextRequest } from "next/server";
import { authEnabled, isInvited, SESSION_COOKIE, verifySession } from "@/lib/session";

/** When sign-in is on, every page and API needs a valid session; pages redirect to /login. */
export async function proxy(req: NextRequest) {
  if (!authEnabled()) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname === "/login" || pathname.startsWith("/api/auth/") || pathname === "/api/health") return NextResponse.next();
  const user = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (user && isInvited(user.login)) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  return NextResponse.redirect(new URL("/login", process.env.APP_URL || req.url));
}

export const config = {
  // Skip Next's assets, the bundled editor and static files.
  matcher: ["/((?!_next/|monaco/|favicon.ico|.*\.(?:png|jpg|svg|ico|css|js|map|woff2?)$).*)"],
};
