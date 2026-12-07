// What is already live on Instagram (D-29). Tried in order, the first that answers wins:
// 1. INSTAGRAM_TOKEN, the account's own Meta key (D-28), if one is ever set. Made in the Meta app dashboard: Instagram > API setup with Instagram business login > Generate token.
// 2. Instagram's public profile data, no key. Free, but Instagram often blocks server addresses.
// 3. APIFY_TOKEN: the last finished run of apify/instagram-post-scraper, which Apify's own scheduler starts twice a day. Reading a finished run costs nothing.
// shortcut: the Meta key lasts 60 days and is renewed by hand; store and refresh it in the database if that gets forgotten.
import type { Upload } from "./youtube";

const HANDLE = "theskilledbrains";

/** One card. The title is the first line of the caption; `at` is seconds or a date string. */
function upload(id: string, caption: string | undefined, url: string, at: string | number, kind: string): Upload {
  // Instagram writes the offset as +0000, which not every date reader accepts.
  const when = typeof at === "number" ? new Date(at * 1000) : new Date(at.replace(/([+-]\d\d)(\d\d)$/, "$1:$2"));
  return { id, title: (caption ?? "").split("\n")[0].trim().slice(0, 90) || "(no caption)", url, day: when.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), kind, on: "IG" };
}

type Media = { id?: string; caption?: string; media_type?: string; media_product_type?: string; permalink?: string; timestamp?: string };

/** Reads the Meta API answer (INSTAGRAM_TOKEN). */
export function parsePosts(json: { data?: Media[] }): Upload[] {
  return (json.data ?? []).flatMap((m) => {
    if (!m.id || !m.permalink || !m.timestamp) return [];
    const kind = m.media_product_type === "REELS" ? "Reel" : m.media_type === "CAROUSEL_ALBUM" ? "Carousel" : "Post";
    return [upload(m.id, m.caption, m.permalink, m.timestamp, kind)];
  });
}

type Node = { id?: string; shortcode?: string; taken_at_timestamp?: number; product_type?: string; __typename?: string; edge_media_to_caption?: { edges?: { node?: { text?: string } }[] } };

/** Reads Instagram's public profile answer. */
export function parseProfile(json: { data?: { user?: { edge_owner_to_timeline_media?: { edges?: { node?: Node }[] } } } }): Upload[] {
  return (json.data?.user?.edge_owner_to_timeline_media?.edges ?? []).flatMap(({ node: n }) => {
    if (!n?.id || !n.shortcode || !n.taken_at_timestamp) return [];
    const kind = n.product_type === "clips" ? "Reel" : n.__typename === "GraphSidecar" ? "Carousel" : "Post";
    return [upload(n.id, n.edge_media_to_caption?.edges?.[0]?.node?.text, `https://www.instagram.com/${kind === "Reel" ? "reel" : "p"}/${n.shortcode}/`, n.taken_at_timestamp, kind)];
  });
}

type Item = { id?: string; caption?: string; url?: string; timestamp?: string; type?: string; productType?: string };

/** Reads one Apify result list (apify/instagram-post-scraper). */
export function parseApify(items: Item[]): Upload[] {
  return (Array.isArray(items) ? items : []).flatMap((m) => {
    if (!m.id || !m.url || !m.timestamp) return [];
    const kind = m.productType === "clips" || m.type === "Video" ? "Reel" : m.type === "Sidecar" ? "Carousel" : "Post";
    return [upload(m.id, m.caption, m.url, m.timestamp, kind)];
  });
}

/** True when a live post and a planned video are the same piece, judged by title (letters and digits only). */
export function sameTitle(a: string, b: string): boolean {
  const n = (s: string) => s.slice(0, 90).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  return !!n(a) && n(a) === n(b);
}

const hourly = { next: { revalidate: 3600 } };

async function viaToken(key: string): Promise<Upload[] | null> {
  const r = await fetch("https://graph.instagram.com/me/media?fields=id,caption,media_type,media_product_type,permalink,timestamp&limit=50",
    { headers: { Authorization: `Bearer ${key}` }, ...hourly });
  if (!r.ok) { console.error("instagram refused:", r.status); return null; }
  return parsePosts(await r.json());
}

async function viaPublic(): Promise<Upload[]> {
  // shortcut: sends the app id Instagram's own website sends; if Instagram changes or blocks it this returns nothing and Apify takes over.
  const r = await fetch(`https://www.instagram.com/api/v1/users/web_profile_info/?username=${HANDLE}`,
    { headers: { "x-ig-app-id": "936619743392459", "User-Agent": "Mozilla/5.0" }, ...hourly });
  return r.ok ? parseProfile(await r.json()) : [];
}

async function viaApify(key: string): Promise<Upload[]> {
  const r = await fetch("https://api.apify.com/v2/acts/apify~instagram-post-scraper/runs/last/dataset/items?status=SUCCEEDED&clean=true",
    { headers: { Authorization: `Bearer ${key}` }, ...hourly });
  if (!r.ok) { console.error("apify refused:", r.status); return []; }
  return parseApify(await r.json());
}

/** The newest posts, refreshed hourly. Empty when nothing answers; null only when the Meta key is set and refused (expired or removed). */
export async function posts(): Promise<Upload[] | null> {
  const meta = process.env.INSTAGRAM_TOKEN, apify = process.env.APIFY_TOKEN;
  try {
    if (meta) return await viaToken(meta);
    const open = await viaPublic().catch(() => []);
    return open.length || !apify ? open : await viaApify(apify);
  } catch { return []; }
}
