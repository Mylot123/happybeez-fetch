import { test } from "node:test";
import assert from "node:assert/strict";
import { backlinkInput, readBacklinkResponse, safeLink } from "./backlinks";

test("normalizes domain and rejects invalid targets", () => {
  assert.equal(backlinkInput.parse({ domain: "https://Happybeez.nl/page" }).domain, "happybeez.nl");
  assert.equal(backlinkInput.safeParse({ domain: "localhost" }).success, false);
});
test("task errors never become a misleading empty backlink result", () => {
  assert.throws(() => readBacklinkResponse({ status_code: 20000, status_message: "Ok", tasks: [{ status_code: 40200, status_message: "Subscription required", result: null }] }), /40200/);
  assert.deepEqual(readBacklinkResponse({ status_code: 20000, status_message: "Ok", tasks: [{ status_code: 20000, status_message: "Ok", result: [{ backlinks: 86, rank: 19 }] }] }), [{ backlinks: 86, rank: 19 }]);
});
test("external backlink URLs cannot execute scripts", () => {
  assert.equal(safeLink("javascript:alert(1)"), undefined);
  assert.equal(safeLink("https://happybeez.nl/"), "https://happybeez.nl/");
});