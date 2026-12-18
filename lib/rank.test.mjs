import assert from "node:assert/strict";
import test from "node:test";
import { MAIN, PAGES } from "./pages.ts";
import { byPage, group, pieces, plain } from "./rank.ts";

const u = (page, day, views, on = "IG") => ({ id: `${page}${day}${on}`, title: "t", url: "", kind: "Reel", on, day, page, views });

test("byPage: sums both platforms, keeps every page, and never turns a missing count into a zero", () => {
  const got = byPage([
    u(undefined, "2026-12-10", 100), u(undefined, "2026-12-11", undefined), u(undefined, "2026-11-01", 999),
    u("aiupdate.in", "2026-12-10", 300), u("aiupdate.in", "2026-12-10", 50, "YT"),
    u("forkcast.dev", "2026-12-12", undefined), u("cutaway.hindi", "2026-11-01", 70), u("someone.else", "2026-12-12", 5000),
  ], "2026-12-01");
  assert.equal(got.length, PAGES.length);
  assert.deepEqual(got.slice(0, 5).map((x) => [x.page.ig, x.posts, x.counted, x.views, x.read]), [
    ["aiupdate.in", 2, 2, 350, true], [MAIN, 2, 1, 100, true], ["forkcast.dev", 1, 0, undefined, true],
    ["cutaway.hindi", 0, 0, undefined, true], ["aiseekho.hq", 0, 0, undefined, false],
  ]);
  assert.equal(byPage([u("aiupdate.in", "2026-12-10", 0)], "")[0].views, 0);
});

test("pieces: a Short and its Reel are one row, the same title on another page is not", () => {
  const v = (id, on, title, views, o) => ({ id, on, title, views, url: "", day: "2026-12-10", kind: on === "YT" ? "Short" : "Reel", ...o });
  const got = pieces([
    v("r", "IG", "Day one to one day #reels", 300), v("s", "YT", "Day One To One Day 🚀 #shorts", 200), v("o", "IG", "Day one to one day", 450, { page: "aiupdate.in" }),
    v("n", "YT", "No count yet", undefined), v("c", "IG", "Day one to one day", 900, { kind: "Carousel" }),
  ], "views");
  assert.deepEqual(got.map((p) => [p.id, p.n, p.parts.map((x) => x.on).join()]), [["IGc", 900, "IG"], ["IGr", 500, "YT,IG"], ["IGo", 450, "IG"]]);
});

test("plain titles", () => {
  assert.equal(plain("A ₹7,000 Brand Deal Taught Me 🚀 #NishantChahar #DayOne"), "A ₹7,000 Brand Deal Taught Me");
  assert.equal(plain("#shorts"), "#shorts");
});

test("group: the posts of a video we track are one piece, on the day the first went out", () => {
  const video = { title: "Working title", live_url: "https://youtu.be/s" };
  const v = (id, on, title, day, kind) => ({ id, on, title, url: "", day, kind, views: 10 });
  const got = group([v("s", "YT", "The real title", "2026-12-11", "Short"), v("r", "IG", "Working title #reels", "2026-12-10", "Reel"), v("x", "IG", "Something else", "2026-12-12", "Reel")], [video]);
  assert.deepEqual(got.map((p) => [p.parts.map((x) => x.id).join(), p.day, p.video === video]), [["s,r", "2026-12-10", true], ["x", "2026-12-12", false]]);
  assert.equal(pieces(got.flatMap((p) => p.parts), "views", [video])[0].n, 20);
});
