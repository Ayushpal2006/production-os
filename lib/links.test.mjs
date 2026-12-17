import assert from "node:assert/strict";
import test from "node:test";
import { linkParts } from "./links.ts";

test("links in a note become links, and the words stay", () => {
  assert.deepEqual(linkParts("Work: https://docs.google.com/document/d/1/edit?usp=sharing, then (https://youtu.be/x?si=1)."), [
    { text: "Work: " }, { text: "Google Doc", url: "https://docs.google.com/document/d/1/edit?usp=sharing" }, { text: "," }, { text: " then (" },
    { text: "YouTube", url: "https://youtu.be/x?si=1" }, { text: ")." }]);
  assert.deepEqual(linkParts("a\nhttps://www.behance.net/me\nb").map((p) => p.text), ["a\n", "behance.net", "\nb"]);
  assert.equal(linkParts("https://x.in/a_(b)")[0].url, "https://x.in/a_(b)");
  assert.equal(linkParts("https://drive.google.com/drive/folders/1")[0].text, "Drive folder");
  assert.equal(linkParts("https://drive.google.com/file/d/1/view")[0].text, "Drive file");
});

test("only web links: nothing that could run code, and a broken link stays text", () => {
  for (const t of ["javascript:alert(1)", "data:text/html,x", "http://", "no link", ""]) assert.ok(linkParts(t).every((p) => !p.url), t);
});

test("links typed without https://", () => {
  const urls = (t) => linkParts(t).flatMap((p) => p.url ?? []);
  assert.deepEqual(urls("see www.behance.net/me, drive.google.com/file/d/1/view and forms.gle/ab"), ["https://www.behance.net/me", "https://drive.google.com/file/d/1/view", "https://forms.gle/ab"]);
  assert.deepEqual(urls("mail a@x.in/b, and/or 1.5/2, v2.0, Node.js, e.g. this"), []);
});
