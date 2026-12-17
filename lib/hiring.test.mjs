import assert from "node:assert/strict";
import test from "node:test";
import { all, daysToHire, funnel, nextStage, since, upcoming } from "./hiring.ts";

const move = (person_id, from_stage, to_stage) => ({ person_id, from_stage, to_stage });

test("funnel: a jump passes the stages between, a rejected person counts up to the furthest stage", () => {
  const people = [{ id: "a", stage: "applied" }, { id: "b", stage: "offer" }, { id: "c", stage: "rejected" }, { id: "d", stage: "rejected" }, { id: "e", stage: "hired" }];
  const moves = [move("b", "applied", "offer"), move("c", "applied", "interview"), move("c", "interview", "rejected"), move("d", "applied", "rejected"), move("gone", "applied", "hired")];
  assert.deepEqual(funnel(people, moves).map((s) => [s.stage, s.count, s.share]), [["applied", 5, null], ["screen", 3, 60], ["assignment", 3, 100], ["interview", 3, 100], ["offer", 2, 67], ["hired", 1, 50]]);
  assert.deepEqual(funnel([], []).map((s) => s.share), [null, null, null, null, null, null]);
});

test("average days to hire counts only people who are hired", () => {
  const p = (stage, created_at, stage_at) => ({ stage, created_at, stage_at });
  assert.equal(daysToHire([p("hired", "2026-12-01T00:00:00Z", "2026-12-11T00:00:00Z"), p("hired", "2026-12-01T00:00:00Z", "2026-12-21T00:00:00Z"), p("offer", "2026-01-01T00:00:00Z", "2026-12-01T00:00:00Z")]), 15);
  assert.equal(daysToHire([p("applied", "2026-12-01T00:00:00Z", "2026-12-01T00:00:00Z")]), null);
});

test("upcoming interviews: soonest first, kept for an hour, no rejected people", () => {
  const now = Date.parse("2026-12-17T10:00:00Z"), i = (id, person_id, at) => ({ id, person_id, at });
  const list = [i(1, "a", "2026-12-20T10:00:00Z"), i(2, "a", "2026-12-17T15:00:00+05:30"), i(3, "a", "2026-12-17T08:00:00Z"), i(4, "r", "2026-12-18T10:00:00Z")];
  assert.deepEqual(upcoming(list, [{ id: "a", stage: "screen" }, { id: "r", stage: "rejected" }], now).map((x) => x.id), [2, 1]);
});

test("next stage and days in a stage", () => {
  assert.deepEqual(["applied", "offer", "hired", "rejected"].map(nextStage), ["screen", "hired", undefined, undefined]);
  const now = Date.parse("2026-12-17T10:00:00Z");
  assert.deepEqual([since("2026-12-17T01:00:00Z", now), since("2026-12-16T09:00:00Z", now), since("2026-12-10T09:00:00Z", now)], ["today", "1 day", "7 days"]);
});

test("reads past the first 1000 rows, and fails loudly", async () => {
  const rows = Array.from({ length: 2300 }, (_, i) => i);
  assert.equal((await all(async (a, b) => ({ data: rows.slice(a, b + 1), error: null }))).length, 2300);
  await assert.rejects(all(async () => ({ data: null, error: { message: "no" } })), /no/);
});
