// What is already live on Instagram. Unlike YouTube there is no public feed: Instagram answers only with the account's own key.
// INSTAGRAM_TOKEN (server only) comes from the Meta app dashboard: Instagram > API setup with Instagram business login > Generate token.
// shortcut: the key lasts 60 days and is renewed by hand; store and refresh it in the database if that gets forgotten.
import type { Upload } from "./youtube";

type Media = { id?: string; caption?: string; media_type?: string; media_product_type?: string; permalink?: string; timestamp?: string };

/** Reads Instagram's answer. The title is the first line of the caption. */
export function parsePosts(json: { data?: Media[] }): Upload[] {
  return (json.data ?? []).flatMap((m) => {
    if (!m.id || !m.permalink || !m.timestamp) return [];
    // Instagram writes the offset as +0000, which not every date reader accepts.
    const day = new Date(m.timestamp.replace(/([+-]\d\d)(\d\d)$/, "$1:$2")).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const kind = m.media_product_type === "REELS" ? "Reel" : m.media_type === "CAROUSEL_ALBUM" ? "Carousel" : "Post";
    return [{ id: m.id, title: (m.caption ?? "").split("\n")[0].trim().slice(0, 90) || "(no caption)", url: m.permalink, day, kind, on: "IG" as const }];
  });
}

/** The newest posts, refreshed hourly. Empty when no key is set; null when Instagram refuses the key (expired or removed). */
export async function posts(): Promise<Upload[] | null> {
  const key = process.env.INSTAGRAM_TOKEN;
  if (!key) return [];
  try {
    const r = await fetch("https://graph.instagram.com/me/media?fields=id,caption,media_type,media_product_type,permalink,timestamp&limit=50",
      { headers: { Authorization: `Bearer ${key}` }, next: { revalidate: 3600 } });
    if (!r.ok) { console.error("instagram refused:", r.status); return null; }
    return parsePosts(await r.json());
  } catch { return []; }
}
