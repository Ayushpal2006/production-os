import assert from "node:assert/strict";
import test from "node:test";
import { STAGES, mix, stageOf } from "./angles.ts";

test("angles: 23 in all, none twice, and the shares add up to 100", () => {
  const all = STAGES.flatMap((s) => s.angles);
  assert.equal(all.length, 23);
  assert.equal(new Set(all).size, 23);
  assert.equal(STAGES.reduce((t, s) => t + s.share, 0), 100);
});

test("stageOf and mix: an idea without an angle, or with an unknown one, is not counted", () => {
  assert.equal(stageOf("Myth").key, "TOFU");
  assert.equal(stageOf("Pricing").key, "BOFU");
  assert.equal(stageOf(null), undefined);
  assert.equal(stageOf("nonsense"), undefined);
  assert.deepEqual(mix(["Myth", "Meme", "Tutorial", "Offer", null, "nonsense"]).map((s) => [s.key, s.n, s.got]), [["TOFU", 2, 50], ["MOFU", 1, 25], ["BOFU", 1, 25]]);
  assert.deepEqual(mix([]).map((s) => s.got), [0, 0, 0]);
});
