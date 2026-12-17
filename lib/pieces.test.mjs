import assert from "node:assert/strict";
import test from "node:test";
import { isOf, merge, onCamera, peopleOf, short } from "./pieces.ts";
import { parseApify } from "./instagram.ts";
import { parseFeed } from "./youtube.ts";

const yt = { id: "abc", on: "YT", title: "One", url: "u", day: "2026-12-01", kind: "Short", views: 100 };
const ig = { id: "9", on: "IG", title: "GIGS: the menu", url: "u", day: "2026-12-02", kind: "Carousel", likes: 5 };
const video = { title: "One", live_url: "https://youtu.be/abc", writer_id: "w", presenter_id: "p", editor_id: null, designer_id: null };

test("merge keeps each post once, with the highest count and no lost reading", () => {
  const got = merge([yt, ig], [{ ...yt, title: "One, renamed", views: undefined }, { ...ig, likes: 8 }]);
  assert.equal(got.length, 2);
  assert.equal(got[0].title, "One, renamed");
  assert.equal(got[0].views, 100);
  assert.equal(got[1].likes, 8);
  assert.equal(got[1].views, undefined);
});
test("people come from the tracked video, else from the credits", () => {
  const credits = [{ source: "IG", post_id: "9", job: "designer", member_id: "a" }, { source: "YT", post_id: "abc", job: "editor", member_id: "e" }];
  assert.ok(isOf(video, yt));
  assert.ok(!isOf({ title: "x", live_url: null }, yt));
  assert.deepEqual(peopleOf(yt, [video], credits), { writer: "w", presenter: "p", editor: "e" });
  assert.deepEqual(peopleOf(ig, [video], credits), { designer: "a" });
  assert.deepEqual(onCamera([yt, ig], [video], credits), [{ id: "p", views: 100, posts: 1 }]);
});
test("short numbers", () => { assert.equal(short(12400), "12.4K"); assert.equal(short(950), "950"); });
test("the feed carries views; hidden likes are left out", () => {
  const [u] = parseFeed('<entry><yt:videoId>abc</yt:videoId><title>T</title><link rel="alternate" href="https://www.youtube.com/shorts/abc"/><published>2026-12-01T00:00:00+00:00</published><media:statistics views="4465"/></entry>');
  assert.equal(u.views, 4465);
  const [p] = parseApify([{ id: "1", url: "u", timestamp: "2026-12-01T00:00:00Z", type: "Sidecar", likesCount: -1, commentsCount: 3 }]);
  assert.equal(p.likes, undefined);
  assert.equal(p.comments, 3);
});
