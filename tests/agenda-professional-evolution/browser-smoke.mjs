import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer, request } from "node:http";
import { createReadStream, existsSync, mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import process from "node:process";
import {
  createCdpClient, evaluateCdp, getCdpWebSocketUrl, removeQaProfileDir,
  startChromeQa, waitForBrowserReadiness,
} from "../../scripts/lib/browser-qa-runtime.mjs";
import { stopOwnedProcessTree } from "../../scripts/lib/qa-process-cleanup.mjs";

const pagePort = 45174;
const cdpPort = 45175;
const pageOrigin = `http://127.0.0.1:${pagePort}`;

// Supabase JS expects Auth and PostgREST on one origin. The QA relay only
// accepts the local candidate origin and only forwards to the isolated APIs.
function createQAGateway(authPort, restPort, dist) {
  return createServer((incoming, outgoing) => {
    const origin = incoming.headers.origin;
    if (origin && origin !== pageOrigin) { outgoing.writeHead(403).end(); return; }
    const match = /^\/(auth|rest)\/v1(?=\/|\?|$)/.exec(incoming.url);
    if (!match) {
      const url = new URL(incoming.url, pageOrigin);
      const path = resolve(dist, `.${url.pathname}`);
      if (!path.startsWith(dist + sep) && path !== dist) { outgoing.writeHead(404).end(); return; }
      const file = existsSync(path) && statSync(path).isFile() ? path : join(dist, "index.html");
      const mime = {
        ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
        ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png",
        ".webp": "image/webp", ".woff2": "font/woff2",
      };
      outgoing.writeHead(200, { "content-type": mime[extname(file)] || "application/octet-stream" });
      createReadStream(file).pipe(outgoing);
      return;
    }
    const cors = {
      "access-control-allow-origin": pageOrigin,
      "access-control-allow-headers": incoming.headers["access-control-request-headers"] || "authorization, apikey, content-type",
      "access-control-allow-methods": "GET, HEAD, POST, PATCH, DELETE, OPTIONS",
      "access-control-expose-headers": "content-range",
    };
    if (incoming.method === "OPTIONS") { outgoing.writeHead(204, cors).end(); return; }
    const port = match[1] === "auth" ? authPort : restPort;
    const headers = { ...incoming.headers, host: `127.0.0.1:${port}` };
    delete headers.origin;
    const forward = request({
      hostname: "127.0.0.1", port, method: incoming.method,
      path: incoming.url.slice(match[0].length) || "/", headers,
    }, response => {
      outgoing.writeHead(response.statusCode, { ...response.headers, ...cors });
      response.pipe(outgoing);
    });
    forward.on("error", () => outgoing.writeHead(502).end());
    incoming.pipe(forward);
  });
}

export async function verifyAgendaInBrowser({ credentials, anonToken, studentId, appointmentId, authPort, restPort }) {
  const work = mkdtempSync(join(tmpdir(), "aruka-agenda-browser-"));
  const profile = join(work, "chrome");
  const dist = join(work, "dist");
  const gateway = createQAGateway(authPort, restPort, dist);
  let chrome;
  let client;
  try {
    const build = spawnSync(process.execPath, [join("node_modules", "vite", "bin", "vite.js"), "build", "--outDir", dist], {
      env: { ...process.env, VITE_SUPABASE_URL: pageOrigin, VITE_SUPABASE_ANON_KEY: anonToken },
      encoding: "utf8", timeout: 80_000, windowsHide: true,
    });
    assert.equal(build.status, 0, build.error?.message || build.stderr.slice(-2000));
    await new Promise((resolve, reject) => {
      gateway.once("error", reject);
      gateway.listen(pagePort, "127.0.0.1", resolve);
    });
    const fetchPage = (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(3500) });
    chrome = await startChromeQa({ cdpPort, profileDir: profile, fetchPage });
    client = createCdpClient(await getCdpWebSocketUrl(cdpPort));
    await client.ready;
    const evaluate = source => evaluateCdp(client, source);
    for (const [theme, width, height] of [["light", 1366, 900], ["dark", 390, 844], ["light", 320, 740]]) {
      await client.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
      const waitFor = async expression => {
        try {
          await waitForBrowserReadiness({
            probe: async () => ({ ready: await evaluate(expression), phase: `agenda ${theme} ${width}` }),
            maxTransientRetries: 0,
          });
        } catch (error) {
          const page = await evaluate("({ path: location.pathname, body: (document.body?.innerText || '').slice(0, 500) })");
          throw new Error(`${error.message} Page ${page.path}: ${page.body}`, { cause: error });
        }
      };
      if (width === 1366) {
        await client.send("Page.navigate", { url: `${pageOrigin}/login` });
        await waitFor("Boolean(document.querySelector('input[type=email]') && document.querySelector('input[type=password]'))");
        await evaluate(`(() => {
          const values = ${JSON.stringify(credentials)};
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
          for (const type of ['email', 'password']) {
            const input = document.querySelector('input[type=' + type + ']');
            setter.call(input, values[type]);
            input.dispatchEvent(new Event('input', { bubbles: true }));
          }
        })()`);
        await evaluate("document.querySelector('form').requestSubmit()");
        await waitFor("location.pathname !== '/login'");
      }
      await evaluate(`localStorage.setItem('consultoria-theme', ${JSON.stringify(theme)}); localStorage.setItem('consultoria-theme-version', '1');`);
      await client.send("Page.navigate", { url: `${pageOrigin}/agenda?compromisso=${appointmentId}` });
      await waitFor("Boolean(document.querySelector('.agenda-details-modal'))");
      assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
      await evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b => b.textContent.includes('Preparar pedido')).click()");
      await waitFor("Boolean(document.querySelector('#agenda-context-message'))");
      assert.match(await evaluate("document.querySelector('#agenda-context-message').value"), /confirmar sua presença/);
      await evaluate(`(() => {
        window.open = url => { window.qaWhatsApp = url; return null; };
        const button = [...document.querySelectorAll('[role=dialog] button')]
          .find(item => item.textContent.trim() === 'Preparar mensagem no WhatsApp');
        if (!button || button.disabled) throw new Error('WhatsApp action unavailable');
        button.click();
      })()`);
      await waitFor("typeof window.qaWhatsApp === 'string'");
      const link = new URL(await evaluate("window.qaWhatsApp"));
      assert.equal(link.hostname, "api.whatsapp.com");
      assert.ok(link.searchParams.get("text"));
      await client.send("Page.navigate", { url: `${pageOrigin}/agenda?historico=${studentId}` });
      await waitFor("Boolean(document.querySelector('#agenda-history-status'))");
      const modalText = await evaluate("document.querySelector('[role=dialog]').innerText");
      assert.match(modalText, /Taxa de realização/i);
      assert.match(modalText, /Duração prevista dos realizados/i);
      assert.equal(await evaluate("document.body.dataset.theme"), theme);
      assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
      console.log(`PASS: browser ${theme} ${width}px, deep link, intercepted WhatsApp, monthly history and no page overflow.`);
    }
  } finally {
    client?.close();
    stopOwnedProcessTree(chrome?.child);
    gateway.closeAllConnections();
    gateway.close();
    await removeQaProfileDir(work);
  }
}
