import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { isOurs, signed } from "./hub.ts";

test("only a message signed with our word counts", () => {
  const word = createHmac("sha256", "k1").update("youtube-hub").digest("hex");
  const good = `sha1=${createHmac("sha1", word).update("<feed/>").digest("hex")}`;
  assert.equal(signed("<feed/>", good, "k1"), true);
  assert.equal(signed("<feed>other</feed>", good, "k1"), false);
  assert.equal(signed("<feed/>", good, "k2"), false);
  for (const bad of [null, "", "sha1=00"]) assert.equal(signed("<feed/>", bad, "k1"), false);
});

test("only our own channels are confirmed", () => {
  assert.equal(isOurs("https://www.youtube.com/feeds/videos.xml?channel_id=UCQepwC7BNXg-QLWDmYNtf1g"), true);
  for (const bad of [null, "", "https://www.youtube.com/feeds/videos.xml?channel_id=UCother"]) assert.equal(isOurs(bad), false);
});
