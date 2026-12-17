import assert from "node:assert/strict";
import test from "node:test";
import { parseSheet } from "./sheet.ts";

test("reads a Google Form sheet", () => {
  const { rows, error } = parseSheet('Timestamp\tFull Name\tEmail address\tWhatsApp number\tResume link\tPortfolio link\tWhy us?\n1/12/2026\tAsha\ta@x.in\t98\thttps://x.in/cv\tnot yet\t"Line one\nsaid ""hi"""\n\t\tb@x.in\t\t\t\t\n');
  assert.equal(error, undefined);
  assert.equal(rows.length, 1); // the row with no name is left out
  assert.deepEqual(rows[0], { name: "Asha", email: "a@x.in", phone: "98", cv_url: "https://x.in/cv", work_url: "", source: "", note: 'Portfolio link: not yet\nWhy us?: Line one\nsaid "hi"' });
});
test("says what is missing", () => {
  assert.match(parseSheet("").error, /heading row/);
  assert.match(parseSheet("a@x.in\t98\nb@x.in\t99").error, /No Name column/);
});
