import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";
import webPush from "web-push";
import {
  buildPushRequest,
  isAllowedPushAddress,
  PushTransportError,
  requestPinnedHttps,
  send,
} from "./transport.ts";

const hostname = "aruka-qa.invalid";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function makeCertificates(directory: string) {
  const openssl = Deno.env.get("ARUKA_QA_OPENSSL") || "openssl";
  async function run(...args: string[]) {
    const result = await new Deno.Command(openssl, {
      args,
      cwd: directory,
      stdout: "piped",
      stderr: "piped",
    }).output();
    assert.ok(result.success, "synthetic TLS certificate generation failed");
  }
  await run(
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-days",
    "2",
    "-subj",
    "/CN=Aruka synthetic QA CA",
    "-addext",
    "basicConstraints=critical,CA:TRUE",
    "-keyout",
    "ca.key",
    "-out",
    "ca.pem",
  );
  await run(
    "req",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-subj",
    `/CN=${hostname}`,
    "-addext",
    `subjectAltName=DNS:${hostname}`,
    "-keyout",
    "leaf.key",
    "-out",
    "leaf.csr",
  );
  await run(
    "x509",
    "-req",
    "-in",
    "leaf.csr",
    "-CA",
    "ca.pem",
    "-CAkey",
    "ca.key",
    "-CAcreateserial",
    "-days",
    "2",
    "-copy_extensions",
    "copy",
    "-out",
    "leaf.pem",
  );
  await Deno.writeTextFile(`${directory}/index.txt`, "");
  await Deno.writeTextFile(`${directory}/expired-serial`, "1000\n");
  await Deno.writeTextFile(
    `${directory}/ca.cnf`,
    [
      "[ca]",
      "default_ca = issuer",
      "[issuer]",
      "database = index.txt",
      "serial = expired-serial",
      "new_certs_dir = .",
      "certificate = ca.pem",
      "private_key = ca.key",
      "default_md = sha256",
      "policy = qa_policy",
      "copy_extensions = copy",
      "[qa_policy]",
      "commonName = supplied",
    ].join("\n"),
  );
  await run(
    "ca",
    "-batch",
    "-config",
    "ca.cnf",
    "-in",
    "leaf.csr",
    "-startdate",
    "20200101000000Z",
    "-enddate",
    "20200102000000Z",
    "-notext",
    "-out",
    "expired.pem",
  );
  const ca = await Deno.readTextFile(`${directory}/ca.pem`);
  const cert = await Deno.readTextFile(`${directory}/leaf.pem`);
  const expired = await Deno.readTextFile(`${directory}/expired.pem`);
  const key = await Deno.readTextFile(`${directory}/leaf.key`);
  const invalidDer = Uint8Array.from(
    atob(cert.replace(/-----[^-]+-----|\s/g, "")),
    (value) => value.charCodeAt(0),
  );
  invalidDer[invalidDer.length - 1] ^= 1;
  const invalid = `-----BEGIN CERTIFICATE-----\n${
    btoa(String.fromCharCode(...invalidDer)).match(/.{1,64}/g)?.join("\n")
  }\n-----END CERTIFICATE-----\n`;
  return { ca, cert, expired, invalid, key };
}

async function readRequest(connection: Deno.TlsConn) {
  const chunks: Uint8Array[] = [];
  const buffer = new Uint8Array(4096);
  let total = 0, headerEnd = -1, bodyLength = 0;
  while (total < 65536) {
    const n = await connection.read(buffer);
    if (n === null) throw new Error("QA connection ended before request");
    chunks.push(buffer.slice(0, n));
    total += n;
    const request = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      request.set(chunk, offset);
      offset += chunk.length;
    }
    if (headerEnd < 0) {
      for (let i = 0; i + 3 < request.length; i++) {
        if (
          request[i] === 13 && request[i + 1] === 10 && request[i + 2] === 13 &&
          request[i + 3] === 10
        ) {
          headerEnd = i + 4;
          const head = decoder.decode(request.subarray(0, i));
          bodyLength = Number(
            /(?:^|\r\n)content-length: (\d+)/i.exec(head)?.[1],
          );
          assert.ok(Number.isFinite(bodyLength));
          break;
        }
      }
    }
    if (headerEnd > 0 && total >= headerEnd + bodyLength) {
      return {
        head: decoder.decode(request.subarray(0, headerEnd - 4)),
        body: request.subarray(headerEnd, headerEnd + bodyLength),
      };
    }
  }
  throw new Error("QA request too large");
}

async function writeResponse(connection: Deno.TlsConn, parts: string[]) {
  for (const part of parts) {
    const bytes = encoder.encode(part);
    let offset = 0;
    while (offset < bytes.length) {
      offset += await connection.write(bytes.subarray(offset));
    }
  }
}

