import { after } from "next/server";
import type { Credit } from "./pieces";
import type { db } from "./supabase";
import { ytPic, type Upload } from "./youtube";

/** Our own copy of an Instagram picture (migration 0026). */
const igPic = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/thumbs/${path}`;

type Row = { source: "YT" | "IG"; post_id: string; title: string; url: string; day: string; kind: string; views: number | null; likes: number | null; comments: number | null; page?: string; thumb?: string | null };

/**
 * Every live post we know, on all our pages (`page`, see lib/pages.ts), as it was last saved (D-55). Every page shows these same numbers, and no page
 * waits for YouTube or Instagram: when the numbers are an hour old a new reading starts after the page is sent. `readAt` is missing before the first reading.
 */
export async function livePosts(sb: Awaited<ReturnType<typeof db>>): Promise<{ posts: Upload[]; credits: Credit[]; readAt?: string }> {
  const start = Date.now();
  const saved = await sb.rpc("posts_data");
  if (saved.error) console.error("posts_data:", saved.error.message);
  const d = saved.data as { posts: Row[]; credits: Credit[]; read_at?: string } | null;
  const posts = (d?.posts ?? []).map((r): Upload => ({ id: r.post_id, on: r.source, title: r.title, url: r.url, day: r.day, kind: r.kind, views: r.views ?? undefined, likes: r.likes ?? undefined, comments: r.comments ?? undefined, page: r.page,
    ...(r.source === "YT" ? { pic: ytPic({ id: r.post_id, kind: r.kind }) } : r.thumb ? { pic: igPic(r.thumb) } : {}) }));
  const at = d?.read_at ? Date.parse(d.read_at) : 0;
  console.log("posts:", posts.length, "in", Date.now() - start, "ms");
  if (d && Date.now() - at > 3600_000) after(async () => (await import("./collect")).readIfOld()); // loaded only now: the job needs the picture library, a page does not
  return { posts, credits: d?.credits ?? [], readAt: at > 0 ? d!.read_at : undefined };
}
