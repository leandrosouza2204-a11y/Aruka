import { BlockList } from "node:net";
import { request as httpsRequest } from "node:https";
import webPush from "web-push";

const destinations = new Map([
  ["fcm.googleapis.com", /^\/(?:fcm\/send|wp)\/[A-Za-z0-9_:/=+-]+$/],
  ["updates.push.services.mozilla.com", /^\/wpush\/v2\/[A-Za-z0-9_:/=+-]+$/],
  ["web.push.apple.com", /^\/[A-Za-z0-9_:/=+-]+$/],
]);
const restricted = new BlockList();
for (const [address, length] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) restricted.addSubnet(address, length, "ipv4");

export type Delivery = {
  id: string;
  lease_token: string;
  subscription_id: string;
  endpoint: string;
  p256dh: string;
  auth_secret: string;
  ttl: number;
};

type VapidDetails = { subject: string; publicKey: string; privateKey: string };

function permitted(input: string) {
  const endpoint = new URL(input);
  const path = destinations.get(endpoint.hostname);
  if (endpoint.href !== input || endpoint.origin !== "https://" + endpoint.hostname ||
      endpoint.search || endpoint.hash || endpoint.username || endpoint.password ||
      endpoint.pathname.includes("//") || input.length > 1700 || !path?.test(endpoint.pathname)) {
    throw new Error("Unsupported push endpoint");
  }
  return endpoint;
}

export function buildPushRequest(delivery: Delivery, vapidDetails: VapidDetails) {
  const endpoint = permitted(delivery.endpoint);
  const contents = JSON.stringify({ delivery: delivery.id, subscription: delivery.subscription_id });
  return webPush.generateRequestDetails({
    endpoint: endpoint.href, keys: { p256dh: delivery.p256dh, auth: delivery.auth_secret },
  }, contents, { TTL: delivery.ttl, vapidDetails, urgency: "normal" });
}

async function resolveAddresses(hostname: string, signal: AbortSignal) {
  let onTimeout: (() => void) | undefined;
  try {
    const timeout = new Promise<never>((_resolve, reject) => {
      onTimeout = () => reject(signal.reason);
      signal.addEventListener("abort", onTimeout, { once: true });
    });
    return await Promise.race([Deno.resolveDns(hostname, "A"), timeout]);
  } finally {
    if (onTimeout) signal.removeEventListener("abort", onTimeout);
  }
}

export async function send(delivery: Delivery, vapidDetails: VapidDetails) {
  const endpoint = permitted(delivery.endpoint);
  const signal = AbortSignal.timeout(8000);
  const addresses = await resolveAddresses(endpoint.hostname, signal);
  if (!addresses.length || addresses.some(address => restricted.check(address, "ipv4"))) {
    throw new Error("Unsupported push network");
  }
  const details = buildPushRequest(delivery, vapidDetails);

  // Use a checked address for the TCP connection and the allowed hostname for TLS.
  // The native client returns raw statuses, including redirects, without following them.
  return await new Promise<number>((resolve, reject) => {
    const outgoing = httpsRequest({
      host: addresses[0], servername: endpoint.hostname, port: 443, agent: false,
      method: "POST", path: endpoint.pathname,
      headers: { ...details.headers, Host: endpoint.hostname },
      signal,
    }, incoming => {
      incoming.resume();
      resolve(incoming.statusCode ?? 502);
    });
    outgoing.on("error", reject);
    outgoing.end(details.body);
  });
}