Deno.test("SSRF rejects private, reserved, mapped and IPv6 addresses", () => {
  assert.equal(isAllowedPushAddress("8.8.8.8"), true);
  for (
    const address of [
      "0.0.0.0",
      "10.1.2.3",
      "100.64.0.1",
      "127.0.0.1",
      "169.254.169.254",
      "172.16.0.1",
      "192.168.1.1",
      "192.0.2.1",
      "198.18.0.1",
      "224.0.0.1",
      "255.255.255.255",
      "::1",
      "2001:4860:4860::8888",
      "::ffff:8.8.8.8",
      "::ffff:127.0.0.1",
      "not-an-ip",
    ]
  ) {
    assert.equal(isAllowedPushAddress(address), false);
  }
});

Deno.test("send rejects mixed DNS answers and pins a single public answer on port 443", async () => {
  const resolveDns = Deno.resolveDns;
  const connect = Deno.connect;
  const receiver = createECDH("prime256v1");
  receiver.generateKeys();
  const delivery = {
    id: "notice-qa",
    subscription_id: "device-qa",
    lease_token: "lease-qa",
    endpoint: "https://fcm.googleapis.com/wp/synthetic-device",
    p256dh: receiver.getPublicKey().toString("base64url"),
    auth_secret: randomBytes(16).toString("base64url"),
    ttl: 120,
  };
  const vapid = {
    ...webPush.generateVAPIDKeys(),
    subject: "mailto:qa@example.invalid",
  };
  let resolutions = 0;
  const connections: unknown[] = [];
  try {
    Deno.resolveDns = (() => {
      resolutions++;
      return Promise.resolve(["8.8.8.8", "127.0.0.1"]);
    }) as unknown as typeof Deno.resolveDns;
    Deno.connect = ((options: unknown) => {
      connections.push(options);
      return Promise.reject(
        new Error("QA connection stopped before network access"),
      );
    }) as typeof Deno.connect;
    await assert.rejects(
      send(delivery, vapid),
      (error: unknown) =>
        error instanceof PushTransportError && error.stage === "network-policy",
    );
    assert.equal(resolutions, 1);
    assert.deepEqual(connections, []);
    resolutions = 0;
    Deno.resolveDns = ((hostname: string, type: string) => {
      assert.equal(hostname, "fcm.googleapis.com");
      assert.equal(type, "A");
      resolutions++;
      return Promise.resolve(resolutions === 1 ? ["8.8.8.8"] : ["127.0.0.1"]);
    }) as unknown as typeof Deno.resolveDns;
    await assert.rejects(
      send(delivery, vapid),
      (error: unknown) =>
        error instanceof PushTransportError && error.stage === "connect",
    );
    assert.equal(resolutions, 1);
    assert.deepEqual(connections, [{ hostname: "8.8.8.8", port: 443 }]);
    assert.throws(
      () => new Headers({ "X-QA": "value\r\nInjected: true" }),
      TypeError,
    );
  } finally {
    Deno.resolveDns = resolveDns;
    Deno.connect = connect;
  }
});

