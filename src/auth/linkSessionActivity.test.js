import assert from "node:assert/strict";
import test from "node:test";
import { createInitialLinkActivityTracker } from "./linkSessionActivity.js";

const origin = "https://example.invalid";
const recovery = origin + "/redefinir-senha";
const invite = origin + "/criar-senha";
const session = { user: { id: "qa" }, access_token: "synthetic-access" };

test("a direct route or failed callback cannot refresh interactive activity", () => {
  assert.equal(createInitialLinkActivityTracker(recovery)(session, recovery), false);
  assert.equal(createInitialLinkActivityTracker(recovery + "?code=invalid")(session, recovery + "?code=invalid"), false);
  assert.equal(createInitialLinkActivityTracker(invite + "#type=invite&access_token=other&refresh_token=fake")(session, invite), false);
});

test("a successful code exchange establishes activity only once", () => {
  const consume = createInitialLinkActivityTracker(recovery + "?code=synthetic");
  assert.equal(consume(session, recovery), true);
  assert.equal(consume(session, recovery), false);
});

test("implicit invite and recovery links require the exact authenticated credential", () => {
  for (const [url, type] of [[invite, "invite"], [recovery, "recovery"]]) {
    const href = url + "#type=" + type + "&access_token=synthetic-access&refresh_token=synthetic-refresh";
    assert.equal(createInitialLinkActivityTracker(href)(session, url), true);
    assert.equal(createInitialLinkActivityTracker(href)(session, href), false);
    assert.equal(createInitialLinkActivityTracker(href)(null, url), false);
  }
});

test("callback acceptance is limited to the original password flow", () => {
  assert.equal(createInitialLinkActivityTracker(origin + "/dashboard?code=synthetic")(session, origin + "/dashboard"), false);
  assert.equal(createInitialLinkActivityTracker(invite + "?code=synthetic")(session, recovery), false);
});
