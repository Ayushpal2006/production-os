// YouTube tells us the moment a video is published (WebSub, public, no login). Pure parts are tested by `node --test lib/hub.test.mjs`.
import { createHmac, timingSafeEqual } from "node:crypto";
import { PAGES } from "./pages.ts";

const FEED = "https://www.youtube.com/feeds/videos.xml?channel_id=";
const topics = () => PAGES.flatMap((p) => (p.yt ? [FEED + p.yt] : []));
export const isOurs = (topic: string | null) => !!topic && topics().includes(topic);

/** The word YouTube's hub signs each message with. Made from the job key, so there is no extra secret to keep. */
const word = (key: string) => createHmac("sha256", key).update("youtube-hub").digest("hex");
export function signed(body: string, header: string | null, key: string): boolean {
  const want = Buffer.from(`sha1=${createHmac("sha1", word(key)).update(body).digest("hex")}`), got = Buffer.from(header ?? "");
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Asks for the messages of every channel. A subscription ends after ten days at most, so the morning job asks again each day. */
export async function subscribe(origin: string, key: string): Promise<boolean> {
  const all = await Promise.all(topics().map(async (topic) => {
    try {
      const r = await fetch("https://pubsubhubbub.appspot.com/subscribe", { method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000),
        body: new URLSearchParams({ "hub.mode": "subscribe", "hub.topic": topic, "hub.callback": `${origin}/api/hook/youtube`, "hub.verify": "async", "hub.lease_seconds": "864000", "hub.secret": word(key) }) });
      if (!r.ok) console.error("youtube hub refused:", r.status);
      return r.ok;
    } catch { console.error("youtube hub did not answer"); return false; }
  }));
  return all.every(Boolean);
}
