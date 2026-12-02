import { getProblem } from "@/lib/problems";
import { getDesign, isDesignId } from "@/lib/design";
import { getVideo, parseYouTubeId, setVideo } from "@/lib/store";
import { requireUser } from "@/lib/auth";

/**
 * GET  -> { videoId, source, canSearch }
 *   Saved video wins, then the one from content. If neither exists and
 *   YOUTUBE_API_KEY is set, the top YouTube search result is found and saved.
 * PUT  { url } -> attach a video (any YouTube URL or id). url: "" removes it.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/problems/[id]/video">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  // System design questions share this endpoint (and the per-user video store).
  const p = getProblem(id) ?? getDesign(id);
  if (!p) return Response.json({ error: "Unknown problem" }, { status: 404 });
  const key = process.env.YOUTUBE_API_KEY;
  const saved = await getVideo(user.id, id);
  if (saved) return Response.json({ videoId: saved, source: "saved", canSearch: Boolean(key) });
  if ("video" in p && p.video) return Response.json({ videoId: p.video, source: "content", canSearch: Boolean(key) });

  const wantSearch = new URL(req.url).searchParams.get("search") === "1";
  if (key && wantSearch) {
    const url = new URL("https://www.googleapis.com/youtube/v3/search");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("type", "video");
    url.searchParams.set("maxResults", "1");
    url.searchParams.set("videoEmbeddable", "true");
    url.searchParams.set("q", p.videoQuery);
    url.searchParams.set("key", key);
    const r = await fetch(url);
    if (r.ok) {
      const j = (await r.json()) as { items?: { id?: { videoId?: string } }[] };
      const vid = j.items?.[0]?.id?.videoId;
      if (vid) {
        await setVideo(user.id, id, vid);
        return Response.json({ videoId: vid, source: "search", canSearch: true });
      }
    } else {
      return Response.json({ videoId: null, source: null, canSearch: true, error: `YouTube search failed (${r.status})` });
    }
  }
  return Response.json({ videoId: null, source: null, canSearch: Boolean(key) });
}

export async function PUT(req: Request, ctx: RouteContext<"/api/problems/[id]/video">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  if (!getProblem(id) && !isDesignId(id)) return Response.json({ error: "Unknown problem" }, { status: 404 });
  const { url } = (await req.json()) as { url?: string };
  if (!url) {
    await setVideo(user.id, id, null);
    return Response.json({ videoId: null });
  }
  const vid = parseYouTubeId(url);
  if (!vid) return Response.json({ error: "That does not look like a YouTube link." }, { status: 400 });
  await setVideo(user.id, id, vid);
  return Response.json({ videoId: vid, source: "saved" });
}