Deno.test("native pin/TLS/HTTP security matrix with generated synthetic certificates", async (t) => {
  const directory = await Deno.makeTempDir({ prefix: "aruka-tls-qa-" });
  try {
    const { ca, cert, expired, invalid, key } = await makeCertificates(
      directory,
    );
    const receiver = createECDH("prime256v1");
    receiver.generateKeys();
    const delivery = {
      id: "qa-notice",
      subscription_id: "qa-device",
      lease_token: "qa-lease",
      endpoint: "https://fcm.googleapis.com/wp/synthetic-device",
      p256dh: receiver.getPublicKey().toString("base64url"),
      auth_secret: randomBytes(16).toString("base64url"),
      ttl: 120,
    };
    const vapid = {
      ...webPush.generateVAPIDKeys(),
      subject: "mailto:qa@example.invalid",
    };
    const encrypted = buildPushRequest(delivery, vapid);
    assert.ok(encrypted.body);
    const payload = encrypted.body!;
    const headers = new Headers(encrypted.headers as Record<string, string>);

    const exchange = async (
      parts: string[],
      expected: number | "response",
      label: string,
    ) => {
      const listener = Deno.listenTls({
        hostname: "127.0.0.1",
        port: 0,
        cert,
        key,
        alpnProtocols: ["http/1.1"],
      });
      const port = (listener.addr as Deno.NetAddr).port;
      let connections = 0;
      const server = (async () => {
        const conn = await listener.accept();
        connections++;
        try {
          const received = await readRequest(conn);
          assert.equal(
            received.head.split("\r\n")[0],
            "POST /wp/synthetic-device HTTP/1.1",
          );
          assert.ok(received.head.includes(`host: ${hostname}`));
          assert.ok(
            received.head.includes(`content-length: ${payload.byteLength}`),
          );
          for (
            const name of [
              "authorization",
              "content-encoding",
              "ttl",
              "urgency",
            ]
          ) {
            assert.ok(
              received.head.split("\r\n").some((line) =>
                line === `${name}: ${headers.get(name)}`
              ),
              `header ${name} changed`,
            );
          }
          assert.ok(
            received.body.length === payload.length &&
              received.body.every((byte, index) => byte === payload[index]),
            "encrypted body changed",
          );
          await writeResponse(conn, parts);
        } finally {
          conn.close();
        }
      })();
      try {
        const request = requestPinnedHttps({
          address: "127.0.0.1",
          hostname,
          port,
          path: "/wp/synthetic-device",
          headers,
          body: payload,
          signal: AbortSignal.timeout(4000),
          caCerts: [ca],
        });
        if (expected === "response") {
          await assert.rejects(
            request,
            (error: unknown) =>
              error instanceof PushTransportError && error.stage === "response",
          );
        } else assert.equal(await request, expected, label);
        await server;
        assert.equal(connections, 1);
      } finally {
        listener.close();
      }
    };

    await t.step(
      "trusted hostname, encrypted POST, Content-Length, no DNS re-resolution",
      () =>
        exchange(
          ["HTTP/1.1 201 Created\r\nContent-Length: 3\r\n\r\nabc"],
          201,
          "accepted",
        ),
    );
    await t.step(
      "interim response, fragmented final status and chunked body",
      () =>
        exchange(
          [
            "HTTP/1.1 100 Continue\r\n\r\nHTTP/1.1 20",
            "0 OK\r\nTransfer-Encoding: chunked\r\n\r\n3\r\nabc\r\n0\r\n\r\n",
          ],
          200,
          "interim",
        ),
    );
    await t.step(
      "bodyless status and no body allocation for huge declared content",
      async () => {
        await exchange(["HTTP/1.1 204 No Content\r\n\r\n"], 204, "bodyless");
        await exchange(
          ["HTTP/1.1 202 Accepted\r\nContent-Length: 999999999\r\n\r\n"],
          202,
          "body ignored",
        );
      },
    );
    for (const code of [301, 302, 303, 307, 308]) {
      for (const cross of [false, true]) {
        await t.step(
          `redirect ${code} ${
            cross ? "cross" : "same"
          } origin rejected by caller as raw status`,
          () =>
            exchange(
              [
                `HTTP/1.1 ${code} Redirect\r\nLocation: ${
                  cross ? "https://example.invalid/never" : "/never"
                }\r\nContent-Length: 0\r\n\r\n`,
              ],
              code,
              "redirect not followed",
            ),
        );
      }
    }
    for (const code of [400, 403, 404, 410, 429, 500, 503]) {
      await t.step(`provider status ${code}`, () =>
        exchange(
          [`HTTP/1.1 ${code} QA\r\nContent-Length: 0\r\n\r\n`],
          code,
          "provider status",
        ));
    }
    for (
      const [label, parts] of [
        ["malformed status", ["NOT HTTP\r\n\r\n"]],
        ["truncated headers", ["HTTP/1.1 200 OK\r\n"]],
        ["malformed header", ["HTTP/1.1 200 OK\r\nBad Header\r\n\r\n"]],
        ["ambiguous framing", [
          "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nTransfer-Encoding: chunked\r\n\r\n",
        ]],
        ["oversized headers", [
          "HTTP/1.1 200 OK\r\nX-QA: " + "a".repeat(33000) + "\r\n\r\n",
        ]],
      ] as const
    ) await t.step(label, () => exchange([...parts], "response", label));

    const rejectCertificate = async (
      presented: string,
      name: string,
      roots: string[],
    ) => {
      const listener = Deno.listenTls({
        hostname: "127.0.0.1",
        port: 0,
        cert: presented,
        key,
      });
      const port = (listener.addr as Deno.NetAddr).port;
      const server = (async () => {
        const conn = await listener.accept();
        try {
          await conn.handshake();
          await conn.read(new Uint8Array(1024));
        } catch {
          /* TLS rejection expected */
        } finally {
          conn.close();
        }
      })();
      try {
        await assert.rejects(
          requestPinnedHttps({
            address: "127.0.0.1",
            hostname: name,
            port,
            path: "/wp/qa",
            headers,
            body: payload,
            caCerts: roots,
            signal: AbortSignal.timeout(4000),
          }),
          (error: unknown) =>
            error instanceof PushTransportError && error.stage === "tls",
        );
        await server;
      } finally {
        listener.close();
      }
    };
    await t.step(
      "hostname mismatch",
      () => rejectCertificate(cert, "wrong.invalid", [ca]),
    );
    await t.step(
      "untrusted chain",
      () => rejectCertificate(cert, hostname, []),
    );
    await t.step(
      "expired certificate",
      () => rejectCertificate(expired, hostname, [ca]),
    );
    await t.step(
      "invalid certificate signature",
      () => rejectCertificate(invalid, hostname, [ca]),
    );
    await t.step(
      "request target rejects CRLF before connection",
      () =>
        assert.rejects(
          requestPinnedHttps({
            address: "127.0.0.1",
            hostname,
            path: "/qa\r\nX: bad",
            headers,
            body: payload,
            signal: AbortSignal.timeout(1000),
            caCerts: [ca],
          }),
          (error: unknown) =>
            error instanceof PushTransportError && error.stage === "endpoint",
        ),
    );
    await t.step(
      "unreachable connection and pre-expired connection deadline",
      async () => {
        const closed = Deno.listen({ hostname: "127.0.0.1", port: 0 });
        const port = (closed.addr as Deno.NetAddr).port;
        closed.close();
        const options = {
          address: "127.0.0.1",
          hostname,
          port,
          path: "/wp/qa",
          headers,
          body: payload,
          caCerts: [ca],
        };
        await assert.rejects(
          requestPinnedHttps({ ...options, signal: AbortSignal.timeout(1000) }),
          (error: unknown) =>
            error instanceof PushTransportError && error.stage === "connect",
        );
        await assert.rejects(
          requestPinnedHttps({ ...options, signal: AbortSignal.abort() }),
          (error: unknown) =>
            error instanceof PushTransportError && error.stage === "connect" &&
            error.timedOut,
        );
      },
    );
    await t.step(
      "handshake timeout cancels pending TLS operation",
      async () => {
        const listener = Deno.listen({ hostname: "127.0.0.1", port: 0 });
        const port = (listener.addr as Deno.NetAddr).port;
        const request = requestPinnedHttps({
          address: "127.0.0.1",
          hostname,
          port,
          path: "/wp/qa",
          headers,
          body: payload,
          caCerts: [ca],
          signal: AbortSignal.timeout(250),
        });
        const conn = await listener.accept();
        try {
          await assert.rejects(
            request,
            (error: unknown) =>
              error instanceof PushTransportError && error.stage === "tls" &&
              error.timedOut,
          );
        } finally {
          conn.close();
          listener.close();
        }
      },
    );
    await t.step("write timeout cancels a blocked TLS write", async () => {
      const listener = Deno.listenTls({
        hostname: "127.0.0.1",
        port: 0,
        cert,
        key,
      });
      const port = (listener.addr as Deno.NetAddr).port;
      const request = requestPinnedHttps({
        address: "127.0.0.1",
        hostname,
        port,
        path: "/wp/qa",
        headers,
        body: new Uint8Array(32 * 1024 * 1024),
        caCerts: [ca],
        signal: AbortSignal.timeout(500),
      });
      const conn = await listener.accept();
      try {
        await conn.handshake();
        await assert.rejects(
          request,
          (error: unknown) =>
            error instanceof PushTransportError && error.stage === "write" &&
            error.timedOut,
        );
      } finally {
        conn.close();
        listener.close();
      }
    });
    await t.step("response timeout cancels pending TLS read", async () => {
      const listener = Deno.listenTls({
        hostname: "127.0.0.1",
        port: 0,
        cert,
        key,
      });
      const port = (listener.addr as Deno.NetAddr).port;
      const request = requestPinnedHttps({
        address: "127.0.0.1",
        hostname,
        port,
        path: "/wp/qa",
        headers,
        body: payload,
        caCerts: [ca],
        signal: AbortSignal.timeout(500),
      });
      const conn = await listener.accept();
      try {
        await readRequest(conn);
        await assert.rejects(
          request,
          (error: unknown) =>
            error instanceof PushTransportError && error.stage === "response" &&
            error.timedOut,
        );
      } finally {
        conn.close();
        listener.close();
      }
    });
    await t.step(
      "transport rejects unsupported destination without network access",
      () =>
        assert.rejects(
          send({ ...delivery, endpoint: "https://example.invalid/qa" }, vapid),
          (error: unknown) =>
            error instanceof PushTransportError && error.stage === "endpoint" &&
            error.message === "Web Push transport failed",
        ),
    );
  } finally {
    await Deno.remove(directory, { recursive: true });
  }
});
