// A live post, its counts and the people behind it: shared by the Leaderboard and the Calendar.
// Pure functions only: this file is also run by `node --test lib/pieces.test.mjs`.
import { sameTitle } from "./instagram.ts";
import { isMain } from "./pages.ts";
import type { Video } from "./supabase";
import type { Upload } from "./youtube";

export type Job = "writer" | "presenter" | "editor" | "designer";
export const JOBS: Job[] = ["writer", "presenter", "editor", "designer"];
export type Credit = { source: "YT" | "IG"; post_id: string; job: Job; member_id: string };
/** What a job is called on a card. A carousel has no camera or edit: the designer slot holds whoever made it. */
export const jobName = (job: Job, kind: string) => ({ writer: "Script", presenter: "On camera", editor: "Edit", designer: kind === "Carousel" || kind === "Post" ? "Made by" : "Thumbnail" })[job];

/** Counts only grow, so when two sources disagree the higher one is the newer. */
const most = (a?: number | null, b?: number | null) => (a == null && b == null ? undefined : Math.max(a ?? 0, b ?? 0));

/** The saved posts and the ones just read, each once. The live reading has the better title and kind. */
export function merge(saved: Upload[], live: Upload[]): Upload[] {
  const all = new Map(saved.map((u) => [u.on + u.id, u]));
  for (const u of live) {
    const old = all.get(u.on + u.id);
    all.set(u.on + u.id, { ...old, ...u, views: most(old?.views, u.views), likes: most(old?.likes, u.likes), comments: most(old?.comments, u.comments) });
  }
  return [...all.values()];
}

type Tracked = Pick<Video, "title" | "live_url" | "writer_id" | "presenter_id" | "editor_id" | "designer_id">;
/** Is this live post the video we track? YouTube by its live link, Instagram by its title (our own page only: another page can use the same title). */
export const isOf = (v: Pick<Video, "title" | "live_url">, u: Upload) => (u.on === "YT" ? !!v.live_url?.includes(u.id) : isMain(u) && sameTitle(v.title, u.title));

/** Member ids by job: from the tracked video when there is one, else from the names a manager added to the post. */
export function peopleOf(u: Upload, videos: Tracked[], credits: Credit[]): Partial<Record<Job, string>> {
  const v = videos.find((x) => isOf(x, u));
  return Object.fromEntries(JOBS.flatMap((j) => {
    const id = v?.[`${j}_id`] ?? credits.find((c) => c.source === u.on && c.post_id === u.id && c.job === j)?.member_id;
    return id ? [[j, id]] : [];
  }));
}

/** 12400 gives "12.4K". */
export const short = (n: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);

/** Views on camera, per person, highest first. */
export function onCamera(posts: Upload[], videos: Tracked[], credits: Credit[]) {
  const by = new Map<string, { views: number; posts: number }>();
  for (const u of posts) {
    const id = peopleOf(u, videos, credits).presenter;
    if (!id || u.views === undefined) continue;
    const x = by.get(id) ?? { views: 0, posts: 0 };
    by.set(id, { views: x.views + u.views, posts: x.posts + 1 });
  }
  return [...by].map(([id, x]) => ({ id, ...x })).sort((a, b) => b.views - a.views);
}
