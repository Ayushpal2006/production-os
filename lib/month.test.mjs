import assert from "node:assert/strict";
import test from "node:test";
import { monthGrid, shiftMonth } from "./month.ts";

test("month grid is whole weeks from Monday", () => {
  const dec = monthGrid("2026-12"); // 1 Dec 2026 is a Tuesday, 31 Dec a Thursday
  assert.equal(dec[0], "2026-11-30");
  assert.equal(dec.at(-1), "2027-01-03");
  assert.equal(dec.length, 35);
  const feb = monthGrid("2027-02"); // starts on a Monday, 28 days: exactly four weeks
  assert.deepEqual([feb[0], feb.at(-1), feb.length], ["2027-02-01", "2027-02-28", 28]);
  assert.equal(monthGrid("2026-08").length, 42); // starts on a Saturday: six weeks
});

test("month shift crosses the year", () => {
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2027-01", -1), "2026-12");
});
