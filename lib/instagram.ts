// What is already live on Instagram (D-29). Tried in order, the first that answers wins:
// 1. INSTAGRAM_TOKEN, the account's own Meta key (D-28), if one is ever set. Made in the Meta app dashboard: Instagram > API setup with Instagram business login > Generate token.
// 2. Instagram's public profile data, no key. Free, but Instagram often blocks server addresses.
// 3. APIFY_TOKEN: the last finished runs of apify/instagram-post-scraper. Apify's own scheduler starts them: our page twice a day, the other pages twice a week. Reading a finished run costs nothing.
// shortcut: the Meta key lasts 60 days and is renewed by hand; store and refresh it in the database if that gets forgotten.
import { MAIN as HANDLE, PAGES } from "./pages.ts";
import type { Upload } from "./youtube";

/** The card title from a caption. Our carousels open with the call to action ("Comment GIGS and we'll send…"), which reads alike on every card, so the keyword leads and the offer follows. */
export function title(caption: string | undefined | null): string {
  const lines = (caption ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const next = lines.slice(1).find((l) => !l.startsWith("#"));
  // "Save this post…" says nothing about the piece, so the line after it is read instead.
  const line = /^(save|share|follow|like|tag)\b/i.test(lines[0] ?? "") && next ? next : lines[0] ?? "";
  const m = line.match(/^comment\s+["“']?([\w-]+)["”']?\s+and\s+we(?:['’]ll| will)\s+(?:dm|send)\s+(?:you\s+)?(.+)$/i);
  const t = m ? `${m[1].toUpperCase()}: ${m[2]}` : line;
  return t.slice(0, 90) || "(no caption)";
}

/** A count Instagram gave us. It sends -1 for likes the account hides. */
const count = (k: "views" | "likes" | "comments", n?: number) => (typeof n === "number" && n >= 0 ? { [k]: n } : {});

const img = (url?: string) => (url ? { img: url } : {});

/** One card. `at` is seconds or a date string. */
function upload(id: string, caption: string | undefined, url: string, at: string | number, kind: string, views?: number, likes?: number, comments?: number): Upload {
  // Instagram writes the offset as +0000, which not every date reader accepts.
  const when = typeof at === "number" ? new Date(at * 1000) : new Date(at.replace(/([+-]\d\d)(\d\d)$/, "$1:$2"));
  return { id, title: title(caption), url, day: when.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), kind, on: "IG", ...count("views", views), ...count("likes", likes), ...count("comments", comments) };
}

type Media = { media_url?: string; thumbnail_url?: string; id?: string; caption?: string; media_type?: string; media_product_type?: string; permalink?: string; timestamp?: string };

/** Reads the Meta API answer (INSTAGRAM_TOKEN). */
export function parsePosts(json: { data?: Media[] }): Upload[] {
  return (json.data ?? []).flatMap((m) => {
    if (!m.id || !m.permalink || !m.timestamp) return [];
    const kind = m.media_product_type === "REELS" ? "Reel" : m.media_type === "CAROUSEL_ALBUM" ? "Carousel" : "Post";
    return [{ ...upload(m.id, m.caption, m.permalink, m.timestamp, kind), ...img(m.thumbnail_url ?? m.media_url) }];
  });
}

type Node = { display_url?: string; id?: string; shortcode?: string; taken_at_timestamp?: number; product_type?: string; __typename?: string; video_view_count?: number; edge_media_to_comment?: { count?: number }; edge_media_preview_like?: { count?: number }; edge_media_to_caption?: { edges?: { node?: { text?: string } }[] } };

/** Reads Instagram's public profile answer. */
export function parseProfile(json: { data?: { user?: { edge_owner_to_timeline_media?: { edges?: { node?: Node }[] } } } }): Upload[] {
  return (json.data?.user?.edge_owner_to_timeline_media?.edges ?? []).flatMap(({ node: n }) => {
    if (!n?.id || !n.shortcode || !n.taken_at_timestamp) return [];
    const kind = n.product_type === "clips" ? "Reel" : n.__typename === "GraphSidecar" ? "Carousel" : "Post";
    return [{ ...upload(n.id, n.edge_media_to_caption?.edges?.[0]?.node?.text, `https://www.instagram.com/${kind === "Reel" ? "reel" : "p"}/${n.shortcode}/`, n.taken_at_timestamp, kind, n.video_view_count, n.edge_media_preview_like?.count, n.edge_media_to_comment?.count), ...img(n.display_url) }];
  });
}

type Item = { displayUrl?: string; ownerUsername?: string; id?: string; caption?: string; url?: string; timestamp?: string; type?: string; productType?: string; videoPlayCount?: number; videoViewCount?: number; likesCount?: number; commentsCount?: number };

