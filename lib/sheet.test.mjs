import assert from "node:assert/strict";
import test from "node:test";
import { parseSheet } from "./sheet.ts";

test("reads a Google Form sheet", () => {
  const { rows, error } = parseSheet('Timestamp\tFull Name\tEmail address\tWhatsApp number\tResume link\tPortfolio link\tWhy us?\n1/12/2026\tAsha\ta@x.in\t98\thttps://x.in/cv\tnot yet\t"Line one\nsaid ""hi"""\n\t\tb@x.in\t\t\t\t\n');
  assert.equal(error, undefined);
  assert.equal(rows.length, 1); // the row with no name is left out
  assert.deepEqual(rows[0], { name: "Asha", email: "a@x.in", phone: "98", cv_url: "https://x.in/cv", work_url: "", source: "", referred_by: "", contacted_by: "", note: 'Portfolio link: not yet\nWhy us?: Line one\nsaid "hi"' });
});
test("an assignment column is the work, and the portfolio stays in the note", () => {
  const { rows } = parseSheet("Name\tPortfolio\tAssignment date\tAssignment link\nAsha\thttps://x.in/p\t1 Dec\thttps://x.in/a");
  assert.equal(rows[0].work_url, "https://x.in/a");
  assert.match(rows[0].note, /Portfolio: https:\/\/x.in\/p/);
});
test("says what is missing", () => {
  assert.match(parseSheet("").error, /heading row/);
  assert.match(parseSheet("a@x.in\t98\nb@x.in\t99").error, /No Name column/);
});

test("reads who a person came through and who contacted them", () => {
  const { rows } = parseSheet("Name\tSource\tReferred by\tContacted by\nAsha\tNaukri\tKiran\tMeena");
  assert.equal([rows[0].name, rows[0].source, rows[0].referred_by, rows[0].contacted_by].join(), "Asha,Naukri,Kiran,Meena");
});
