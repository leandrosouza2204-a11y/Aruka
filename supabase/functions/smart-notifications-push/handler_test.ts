import assert from "node:assert/strict";
import { handlePushRequest } from "./handler.ts";

Deno.test("rejects calls outside the scheduler authentication contract", async () => {
  const endpoint = "http://127.0.0.1:8000/smart-notifications-push";
  const prev = Deno.env.get("SMART_PUSH_WORKER_SECRET");
  try {
    Deno.env.set("SMART_PUSH_WORKER_SECRET", "qa-only-" + crypto.randomUUID());
    assert.equal((await handlePushRequest(new Request(endpoint))).status, 405);
    assert.equal(
      (await handlePushRequest(new Request(endpoint, { method: "POST" })))
        .status,
      403,
    );
    const wrong = new Headers({
      "x-aruka-worker-secret": "qa-only-" + crypto.randomUUID(),
    });
    assert.equal(
      (await handlePushRequest(
        new Request(endpoint, { method: "POST", headers: wrong }),
      )).status,
      403,
    );
  } finally {
    if (prev === undefined) Deno.env.delete("SMART_PUSH_WORKER_SECRET");
    else Deno.env.set("SMART_PUSH_WORKER_SECRET", prev);
  }
});

Deno.test("records only sanitized transport stage while preserving the queue completion contract", async () => {
  const env = {
    SMART_PUSH_WORKER_SECRET: "qa-worker-only-" + crypto.randomUUID(),
    SUPABASE_URL: "https://queue.example.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "qa-service-only",
    SMART_PUSH_VAPID_SUBJECT: "mailto:qa@example.invalid",
    SMART_PUSH_VAPID_PUBLIC_KEY: "qa-public-only",
    SMART_PUSH_VAPID_PRIVATE_KEY: "qa-private-only",
    ECE_KEYLOG: "0",
  };
  const saved = Object.fromEntries(
    Object.keys(env).map((name) => [name, Deno.env.get(name)]),
  );
  const originalFetch = globalThis.fetch;
  const originalWarn = console.warn;
  const calls: { url: string; body: unknown }[] = [];
  const warnings: unknown[][] = [];
  try {
    for (const [name, value] of Object.entries(env)) Deno.env.set(name, value);
    console.warn = (...args: unknown[]) => {
      warnings.push(args);
    };
    globalThis.fetch = (input, init) => {
      const url = String(input);
      const options = init as { body?: string; redirect?: string };
      calls.push({ url, body: JSON.parse(String(options?.body)) });
      assert.equal(options?.redirect, "error");
      if (url.endsWith("/smart_push_claim")) {
        return Promise.resolve(Response.json([{
          id: "qa-delivery",
          lease_token: "qa-lease",
          subscription_id: "qa-device",
          endpoint: "https://example.invalid/sensitive-qa-endpoint",
          p256dh: "qa-p256dh",
          auth_secret: "qa-auth",
          ttl: 120,
        }]));
      }
      return Promise.resolve(Response.json(null));
    };
    const response = await handlePushRequest(
      new Request("https://worker.example.invalid", {
        method: "POST",
        headers: { "x-aruka-worker-secret": env.SMART_PUSH_WORKER_SECRET },
      }),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { processed: 1 });
    assert.deepEqual(calls, [
      {
        url: `${env.SUPABASE_URL}/rest/v1/rpc/smart_push_claim`,
        body: { p_limit: 12 },
      },
      {
        url: `${env.SUPABASE_URL}/rest/v1/rpc/smart_push_finish`,
        body: {
          p_id: "qa-delivery",
          p_lease_token: "qa-lease",
          p_status: null,
        },
      },
    ]);
    assert.deepEqual(warnings, [["Web Push transport failed", {
      stage: "endpoint",
      timedOut: false,
    }]]);
  } finally {
    globalThis.fetch = originalFetch;
    console.warn = originalWarn;
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
});
