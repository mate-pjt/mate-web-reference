import assert from "node:assert/strict";
import test from "node:test";

import { mockBidReader } from "./mock-reader.ts";

test("Home and Detail remain on their existing mock contract", async () => {
  const home = await mockBidReader.getHomeBids();
  assert.ok(home.length > 0);
  assert.equal(typeof home[0].summary, "string");

  const detail = await mockBidReader.getBidDetail(home[0].id);
  assert.equal(detail?.id, home[0].id);
  assert.ok(detail?.tags.length > 0);
});
