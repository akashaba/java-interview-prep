/*
 * Signed session cookie: base64url(JSON payload) + "." + HMAC-SHA256 signature.
 * Uses Web Crypto so it works in route handlers and in the proxy.
 */

export const SESSION_COOKIE = "prep_session";
export const SESSION_DAYS = 30;

export interface SessionUser {
  id: string;
  login: string;
  name: string;
  avatar: string | null;
}

interface Payload extends SessionUser {
  exp: number;
}

/** Sign-in is on when GitHub OAuth is configured (the hosted app). Locally everything is one user. */
export const authEnabled = () => Boolean(process.env.GITHUB_CLIENT_ID);

export const LOCAL_USER: SessionUser = { id: "local", login: "local", name: "You", avatar: null };

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function key(): Promise<CryptoKey> {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be set to at least 32 characters.");
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signSession(user: SessionUser): Promise<string> {
  const payload: Payload = { ...user, exp: Date.now() + SESSION_DAYS * 86_400_000 };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await key(), enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

export async function verifySession(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await key(), fromB64url(sig) as BufferSource, enc.encode(body));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(fromB64url(body))) as Payload;
    if (typeof p.exp !== "number" || p.exp < Date.now()) return null;
    return { id: p.id, login: p.login, name: p.name, avatar: p.avatar };
  } catch {
    return null;
  }
}

/** Comma/space separated GitHub usernames allowed to sign in (ALLOWED_USERS). */
export function isInvited(login: string): boolean {
  const list = (process.env.ALLOWED_USERS ?? "").split(/[\s,]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(login.toLowerCase());
}
