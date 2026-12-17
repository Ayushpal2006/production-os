import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { guideFor, guides } from "./guide.ts";

for (const [role, { modules, work }] of Object.entries(guides)) {
  test(`${role}: keys are unique, match the database rule and do not hide a page`, () => {
    const keys = modules.map((m) => m.key);
    assert.equal(new Set(keys).size, keys.length);
    for (const k of keys) {
      assert.match(k, /^[a-z-]{1,30}$/);
      assert.ok(!["first-work", "review"].includes(k), k);
    }
    assert.ok(work.checklist.length);
  });

  test(`${role}: every check has 3 or 4 different options, a right one and a why`, () => {
    for (const { key, check } of modules) {
      assert.ok([3, 4].includes(check.options.length), key);
      assert.equal(new Set(check.options).size, check.options.length, key);
      assert.ok(Number.isInteger(check.right) && check.options[check.right], key);
      assert.ok(check.why, key);
    }
  });

  test(`${role}: no place holds more than half of the right answers`, () => {
    const at = [0, 0, 0, 0];
    for (const m of modules) at[m.check.right]++;
    assert.ok(Math.max(...at) <= modules.length / 2, at.join(" "));
  });
}

test("which guide a role reads", () => {
  assert.equal(guideFor("senior_editor"), "editor");
  assert.equal(guideFor("writer"), "writer");
  for (const r of ["pm", "lead", "", "constructor"]) assert.equal(guideFor(r), null);
});

test("every module has its own drawing", () => {
  const art = readFileSync(new URL("../app/guide/art.tsx", import.meta.url), "utf8");
  for (const [role, g] of Object.entries(guides)) for (const m of g.modules) {
    const key = m.key === "your-job" ? role : m.key;
    assert.ok(new RegExp(`^  "?${key}"?: [\\[<]`, "m").test(art), `${role}: ${m.key}`);
  }
});
