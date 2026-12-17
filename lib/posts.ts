import { posts } from "./instagram";
import { merge, type Credit } from "./pieces";
import type { db } from "./supabase";
import { uploads, ytPic, type Upload } from "./youtube";

/** Our own copy of an Instagram picture (migration 0026). */
const igPic = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/thumbs/${path}`;

type Row = { source: "YT" | "IG"; post_id: string; title: string; url: string; day: string; kind: string; views: number | null; likes: number | null; comments: number | null; page?: string; thumb?: string | null };

/** Every live post we know, on all our pages (`page`, see lib/pages.ts): the saved readings plus what YouTube and Instagram show now (read at most once an hour). `igDown` when the Instagram key was refused. */
export async function livePosts(sb: Awaited<ReturnType<typeof db>>): Promise<{ posts: Upload[]; credits: Credit[]; igDown: boolean }> {
  const [saved, yt, ig] = await Promise.all([sb.rpc("posts_data"), uploads(), posts()]);
  if (saved.error) console.error("posts_data:", saved.error.message);
  const d = saved.data as { posts: Row[]; credits: Credit[] } | null;
  const rows = (d?.posts ?? []).map((r): Upload => ({ id: r.post_id, on: r.source, title: r.title, url: r.url, day: r.day, kind: r.kind, views: r.views ?? undefined, likes: r.likes ?? undefined, comments: r.comments ?? undefined, page: r.page, ...(r.thumb ? { pic: igPic(r.thumb) } : {}) }));
  const all = merge(rows, [...yt, ...(ig ?? [])]).map((u): Upload => ({ ...u, pic: u.on === "YT" ? ytPic(u) : u.pic }));
  return { posts: all, credits: d?.credits ?? [], igDown: ig === null };
}
