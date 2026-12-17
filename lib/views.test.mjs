import assert from "node:assert/strict";
import test from "node:test";
import { gained, lastDay, sumOf } from "./views.ts";
import { parseVideos } from "./youtube.ts";

const r = (day, yt_total) => ({ day, yt_total });

test("last day of a month", () => {
  assert.equal(lastDay("2026-12"), "2026-12-31");
  assert.equal(lastDay("2027-02"), "2027-02-28");
  assert.equal(lastDay("2028-02"), "2028-02-29");
});

test("views gained in a range come from the morning readings", () => {
  const all = [r("2026-11-30", 900), r("2026-12-01", 1000), r("2026-12-02", 1100), r("2026-12-31", 4000), r("2027-01-01", 4200)];
  // December: the reading on 1 Jan holds everything up to 31 Dec.
  assert.deepEqual(gained(all, "2026-12-01", "2026-12-31"), { views: 3200, from: "2026-12-01", to: "2027-01-01" });
  // A month still running ends at the newest reading.
  assert.deepEqual(gained(all.slice(0, 3), "2026-12-01", "2026-12-31"), { views: 100, from: "2026-12-01", to: "2026-12-02" });
  // Counting began inside the range.
  assert.deepEqual(gained([r("2026-12-09", 500), r("2026-12-10", 650)], "2026-12-01", "2026-12-31"), { views: 150, from: "2026-12-09", to: "2026-12-10" });
  assert.deepEqual(gained([r("2026-12-09", 500)], "2026-12-01", "2026-12-31"), { views: 0, from: "2026-12-09", to: "2026-12-09" });
  assert.equal(gained([], "2026-12-01", "2026-12-31"), null);
  assert.equal(gained(all, "2027-02-01", "2027-02-28"), null);
});

test("views of uploads published in a range, per platform", () => {
  const posts = [{ on: "IG", day: "2026-12-03", views: 10 }, { on: "IG", day: "2026-11-30", views: 99 }, { on: "YT", day: "2026-12-03", views: 7 }, { on: "IG", day: "2026-12-31" }];
  assert.equal(sumOf(posts, "IG", "2026-12-01", "2026-12-31"), 10);
  assert.equal(sumOf(posts, "YT", "2026-12-01", "2026-12-31"), 7);
  assert.equal(sumOf(posts, "YT", "2026-11-01", "2026-11-30"), undefined, "no count is not zero");
  assert.equal(sumOf([{ on: "IG", day: "2026-12-31" }], "IG", "2026-12-01", "2026-12-31"), undefined);
});

test("YouTube videos: views as numbers, the date in India, hidden counts skipped", () => {
  const got = parseVideos({ items: [
    { id: "abc", snippet: { title: "One", publishedAt: "2026-12-08T20:00:00Z" }, statistics: { viewCount: "1234" } },
    { id: "hid", snippet: { title: "Hidden", publishedAt: "2026-12-08T20:00:00Z" }, statistics: {} },
  ] });
  assert.deepEqual(got, [{ id: "abc", title: "One", url: "https://www.youtube.com/watch?v=abc", day: "2026-12-09", kind: "Video", on: "YT", views: 1234 }]);
});
