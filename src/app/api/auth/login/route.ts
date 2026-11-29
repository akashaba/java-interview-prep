import crypto from "node:crypto";
import { appUrl } from "@/lib/app-url";

/** Starts GitHub sign-in. A random state cookie guards against forged callbacks. */
export async function GET(req: Request) {
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) return Response.redirect(new URL("/", req.url));
  const state = crypto.randomBytes(16).toString("hex");
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", `${appUrl(req)}/api/auth/callback`);
  url.searchParams.set("scope", "read:user");
  url.searchParams.set("state", state);
  url.searchParams.set("allow_signup", "false");
  const secure = appUrl(req).startsWith("https:") ? "; Secure" : "";
  return new Response(null, {
    status: 302,
    headers: {
      location: url.toString(),
      "set-cookie": `prep_oauth_state=${state}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=600${secure}`,
    },
  });
}
