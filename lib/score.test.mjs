import assert from "node:assert/strict";
import test from "node:test";
import { dueDate, scores } from "./score.ts";

test("due date counts back from publish", () => {
  assert.equal(dueDate("2026-12-10", 6), "2026-12-04");
  assert.equal(dueDate("2026-12-01", 2), "2026-11-29");
  assert.equal(dueDate(null, 2), null);
});

test("on-time, days held and sent-back per person", () => {
  const ev = (video_id, actor_id, kind, from_stage, to_stage, at) => ({ video_id, actor_id, kind, from_stage, to_stage, at });
  const s = scores(
    [
      ev("v1", "pm", "create", null, "script", "2026-12-01T04:00:00Z"),
      ev("v1", "w", "advance", "script", "ok", "2026-12-03T04:00:00Z"), // 2 days, due 4 Dec: on time
      ev("v1", "pm", "advance", "ok", "shoot", "2026-12-07T04:00:00Z"), // 4 days, due 5 Dec: late
      ev("v2", "w", "advance", "script", "ok", "2026-12-03T04:00:00Z"), // no publish date: not judged
    ],
    [{ id: "v1", planned_publish: "2026-12-10" }, { id: "v2", planned_publish: null }],
    [{ id: "script", days_before: 6 }, { id: "ok", days_before: 5 }],
    ["w", null],
  );
  assert.deepEqual(s.get("w"), { done: 2, dated: 1, onTime: 1, days: 2, sentBack: 1 });
  assert.deepEqual(s.get("pm"), { done: 1, dated: 1, onTime: 0, days: 4, sentBack: 0 });
});

test("a step finished late at night in India still counts for that Indian date", () => {
  const s = scores(
    [{ video_id: "v", actor_id: "w", kind: "advance", from_stage: "script", to_stage: "ok", at: "2026-12-04T18:00:00Z" }], // 23:30 IST on the 4th
    [{ id: "v", planned_publish: "2026-12-10" }], [{ id: "script", days_before: 6 }], [],
  );
  assert.equal(s.get("w").onTime, 1);
});

test("a step counts for the person it was given to, not for whoever pressed Done", () => {
  const ev = [{ video_id: "v", actor_id: "pm", kind: "advance", from_stage: "script", to_stage: "ok", at: "2026-12-04T04:00:00Z" }];
  const args = [[{ id: "v", planned_publish: null }], [{ id: "script", days_before: 0 }], []];
  assert.equal(scores(ev, ...args, () => "w").get("w").done, 1);
  assert.equal(scores(ev, ...args, () => null).get("pm").done, 1); // nobody assigned: the presser
});
