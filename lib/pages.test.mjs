import assert from "node:assert/strict";
import test from "node:test";
import { MAIN, PAGES, isMain, pageOf } from "./pages.ts";

test("pages: no account twice, YouTube ids are channel ids, an unnamed post is ours", () => {
  const igs = PAGES.map((p) => p.ig), yts = PAGES.flatMap((p) => p.yt ?? []);
  assert.equal(new Set(igs).size, igs.length);
  assert.equal(new Set(yts).size, yts.length);
  for (const y of yts) assert.match(y, /^UC[\w-]{22}$/);
  for (const i of igs) assert.equal(i, i.toLowerCase());
  assert.equal(pageOf({}).ig, MAIN);
  assert.equal(isMain({ page: "aiupdate.in" }), false);
  assert.equal(pageOf({ page: "someone.else" }), undefined);
});
