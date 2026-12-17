import assert from "node:assert/strict";
import test from "node:test";
import { isInstagramPicture } from "./thumb.ts";

test("only Instagram's picture servers are read", () => {
  for (const ok of ["https://scontent-bom1-1.cdninstagram.com/v/t51/a.jpg?x=1", "https://instagram.fdel1-1.fna.fbcdn.net/v/a.jpg"]) assert.equal(isInstagramPicture(ok), true, ok);
  for (const bad of ["http://a.cdninstagram.com/a.jpg", "https://cdninstagram.com.evil.in/a.jpg", "https://evilcdninstagram.com/a.jpg", "https://localhost/a", "https://a@169.254.169.254/", "x", undefined]) assert.equal(isInstagramPicture(bad), false, String(bad));
});
