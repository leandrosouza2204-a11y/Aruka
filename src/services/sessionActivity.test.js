import assert from "node:assert/strict";
import test from "node:test";
import { SESSION_CONFIG } from "../config/sessionConfig.js";
import { remainingSessionTime } from "./sessionActivity.js";

const now = 2_000_000_000;
const limit = SESSION_CONFIG.INACTIVITY_LIMIT;
const current = SESSION_CONFIG.LAST_ACTIVITY_KEY;
const legacy = SESSION_CONFIG.LEGACY_LAST_ACTIVITY_KEY;
const store = (values) => ({ getItem: (key) => values[key] ?? null });

test("activity expires precisely at 30 minutes, including long suspensions", () => {
  for (const elapsed of [0, limit - 1, limit, limit + 1, 4 * 3600000, 8 * 3600000]) {
    assert.equal(remainingSessionTime(now, store({ [current]: String(now - elapsed) })), Math.max(0, limit - elapsed));
  }
});

test("legacy activity is recognized only when the current marker is absent", () => {
  assert.equal(remainingSessionTime(now, store({ [legacy]: String(now - 1000) })), limit - 1000);
  assert.equal(remainingSessionTime(now, store({ [current]: "broken", [legacy]: String(now) })), 0);
});

test("missing, malformed, nonfinite, negative and future markers fail closed", () => {
  for (const value of [null, "", "NaN", "Infinity", "-10", String(now + 1)]) {
    assert.equal(remainingSessionTime(now, store({ [current]: value })), 0);
  }
});
