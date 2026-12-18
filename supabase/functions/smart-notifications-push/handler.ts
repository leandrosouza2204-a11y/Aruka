import { timingSafeEqual } from "node:crypto";
import { send, PushTransportError, type Delivery } from "./transport.ts";

export async function handlePushRequest(request: Request) {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const secret = Deno.env.get("SMART_PUSH_WORKER_SECRET") ?? "";
  const provided = request.headers.get("x-aruka-worker-secret") ?? "";
  const encoder = new TextEncoder();
  const input = encoder.encode(provided);
  const expected = encoder.encode(secret);
  if (expected.length < 32 || input.length !== expected.length || !timingSafeEqual(input, expected)) {
    return new Response(null, { status: 403 });
  }
  const base = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const subject = Deno.env.get("SMART_PUSH_VAPID_SUBJECT");
  const publicKey = Deno.env.get("SMART_PUSH_VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("SMART_PUSH_VAPID_PRIVATE_KEY");
  if (!base || !key || !subject || !publicKey || !privateKey || Deno.env.get('ECE_KEYLOG') === '1') return new Response(null, { status: 503 });

  async function rpc(name: string, body: object) {
    const response = await fetch(base + "/rest/v1/rpc/" + name, {
      method: "POST", headers: { apikey: key!, Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(5000), redirect: "error",
    });
    if (!response.ok) throw new Error("Push queue operation failed");
    return await response.json();
  }

  try {
    const claimed: Delivery[] = await rpc("smart_push_claim", { p_limit: 12 });
    for (let offset = 0; offset < claimed.length; offset += 4) {
      await Promise.all(claimed.slice(offset, offset + 4).map(async delivery => {
        let status: number | null = null;
        try {
          status = await send(delivery, { subject, publicKey, privateKey });
        } catch (error) {
          // A timeout can be ambiguous. The database owns retry policy and lease recovery.
          console.warn("Web Push transport failed", error instanceof PushTransportError
            ? { stage: error.stage, timedOut: error.timedOut }
            : { stage: "unknown" });
        }
        await rpc("smart_push_finish", { p_id: delivery.id, p_lease_token: delivery.lease_token, p_status: status });
      }));
    }
    return Response.json({ processed: claimed.length });
  } catch {
    return new Response(null, { status: 503 });
  }
}
