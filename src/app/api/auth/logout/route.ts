import { appUrl } from "@/lib/app-url";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST(req: Request) {
  return new Response(null, {
    status: 303,
    headers: {
      location: `${appUrl(req)}/login`,
      "set-cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
    },
  });
}
