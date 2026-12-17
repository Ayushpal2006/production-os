import { plays } from "./instagram";
import { today } from "./supabase";
import { uploads, ytViews } from "./youtube";

/** Reads today's YouTube total and the views of recent uploads and Reels, and stores them. Used by the morning job and by "Refresh now". Never throws. */
export async function saveViews(sb: { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }> }, key: string) {
  try {
    const [yt, feed, ig] = await Promise.all([ytViews(), uploads(), plays()]);
    // The public feed knows a Short from a long video and needs no key, but holds only the 15 newest; the key adds the 50 newest.
    const posts = [...feed.map((u) => ({ ...u, views: yt.posts.find((p) => p.id === u.id)?.views ?? u.views })), ...yt.posts.filter((p) => !feed.some((u) => u.id === p.id)), ...ig]
      .map((p) => ({ source: p.on, post_id: p.id, title: p.title, url: p.url, day: p.day, kind: p.kind, views: p.views, likes: p.likes, comments: p.comments, page: p.page }));
    const { error } = await sb.rpc("save_views", { p_key: key, p_day: today(), p_yt_total: yt.total, p_posts: posts });
    return { error: error?.message, youtube: yt.total !== null, uploads: posts.length };
  } catch (e) { console.error("views failed:", e); return { error: "Views could not be read. Please try again.", youtube: false, uploads: 0 }; }
}
