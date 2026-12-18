import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { plays } from "./instagram";
import { today } from "./supabase";
import { shrink } from "./thumb";
import { kindOf, uploads, ytViews, type Upload } from "./youtube";

/** Copies each Instagram picture we do not have yet into our own storage. At most 60 a time; the rest come with the next reading. */
async function saveThumbs(sb: SupabaseClient, key: string, ig: Upload[]) {
  const { data, error } = await sb.rpc("need_thumbs", { p_key: key, p_ids: ig.filter((u) => u.img).map((u) => u.id) });
  if (error) { console.error("need_thumbs:", error.message); return; }
  const need = ig.filter((u) => (data as string[]).includes(u.id)).slice(0, 60);
  const copy = async (u: Upload) => {
    const small = await shrink(u.img!);
    if (!small) return "could not be read";
    const slot = await sb.rpc("reserve_thumb", { p_key: key, p_id: u.id });
    if (slot.error) return slot.error.message;
    const up = await sb.storage.from("thumbs").upload(slot.data as string, small, { contentType: "image/webp", cacheControl: "31536000" });
    return (up.error ?? (await sb.rpc("save_thumb", { p_key: key, p_path: slot.data })).error)?.message;
  };
  for (let i = 0; i < need.length; i += 10) await Promise.all(need.slice(i, i + 10).map(async (u) => { const bad = await copy(u); if (bad) console.error("picture not saved:", u.id, bad); }));
}

/** Reads today's YouTube total and the views of recent uploads and Reels, and stores them. Used by the morning job and by "Refresh now". Never throws. */
export async function saveViews(sb: SupabaseClient, key: string) {
  try {
    const [yt, feed, ig] = await Promise.all([ytViews(), uploads(), plays()]);
    // The public feed knows a Short from a long video and needs no key, but holds only the 15 newest; the key adds the 50 newest.
    const older = await Promise.all(yt.posts.filter((p) => !feed.some((u) => u.id === p.id)).map(async (p) => ({ ...p, kind: await kindOf(p.id) })));
    const posts = [...feed.map((u) => ({ ...u, views: yt.posts.find((p) => p.id === u.id)?.views ?? u.views })), ...older, ...ig]
      .map((p) => ({ source: p.on, post_id: p.id, title: p.title, url: p.url, day: p.day, kind: p.kind, views: p.views, likes: p.likes, comments: p.comments, page: p.page }));
    const { error } = await sb.rpc("save_views", { p_key: key, p_day: today(), p_yt_total: yt.total, p_posts: posts });
    if (!error) await saveThumbs(sb, key, ig);
    return { error: error?.message, youtube: yt.total !== null, uploads: posts.length };
  } catch (e) { console.error("views failed:", e); return { error: "Views could not be read. Please try again.", youtube: false, uploads: 0 }; }
}

const job = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });

/** Something new is out: take a new reading, so it shows at once. Called by the two hooks. */
export async function readNow(key: string) {
  console.log("read now:", JSON.stringify(await saveViews(job(), key)));
}

/** A page found the numbers an hour old. The database lets one caller through, so many pages opened together start one reading. Runs after the page is sent. */
export async function readIfOld() {
  const key = process.env.CRON_SECRET;
  if (!key) return;
  try {
    const sb = job(), { data, error } = await sb.rpc("claim_read", { p_key: key });
    if (error) console.error("claim_read:", error.message);
    else if (data) console.log("read, an hour old:", JSON.stringify(await saveViews(sb, key)));
  } catch (e) { console.error("read failed:", e); }
}
