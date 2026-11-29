import { appUrl } from "@/lib/app-url";
import { isInvited, SESSION_COOKIE, SESSION_DAYS, signSession } from "@/lib/session";

function back(req: Request, path: string, extraCookies: string[] = []) {
  const headers = new Headers({ location: `${appUrl(req)}${path}` });
  headers.append("set-cookie", "prep_oauth_state=; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=0");
  for (const c of extraCookies) headers.append("set-cookie", c);
  return new Response(null, { status: 302, headers });
}

/** GitHub redirects here: swap the code for a token, look the user up, and check the invite list. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieState = /(?:^|;\s*)prep_oauth_state=([a-f0-9]+)/.exec(req.headers.get("cookie") ?? "")?.[1];
  if (!code || !state || !cookieState || state !== cookieState) return back(req, "/login?error=state");

  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: `${appUrl(req)}/api/auth/callback`,
    }),
  });
  const token = ((await tokenRes.json().catch(() => ({}))) as { access_token?: string }).access_token;
  if (!token) return back(req, "/login?error=github");

  const meRes = await fetch("https://api.github.com/user", {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "java-interview-prep" },
  });
  if (!meRes.ok) return back(req, "/login?error=github");
  const me = (await meRes.json()) as { id: number; login: string; name: string | null; avatar_url: string | null };
  if (!isInvited(me.login)) return back(req, `/login?error=not-invited&who=${encodeURIComponent(me.login)}`);

  const session = await signSession({ id: `gh:${me.id}`, login: me.login, name: me.name || me.login, avatar: me.avatar_url });
  const secure = appUrl(req).startsWith("https:") ? "; Secure" : "";
  return back(req, "/", [`${SESSION_COOKIE}=${session}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`]);
}
