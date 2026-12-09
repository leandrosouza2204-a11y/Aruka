import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";
import webPush from "web-push";
import { buildPushRequest } from "./transport.ts";

const receiver = createECDH("prime256v1");
receiver.generateKeys();
const delivery = {
  id: "notice-local", lease_token: "lease-local", subscription_id: "device-local",
  endpoint: "https://fcm.googleapis.com/wp/synthetic-device",
  p256dh: receiver.getPublicKey().toString("base64url"),
  auth_secret: randomBytes(16).toString("base64url"), ttl: 120,
};
const vapid = { ...webPush.generateVAPIDKeys(), subject: "mailto:qa@example.invalid" };

Deno.test("constructs an encrypted Web Push request with local VAPID keys", () => {
  const request = buildPushRequest(delivery, vapid);
  const headers = new Headers(request.headers as Record<string, string>);
  assert.equal(request.endpoint, delivery.endpoint);
  assert.equal(headers.get("content-encoding"), "aes128gcm");
  assert.equal(headers.get("ttl"), "120");
  assert.match(headers.get("authorization") ?? "", /^vapid /i);
  assert.ok(request.body);
  assert.equal(request.body.includes("device-local"), false);
  assert.equal(request.body.includes("notice-local"), false);
});

Deno.test("refuses destinations outside the supported HTTPS providers", () => {
  for (const endpoint of ["https://example.invalid/push", "http://fcm.googleapis.com/wp/local",
    "https://fcm.googleapis.com:444/wp/local", "https://fcm.googleapis.com/wp/local?unexpected=1"]) {
    assert.throws(() => buildPushRequest({ ...delivery, endpoint }, vapid), /Unsupported push endpoint/);
  }
});
