import { BlockList, isIP } from "node:net";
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
type TransportStage = "endpoint" | "dns" | "network-policy" | "encryption" | "connect" | "tls" | "write" | "response";

export class PushTransportError extends Error {
  constructor(readonly stage: TransportStage, readonly timedOut = false) {
    super("Web Push transport failed");
  }
}

export function isAllowedPushAddress(address: string) {
  return isIP(address) === 4 && !restricted.check(address, "ipv4");
}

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

async function withDeadline<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  let onTimeout: (() => void) | undefined;
  try {
    const timeout = new Promise<never>((_resolve, reject) => {
      onTimeout = () => reject(signal.reason);
      if (signal.aborted) onTimeout();
      else signal.addEventListener("abort", onTimeout, { once: true });
    });
    return await Promise.race([operation, timeout]);
  } finally {
    if (onTimeout) signal.removeEventListener("abort", onTimeout);
  }
}

async function writeAll(connection: Deno.TlsConn, bytes: Uint8Array) {
  let offset = 0;
  while (offset < bytes.byteLength) {
    const written = await connection.write(bytes.subarray(offset));
    if (written <= 0) throw new Error("Incomplete HTTP request");
    offset += written;
  }
}

async function readStatus(connection: Deno.TlsConn): Promise<number> {
  const decoder = new TextDecoder();
  const buffer = new Uint8Array(2048);
  let headers = "";
  let total = 0;
  while (total < 32768) {
    const read = await connection.read(buffer);
    if (read === null) break;
    total += read;
    if (total > 32768) break;
    headers += decoder.decode(buffer.subarray(0, read), { stream: true });
    let end = headers.indexOf("\r\n\r\n");
    while (end !== -1) {
      const [firstLine, ...fields] = headers.slice(0, end).split("\r\n");
      // HTTP field values and reason phrases must exclude control characters.
      // deno-lint-ignore no-control-regex
      const matched = /^HTTP\/1\.[01] ([1-5]\d{2})(?: [^\x00-\x08\x0a-\x1f\x7f]*)?$/.exec(firstLine);
      if (!matched) throw new Error("Invalid HTTP response");
      let length: string | undefined;
      let transferEncoding = false;
      for (const field of fields) {
        // deno-lint-ignore no-control-regex
        const parsed = /^([!#$%&'*+.^_`|~0-9A-Za-z-]+):[ \t]*([^\x00-\x08\x0a-\x1f\x7f]*)$/.exec(field);
        if (!parsed) throw new Error("Invalid HTTP header");
        const name = parsed[1].toLowerCase();
        const value = parsed[2].trim();
        if (name === "content-length") {
          if (!/^\d+$/.test(value) || (length !== undefined && length !== value)) throw new Error("Invalid HTTP length");
          length = value;
        } else if (name === "transfer-encoding") {
          if (!value) throw new Error("Invalid HTTP encoding");
          transferEncoding = true;
        }
      }
      if (transferEncoding && length !== undefined) throw new Error("Ambiguous HTTP framing");
      const status = Number(matched[1]);
      if (status >= 200 || status === 101) return status;
      // Skip interim responses such as 100 Continue or 103 Early Hints.
      headers = headers.slice(end + 4);
      end = headers.indexOf("\r\n\r\n");
    }
  }
  throw new Error("Incomplete HTTP response");
}

export async function requestPinnedHttps(options: {
  address: string;
  hostname: string;
  port?: number;
  path: string;
  headers: Headers;
  body: Uint8Array;
  signal: AbortSignal;
  caCerts?: string[];
}) {
  const { address, hostname, port = 443, path, body, signal, caCerts } = options;
  if (!path.startsWith("/") || /[\r\n]/.test(path)) throw new PushTransportError("endpoint");
  let connection: Deno.TcpConn | Deno.TlsConn | undefined;
  let stage: TransportStage = "connect";
  function close() {
    try { connection?.close(); } catch { /* already closed or upgraded to TLS */ }
  }
  async function request() {
    if (signal.aborted) throw signal.reason;
    const tcp = await Deno.connect({ hostname: address, port });
    connection = tcp;
    if (signal.aborted) { close(); throw signal.reason; }
    stage = "tls";
    const tls = await Deno.startTls(tcp, { hostname, caCerts, alpnProtocols: ["http/1.1"] });
    connection = tls;
    if (signal.aborted) { close(); throw signal.reason; }
    await tls.handshake();
    stage = "write";
    const headers = new Headers(options.headers);
    headers.set("Host", hostname);
    headers.set("Connection", "close");
    headers.set("Content-Length", String(body.byteLength));
    const headerLines = [...headers].map(([name, value]) => `${name}: ${value}\r\n`).join("");
    const requestHead = new TextEncoder().encode(`POST ${path} HTTP/1.1\r\n${headerLines}\r\n`);
    await writeAll(tls, requestHead);
    await writeAll(tls, body);
    stage = "response";
    return await readStatus(tls);
  }
  signal.addEventListener("abort", close, { once: true });
  try {
    return await withDeadline(request(), signal);
  } catch {
    throw new PushTransportError(stage, signal.aborted);
  } finally {
    signal.removeEventListener("abort", close);
    close();
  }
}

export async function send(delivery: Delivery, vapidDetails: VapidDetails) {
  const signal = AbortSignal.timeout(8000);
  let stage: TransportStage = "endpoint";
  try {
    const endpoint = permitted(delivery.endpoint);
    stage = "dns";
    const addresses = await withDeadline(Deno.resolveDns(endpoint.hostname, "A"), signal);
    stage = "network-policy";
    if (!addresses.length || addresses.some(address => !isAllowedPushAddress(address))) {
      throw new Error("Unsupported push network");
    }
    stage = "encryption";
    const details = buildPushRequest(delivery, vapidDetails);
    if (!details.body) throw new Error("Missing encrypted payload");

    // Pin the TCP address while authenticating the original provider hostname.
    // Deno's Node HTTPS compatibility layer uses the IP URL for TLS, so the
    // native TLS upgrade is required to preserve both checks in this runtime.
    return await requestPinnedHttps({
      address: addresses[0], hostname: endpoint.hostname, path: endpoint.pathname,
      headers: new Headers(details.headers as Record<string, string>),
      body: details.body, signal,
    });
  } catch (error) {
    if (error instanceof PushTransportError) throw error;
    throw new PushTransportError(stage, signal.aborted);
  }
}
