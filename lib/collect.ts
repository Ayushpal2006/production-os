import { plays } from "./instagram";
import { today } from "./supabase";
import { shrink } from "./thumb";
import { kindOf, uploads, ytViews, type Upload } from "./youtube";

type Db = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data?: unknown; error: { message: string } | null }> };

/** Keeps a small copy of each Instagram picture we do not have yet. At most 60 a time; the rest come with the next reading. */
async function saveThumbs(sb: Db, key: string, ig: Upload[]) {
  const { data, error } = await sb.rpc("need_thumbs", { p_key: key, p_ids: ig.filter((u) => u.img).map((u) => u.id) });
  if (error) { console.error("need_thumbs:", error.message); return; }
  const need = ig.filter((u) => (data as string[]).includes(u.id)).slice(0, 60);
  for (let i = 0; i < need.length; i += 10) await Promise.all(need.slice(i, i + 10).map(async (u) => {
    const small = await shrink(u.img!);
    const r = small && await sb.rpc("save_thumb", { p_key: key, p_id: u.id, p_img: small.toString("base64") });
    if (!small || (r && r.error)) console.error("picture not saved:", u.id, r ? r.error?.message : "could not be read");
  }));
}

/** Reads today's YouTube total and the views of recent uploads and Reels, and stores them. Used by the morning job and by "Refresh now". Never throws. */
export async function saveViews(sb: Db, key: string) {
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
