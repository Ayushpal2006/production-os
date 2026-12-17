// Sums for the Leaderboard: one piece counted once, and which of our pages got the most views. Pure: also run by `node --test lib/rank.test.mjs`.
import { sameTitle } from "./instagram.ts";
import { PAGES, pageOf, type Page } from "./pages.ts";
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

export type Piece = { id: string; title: string; parts: Upload[]; n: number };
/** One row per piece, highest first: a Short and the Reel of the same video on the same page are one piece, and their counts are added. Posts without the count are left out. */
export function pieces(posts: Upload[], by: "views" | "likes"): Piece[] {
  const out: Piece[] = [];
  for (const u of posts) {
    if (u[by] === undefined) continue;
    const twin = u.kind === "Carousel" ? undefined : out.find((p) => p.parts.every((x) => x.on !== u.on && x.kind !== "Carousel" && pageOf(x) === pageOf(u) && sameTitle(x.title, u.title)));
    if (twin) { twin.parts.push(u); twin.n += u[by]!; } else out.push({ id: u.on + u.id, title: plain(u.title), parts: [u], n: u[by]! });
  }
  // YouTube first: it has the link with the better title and a thumbnail.
  for (const p of out) p.parts.sort((a, b) => (a.on === b.on ? 0 : a.on === "YT" ? -1 : 1));
  return out.sort((a, b) => b.n - a.n);
}
