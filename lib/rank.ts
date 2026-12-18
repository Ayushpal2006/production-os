// Sums for the Leaderboard and the Calendar: one piece counted once, and which of our pages got the most views. Pure: also run by `node --test lib/rank.test.mjs`.
import { sameTitle } from "./instagram.ts";
import { PAGES, pageOf, type Page } from "./pages.ts";
import { isOf, type Tracked } from "./pieces.ts";
import type { Upload } from "./youtube";

/** Every page with its posts since `from`, most views first. `views` is missing when no post in the period has a count, `read` is false when we have no post of the page from any day. */
export function byPage(posts: Upload[], from: string, pages: Page[] = PAGES) {
  return pages.map((page) => {
    const all = posts.filter((u) => pageOf(u)?.ig === page.ig);
    const list = all.filter((u) => u.day >= from), counted = list.filter((u) => u.views !== undefined);
    return { page, read: !!all.length, posts: list.length, counted: counted.length, views: counted.length ? counted.reduce((n, u) => n + u.views!, 0) : undefined };
  }).sort((a, b) => (b.views ?? -1) - (a.views ?? -1) || b.posts - a.posts || Number(b.read) - Number(a.read));
}

/** A title without its hashtags and emoji, which are for the feed and not for a list. */
export const plain = (t: string) => t.replace(/#[\p{L}\p{N}_]+/gu, "").replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim() || t;

/** One thing we made, wherever it is posted. `day` is the day it first went out. `video` when we track it in TSB Studio. */
type Link = Pick<Tracked, "title" | "live_url">;
export type Group<V = Link> = { id: string; title: string; parts: Upload[]; day: string; video?: V };
export type Piece = Group & { n: number };

/**
 * The one rule for "what is one piece", used by the Leaderboard and the Calendar alike, so their numbers agree (D-55). Posts are one piece when they
 * belong to the same video we track, or are the same title on the same page on YouTube and on Instagram (a Short and its Reel). A carousel stands alone.
 */
export function group<V extends Link>(posts: Upload[], videos: V[] = []): Group<V>[] {
  const out: Group<V>[] = [];
  for (const u of posts) {
    const v = videos.find((x) => isOf(x, u));
    const twin = out.find((p) => (v && p.video === v) || (u.kind !== "Carousel" && p.parts.every((x) => x.on !== u.on && x.kind !== "Carousel" && pageOf(x) === pageOf(u) && sameTitle(x.title, u.title))));
    if (twin) { twin.parts.push(u); twin.video ??= v; if (u.day < twin.day) twin.day = u.day; } else out.push({ id: u.on + u.id, title: plain(u.title), parts: [u], day: u.day, video: v });
  }
  // YouTube first: it has the link with the better title and a thumbnail.
  for (const p of out) p.parts.sort((a, b) => (a.on === b.on ? 0 : a.on === "YT" ? -1 : 1));
  return out;
}

/** One row per piece, highest first, with its counts added. Posts without the count are left out. */
export function pieces(posts: Upload[], by: "views" | "likes", videos: Link[] = []): Piece[] {
  return group(posts.filter((u) => u[by] !== undefined), videos).map((p) => ({ ...p, n: p.parts.reduce((n, u) => n + u[by]!, 0) })).sort((a, b) => b.n - a.n);
}
