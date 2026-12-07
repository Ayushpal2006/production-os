import assert from "node:assert/strict";
import test from "node:test";
import { parseApify, parsePosts, parseProfile, sameTitle } from "./instagram.ts";

test("public profile answer becomes cards", () => {
  const node = (o) => ({ node: { id: "1", shortcode: "abc", taken_at_timestamp: 1796668200, edge_media_to_caption: { edges: [{ node: { text: "Hook line\nrest" } }] }, ...o } });
  const got = parseProfile({ data: { user: { edge_owner_to_timeline_media: { edges: [node({ product_type: "clips" }), node({ id: "2", __typename: "GraphSidecar" }), { node: { id: "3" } }] } } } });
  // 1796668200 is 2026-12-07 18:30 UTC, which is already 8 December in India.
  assert.deepEqual(got[0], { id: "1", title: "Hook line", url: "https://www.instagram.com/reel/abc/", day: "2026-12-08", kind: "Reel", on: "IG" });
  assert.equal(got[1].kind, "Carousel");
  assert.equal(got[1].url, "https://www.instagram.com/p/abc/");
  assert.equal(got.length, 2);
  assert.deepEqual(parseProfile({}), []);
});

test("apify result becomes cards", () => {
  const got = parseApify([
    { id: "1", type: "Video", caption: "A reel", url: "https://www.instagram.com/p/x/", timestamp: "2026-12-06T04:00:00.000Z" },
    { id: "2", type: "Sidecar", url: "https://www.instagram.com/p/y/", timestamp: "2026-12-06T04:00:00.000Z" },
    { id: "3", type: "Image" },
  ]);
  assert.deepEqual(got.map((u) => [u.kind, u.title, u.day]), [["Reel", "A reel", "2026-12-06"], ["Carousel", "(no caption)", "2026-12-06"]]);
  assert.deepEqual(parseApify({ error: "x" }), []);
});

test("meta answer still reads", () => {
  const got = parsePosts({ data: [{ id: "1", media_product_type: "REELS", permalink: "https://i/r", timestamp: "2026-12-06T04:00:00+0000" }] });
  assert.equal(got[0].kind, "Reel");
  assert.equal(got[0].day, "2026-12-06");
});

test("same piece is matched by title", () => {
  assert.equal(sameTitle("3 AI tools, free!", "3 ai tools free"), true);
  assert.equal(sameTitle("3 AI tools", "4 AI tools"), false);
  assert.equal(sameTitle("(…)", "!!"), false);
});
