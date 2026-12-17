import assert from "node:assert/strict";
import test from "node:test";
import { fromOptions, jdOf, pick, sourceOf, all, daysToHire, fits, funnel, nextStage, since, sources, upcoming, whatsapp } from "./hiring.ts";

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

test("sources: one place however it is typed, biggest first, with the hires", () => {
  const p = (source, stage = "applied") => ({ source, stage });
  assert.deepEqual(sources([p("LinkedIn"), p("Instagram"), p(" instagram ", "hired"), p(null), p("  ")]),
    [{ name: "Instagram", count: 2, hired: 1 }, { name: "Not known", count: 2, hired: 0 }, { name: "LinkedIn", count: 1, hired: 0 }]);
});

test("bank entries fit a role by a shared word, levels do not count", () => {
  assert.deepEqual([fits(null, "Anything"), fits("Video editor", "Senior video editors"), fits("Script writer", "Script writer, AI and careers"), fits("Designer", "Senior video editor"), fits("Senior writer", "Senior video editor")], [true, true, true, false, false]);
});

test("WhatsApp link: 10 digits are Indian, other numbers keep their country", () => {
  assert.equal(whatsapp("90000 00001", "Hi & bye"), "https://wa.me/919000000001?text=Hi%20%26%20bye");
  assert.deepEqual(["+91 90000-00001", "090000 00001", "+1 415 555 0100"].map((p) => whatsapp(p, "")), ["https://wa.me/919000000001?text=", "https://wa.me/919000000001?text=", "https://wa.me/14155550100?text="]);
  assert.deepEqual([whatsapp("12345", ""), whatsapp(null, "")], [null, null]);
});

test("reads past the first 1000 rows, and fails loudly", async () => {
  const rows = Array.from({ length: 2300 }, (_, i) => i);
  assert.equal((await all(async (a, b) => ({ data: rows.slice(a, b + 1), error: null }))).length, 2300);
  await assert.rejects(all(async () => ({ data: null, error: { message: "no" } })), /no/);
});

test("where people came from: one name per place, and the filters", () => {
  assert.equal(sourceOf(" naukri "), "Naukri.com");
  assert.equal(sourceOf("WhatsApp / HR chat"), "WhatsApp");
  assert.equal(sourceOf("College fair "), "College fair");
  assert.equal(sourceOf(null), "Not known");
  const p = (name, job_id, source, referred_by = null, contacted_by = null) => ({ name, job_id, source, referred_by, contacted_by, email: null, phone: null });
  const people = [p("Asha Rao", "e", "naukri.com"), p("Ravi", "e", "Google form", "Kiran"), p("Asha K", "w", "WhatsApp", "kiran ", "Meena")];
  assert.deepEqual(fromOptions(people).map((g) => g.map((o) => o.value)), [["s:google form", "s:naukri.com", "s:whatsapp"], ["t:kiran"], ["c:meena"]]);
  const names = (f) => pick(people, f).map((x) => x.name);
  assert.deepEqual(names({}), ["Asha Rao", "Ravi", "Asha K"]);
  assert.deepEqual(names({ from: "t:kiran" }), ["Ravi", "Asha K"]);
  assert.deepEqual(names({ from: "c:meena", role: "e" }), []);
  assert.deepEqual(names({ find: " asha k" }), ["Asha K"]);
  assert.deepEqual(names({ find: "kiran", role: "w" }), ["Asha K"]);
});

test("the JD of a role", () => {
  const bank = [{ kind: "link", role: null, title: "JD template", url: "t" }, { kind: "assignment", role: "Script writer", title: "JD test", url: "a" }, { kind: "link", role: "Script writer", title: "JD: Script writer", url: "w" }, { kind: "link", role: "Video editor", title: "Job description", url: "e" }];
  assert.deepEqual(["Script Writer", "Senior video editor", "Designer"].map((t) => jdOf(bank, t)), ["w", "e", undefined]);
});
