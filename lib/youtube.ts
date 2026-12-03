// What is already live on the channel, from YouTube's public feed (no key needed). About the 15 newest uploads.
const FEED = "https://www.youtube.com/feeds/videos.xml?channel_id=UCQepwC7BNXg-QLWDmYNtf1g";

/** One thing already live on an account. `kind` is the label on the card; `day` is the date in India. */
export type Upload = { id: string; title: string; url: string; day: string; kind: string; on: "YT" | "IG" };

const text = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&");

/** Reads the feed XML. `day` is the upload date in India. */
export function parseFeed(xml: string): Upload[] {
  return xml.split("<entry>").slice(1).flatMap((e) => {
    const g = (re: RegExp) => e.match(re)?.[1];
    const id = g(/<yt:videoId>([^<]+)</), title = g(/<title>([^<]*)</), at = g(/<published>([^<]+)</), url = g(/<link rel="alternate" href="([^"]+)"/);
    if (!id || !title || !at || !url) return [];
    return [{ id, title: text(title), url, day: new Date(at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), kind: url.includes("/shorts/") ? "Short" : "Long video", on: "YT" as const }];
  });
}

/** The newest uploads, refreshed hourly. An empty list when YouTube cannot be reached: the calendar still shows our own plan. */
export async function uploads(): Promise<Upload[]> {
  try {
    const r = await fetch(FEED, { next: { revalidate: 3600 } });
    return r.ok ? parseFeed(await r.text()) : [];
  } catch { return []; }
}
