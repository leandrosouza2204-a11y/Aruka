import assert from "node:assert/strict";
import { handlePushRequest } from "./handler.ts";

Deno.test("rejects calls outside the scheduler authentication contract", async () => {
  const endpoint = "http://127.0.0.1:8000/smart-notifications-push";
  const prev = Deno.env.get("SMART_PUSH_WORKER_SECRET");
  try {
    Deno.env.set("SMART_PUSH_WORKER_SECRET", "qa-only-" + crypto.randomUUID());
    assert.equal((await handlePushRequest(new Request(endpoint))).status, 405);
    assert.equal((await handlePushRequest(new Request(endpoint, { method: "POST" }))).status, 403);
    const wrong = new Headers({ "x-aruka-worker-secret": "qa-only-" + crypto.randomUUID() });
    assert.equal((await handlePushRequest(new Request(endpoint, { method: "POST", headers: wrong }))).status, 403);
  } finally {
    if (prev === undefined) Deno.env.delete("SMART_PUSH_WORKER_SECRET");
    else Deno.env.set("SMART_PUSH_WORKER_SECRET", prev);
  }
});
