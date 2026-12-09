import { plays } from "./instagram";
import { today } from "./supabase";
import { ytViews } from "./youtube";

/** Reads today's YouTube total and the views of recent uploads and Reels, and stores them. Used by the morning job and by "Refresh now". Never throws. */
export async function saveViews(sb: { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }> }, key: string) {
  try {
    const [yt, ig] = await Promise.all([ytViews(), plays()]);
    const posts = [...yt.posts, ...ig].filter((p) => typeof p.views === "number")
      .map((p) => ({ source: p.on, post_id: p.id, title: p.title, url: p.url, day: p.day, kind: p.kind, views: p.views }));
    const { error } = await sb.rpc("save_views", { p_key: key, p_day: today(), p_yt_total: yt.total, p_posts: posts });
    return { error: error?.message, youtube: yt.total !== null, uploads: posts.length };
  } catch (e) { console.error("views failed:", e); return { error: "Views could not be read. Please try again.", youtube: false, uploads: 0 }; }
}