/** Reads one Apify result list (apify/instagram-post-scraper). A post by an account that is not ours is left out; one without a name is ours. */
export function parseApify(items: Item[]): Upload[] {
  return (Array.isArray(items) ? items : []).flatMap((m) => {
    const page = m.ownerUsername?.toLowerCase() ?? HANDLE;
    if (!m.id || !m.url || !m.timestamp || !PAGES.some((p) => p.ig === page)) return [];
    const kind = m.productType === "clips" || m.type === "Video" ? "Reel" : m.type === "Sidecar" ? "Carousel" : "Post";
    return [{ ...upload(m.id, m.caption, m.url, m.timestamp, kind, m.videoPlayCount ?? m.videoViewCount, m.likesCount, m.commentsCount), ...img(m.displayUrl), ...(page === HANDLE ? {} : { page }) }];
  });
}

/** True when two titles are the same piece: hashtags, case and punctuation are ignored. */
export function sameTitle(a: string, b: string): boolean {
  const n = (s: string) => s.replace(/#[\p{L}\p{N}_]+/gu, "").slice(0, 90).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const [x, y] = [n(a), n(b)].sort((p, q) => p.length - q.length);
  // Instagram cuts a long first line, so the shorter title may be the start of the longer one.
  return !!x && (x === y || (x.length >= 20 && y.startsWith(x)));
}

// Read again after an hour, or at once when a post comes out: readNow() in collect.ts drops everything tagged "posts".
const hourly = { next: { revalidate: 3600, tags: ["posts"] } };

async function viaToken(key: string): Promise<Upload[] | null> {
  const r = await fetch("https://graph.instagram.com/me/media?fields=id,caption,media_type,media_product_type,permalink,timestamp,media_url,thumbnail_url&limit=50",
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
  const get = async (path: string) => {
    const r = await fetch(`https://api.apify.com/v2/${path}`, { headers: { Authorization: `Bearer ${key}` }, ...hourly });
    if (!r.ok) { console.error("apify refused:", r.status); return null; }
    return r.json();
  };
  // Four runs, not one: our page and the other pages are separate runs. The morning job saves what it reads, so an older run is already stored.
  const runs = ((await get("acts/apify~instagram-post-scraper/runs?status=SUCCEEDED&desc=1&limit=4"))?.data?.items ?? []) as { defaultDatasetId?: string }[];
  const lists = await Promise.all(runs.map((r) => (r.defaultDatasetId ? get(`datasets/${encodeURIComponent(r.defaultDatasetId)}/items?clean=true`) : null)));
  // Newest first, so the first time a post is seen is its latest count. A run without view counts never hides one that has them.
  const all = new Map<string, Upload>();
  for (const u of lists.flatMap((l) => (l ? parseApify(l) : []))) all.set(u.id, { ...u, ...all.get(u.id) });
  return [...all.values()];
}

/** True for a run of our own Apify account that finished in the last quarter of an hour. */
export async function isFreshRun(id: unknown): Promise<boolean> {
  const key = process.env.APIFY_TOKEN;
  if (!key || typeof id !== "string" || !/^[A-Za-z0-9]{10,30}$/.test(id)) return false;
  try {
    // The list of our own runs, not the run by its id: Apify can show a run of another account to anyone who knows the id.
    const r = await fetch("https://api.apify.com/v2/actor-runs?desc=1&limit=10&status=SUCCEEDED", { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
    const runs = r.ok ? ((await r.json()).data?.items ?? []) as { id: string; finishedAt?: string }[] : [];
    return runs.some((x) => x.id === id && !!x.finishedAt && Date.now() - Date.parse(x.finishedAt) < 15 * 60_000);
  } catch { return false; }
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

/** Recent posts with their play counts, for the Views page. Apify first: its run holds more posts and the play count Instagram shows; the public profile has only the newest dozen. Carousels and photos carry no count. */
export async function plays(): Promise<Upload[]> {
  const apify = process.env.APIFY_TOKEN;
  try {
    const got = apify ? await viaApify(apify) : [];
    return got.length ? got : await viaPublic();
  } catch { return []; }
}

/** This month's Apify spend against its cap, or null when Apify is not in use or does not answer. Instagram cards stop when the cap is reached. */
export async function apifyCredit(): Promise<{ used: number; max: number; resets: string } | null> {
  const key = process.env.APIFY_TOKEN;
  if (!key || process.env.INSTAGRAM_TOKEN) return null;
  try {
    const r = await fetch("https://api.apify.com/v2/users/me/limits", { headers: { Authorization: `Bearer ${key}` }, ...hourly });
    if (!r.ok) return null;
    const d = (await r.json()).data;
    const used = d?.current?.monthlyUsageUsd, max = d?.limits?.maxMonthlyUsageUsd, end = d?.monthlyUsageCycle?.endAt;
    return typeof used === "number" && typeof max === "number" && max > 0 && typeof end === "string" ? { used, max, resets: end.slice(0, 10) } : null;
  } catch { return null; }
}
