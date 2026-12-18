// What is already live on our channels, from YouTube's public feed (no key needed). About the 15 newest uploads of each.
// Only the job reads YouTube (lib/collect.ts); the pages show what it saved (lib/posts.ts).
import { MAIN, PAGES } from "./pages.ts";

const CHANNEL = PAGES.find((p) => p.ig === MAIN)!.yt!;

/** One thing already live on an account. `kind` is the label on the card; `day` is the date in India. `page` is set for our other pages only (lib/pages.ts). */
export type Upload = { id: string; title: string; url: string; day: string; kind: string; on: "YT" | "IG"; views?: number; likes?: number; comments?: number; page?: string; /** Instagram's own picture address. It stops working after some days. */ img?: string; /** What a page shows: set by livePosts(). */ pic?: string };

const text = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&");

/** Reads the feed XML. `day` is the upload date in India. The feed carries each upload's public view count, so this needs no key. */
export function parseFeed(xml: string): Upload[] {
  return xml.split("<entry>").slice(1).flatMap((e) => {
    const g = (re: RegExp) => e.match(re)?.[1];
    const id = g(/<yt:videoId>([^<]+)</), title = g(/<title>([^<]*)</), at = g(/<published>([^<]+)</), url = g(/<link rel="alternate" href="([^"]+)"/);
    if (!id || !title || !at || !url) return [];
    const views = g(/<media:statistics views="(\d+)"/);
    return [{ ...(views ? { views: Number(views) } : {}), id, title: text(title), url, day: new Date(at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), kind: url.includes("/shorts/") ? "Short" : "Long video", on: "YT" as const }];
  });
}

/** The newest uploads, as YouTube shows them now. An empty list when YouTube cannot be reached. */
export async function uploads(): Promise<Upload[]> {
  const read = async (id: string, page: string) => {
    try {
      const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, { cache: "no-store" });
      return r.ok ? parseFeed(await r.text()).map((u) => (page === MAIN ? u : { ...u, page })) : [];
    } catch { return []; }
  };
  return (await Promise.all(PAGES.flatMap((p) => (p.yt ? [read(p.yt, p.ig)] : [])))).flat();
}

/** The picture of an upload. Only a Short has the upright one. */
export const ytPic = (u: Pick<Upload, "id" | "kind">) => `https://i.ytimg.com/vi/${u.id}/${u.kind === "Short" ? "oar2" : "hq720"}.jpg`;

/** YouTube's data does not say what a Short is, but only a Short has an upright picture. Unknown stays "Video". */
export async function kindOf(id: string): Promise<string> {
  try {
    const r = await fetch(ytPic({ id, kind: "Short" }), { method: "HEAD", cache: "no-store" });
    return r.ok ? "Short" : r.status === 404 ? "Long video" : "Video";
  } catch { return "Video"; }
}

type Item = { id?: string; snippet?: { title?: string; publishedAt?: string }; statistics?: { viewCount?: string } };

/** Reads YouTube's answer to videos.list (snippet and statistics). A video with hidden statistics is left out. */
export function parseVideos(json: { items?: Item[] }): Upload[] {
  return (json.items ?? []).flatMap((v) => {
    const views = Number(v.statistics?.viewCount);
    if (!v.id || !v.snippet?.title || !v.snippet.publishedAt || !Number.isFinite(views)) return [];
    return [{ id: v.id, title: v.snippet.title, url: `https://www.youtube.com/watch?v=${v.id}`, day: new Date(v.snippet.publishedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), kind: "Video", on: "YT" as const, views }];
  });
}

/**
 * The channel's lifetime view total and the views of its 50 newest uploads, from YouTube's Data API. YOUTUBE_API_KEY is a key for
 * public data, not a login to the channel (D-33). A null total when the key is missing or refused. Costs 3 of the 10,000 free units a day.
 */
export async function ytViews(): Promise<{ total: number | null; posts: Upload[] }> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return { total: null, posts: [] };
  const get = async (path: string) => {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}`, { headers: { "X-goog-api-key": key }, cache: "no-store" });
    if (!r.ok) { console.error("youtube refused:", r.status, path.split("?")[0]); return null; }
    return r.json();
  };
  try {
    // The uploads playlist has the channel's id with UU in place of UC.
    const [ch, list] = await Promise.all([get(`channels?part=statistics&id=${CHANNEL}`), get(`playlistItems?part=contentDetails&maxResults=50&playlistId=UU${CHANNEL.slice(2)}`)]);
    const total = Number(ch?.items?.[0]?.statistics?.viewCount);
    const ids = ((list?.items ?? []) as { contentDetails?: { videoId?: string } }[]).map((i) => i.contentDetails?.videoId).filter(Boolean);
    const vids = ids.length ? await get(`videos?part=snippet,statistics&id=${ids.join(",")}`) : null;
    return { total: Number.isFinite(total) ? total : null, posts: vids ? parseVideos(vids) : [] };
  } catch (e) { console.error("youtube failed:", e); return { total: null, posts: [] }; }
}
