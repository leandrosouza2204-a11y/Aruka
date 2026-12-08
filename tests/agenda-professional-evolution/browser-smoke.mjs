import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer, request } from "node:http";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve, sep } from "node:path";
import process from "node:process";
import {
  createCdpClient, evaluateCdp, getCdpWebSocketUrl, removeQaProfileDir,
  startChromeQa, waitForBrowserReadiness,
} from "../../scripts/lib/browser-qa-runtime.mjs";
import { stopOwnedProcessTree } from "../../scripts/lib/qa-process-cleanup.mjs";
import { capturePremiumEvidence } from "./premium-evidence.mjs";
import { capturePolishEvidence } from "./polish-evidence.mjs";

const pagePort = process.argv.includes("--pwa") ? 45176 : 45174;
const cdpPort = pagePort + 1;
const pageOrigin = `http://127.0.0.1:${pagePort}`;

export async function removeBrowserWorkDir(work) {
  const tempRoot = resolve(tmpdir());
  const folder = resolve(work);
  if (dirname(folder) !== tempRoot || !/^aruka-agenda-browser-[a-z0-9]+$/i.test(basename(folder))) {
    throw new Error("Unexpected QA browser directory");
  }
  try {
    await removeQaProfileDir(folder);
  } catch (error) {
    if (process.platform !== "win32" || !["EPERM", "EACCES", "EBUSY"].includes(error.code)) throw error;
    const remove = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", String.raw`
      $ErrorActionPreference = 'Stop'
      $qaFolder = (Resolve-Path -LiteralPath $env:ARUKA_AGENDA_BROWSER_FOLDER).Path
      $qaRoot = (Resolve-Path -LiteralPath $env:ARUKA_AGENDA_BROWSER_ROOT).Path
      if ((Split-Path -Parent $qaFolder) -ne $qaRoot -or (Split-Path -Leaf $qaFolder) -notmatch '^aruka-agenda-browser-[a-z0-9]+$' -or (Get-Item -LiteralPath $qaFolder).LinkType) { throw 'Unexpected QA browser directory' }
      $qaDependencies = Join-Path $qaFolder 'legacy-source\node_modules'
      if (Test-Path -LiteralPath $qaDependencies) {
        if ((Get-Item -LiteralPath $qaDependencies).LinkType -ne 'Junction') { throw 'Unexpected QA dependency entry' }
        [IO.Directory]::Delete($qaDependencies, $false)
      }
      if (Get-ChildItem -LiteralPath $qaFolder -Recurse -Force -Attributes ReparsePoint) { throw 'Unexpected link in QA browser directory' }
      Remove-Item -LiteralPath $qaFolder -Recurse -Force
    `], {
      env: { ...process.env, ARUKA_AGENDA_BROWSER_FOLDER: folder, ARUKA_AGENDA_BROWSER_ROOT: tempRoot },
      timeout: 30000, encoding: "utf8", windowsHide: true,
    });
    if (remove.status !== 0 || existsSync(folder)) {
      throw new Error("Could not remove the isolated QA browser directory", { cause: remove.error || new Error(remove.stderr.trim(), { cause: error }) });
    }
  }
}

// Supabase JS expects Auth and PostgREST on one origin. The QA relay only
// accepts the local candidate origin and only forwards to the isolated APIs.
function createQAGateway(authPort, restPort, state, faults) {
  return createServer((incoming, outgoing) => {
    const origin = incoming.headers.origin;
    if (origin && origin !== pageOrigin) { outgoing.writeHead(403).end(); return; }
    const match = /^\/(auth|rest)\/v1(?=\/|\?|$)/.exec(incoming.url);
    if (!match) {
      const dist = state.dist;
      const url = new URL(incoming.url, pageOrigin);
      const path = resolve(dist, `.${url.pathname}`);
      if (!path.startsWith(dist + sep) && path !== dist) { outgoing.writeHead(404).end(); return; }
      const file = existsSync(path) && statSync(path).isFile() ? path : join(dist, "index.html");
      const mime = {
        ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
        ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png",
        ".webp": "image/webp", ".woff2": "font/woff2",
      };
      outgoing.writeHead(200, { "cache-control": "no-store", "content-type": mime[extname(file)] || "application/octet-stream" });
      createReadStream(file).pipe(outgoing);
      return;
    }
    const url = new URL(incoming.url, pageOrigin);
    if (incoming.method === "POST" && url.pathname === "/rest/v1/rpc/agenda_historico_aluno") state.historyRequests++;
    if (faults.missingRpcs?.has(url.pathname)) {
      incoming.resume();
      const send = () => {
        outgoing.writeHead(404, { "content-type": "application/json" });
        outgoing.end(JSON.stringify({ code: "PGRST202", message: "Function absent from the schema cache" }));
      };
      if (faults.delay) setTimeout(send, faults.delay);
      else send();
      return;
    }
    if (faults.missingRpcs && /^\/rest\/v1\/(?:rpc\/)?agenda_/.test(url.pathname) && !["GET", "HEAD", "OPTIONS"].includes(incoming.method)) {
      faults.unexpectedWrite = url.pathname;
      incoming.resume();
      outgoing.writeHead(405).end();
      return;
    }
    if (faults.appointment && url.pathname === "/rest/v1/agenda_compromissos"
      && url.searchParams.get("id") === `eq.${faults.appointment}`) {
      outgoing.writeHead(503, { "content-type": "application/json" });
      outgoing.end(JSON.stringify({ code: "QA_FIXTURE_FAILURE", message: "Falha sintética de consulta" }));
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
    if (match[1] === "auth" && url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "password") state.passwordRequests++;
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

function buildFrontend(cwd, dist, anonToken) {
  const build = spawnSync(process.execPath, [resolve("node_modules", "vite", "bin", "vite.js"), "build", "--outDir", dist], {
    cwd, env: { ...process.env, VITE_SUPABASE_URL: pageOrigin, VITE_SUPABASE_ANON_KEY: anonToken },
    encoding: "utf8", timeout: 120_000, windowsHide: true,
  });
  assert.equal(build.status, 0, build.error?.message || build.stderr.slice(-2000));
}

function buildCommittedFrontend(work, anonToken, revision) {
  const source = join(work, "legacy-source");
  const archive = join(work, "legacy.tar");
  mkdirSync(source);
  const archived = spawnSync("git", ["archive", "--format=tar", `--output=${archive}`, revision, "src", "public", "index.html", "package.json", "vite.config.js"], { encoding: "utf8", windowsHide: true });
  assert.equal(archived.status, 0, archived.error?.message || archived.stderr);
  const extracted = spawnSync("tar", ["-xf", archive, "-C", source], { encoding: "utf8", windowsHide: true });
  assert.equal(extracted.status, 0, extracted.error?.message || extracted.stderr);
  symlinkSync(resolve("node_modules"), join(source, "node_modules"), "junction");
  const dist = join(work, "legacy-dist");
  buildFrontend(source, dist, anonToken);
  return dist;
}

export async function verifyAgendaInBrowser({
  credentials, anonToken, studentId, appointmentId, authPort, restPort, seriesIds, foreignId, secondStudent, classificationIds, missingId, checkPagination, checkPwa, premiumEvidence, polishFixtures,
}) {
  const work = mkdtempSync(join(tmpdir(), "aruka-agenda-browser-"));
  const profile = join(work, "chrome");
  const dist = join(work, "dist");
  const faults = {};
  const state = { dist, passwordRequests: 0, historyRequests: 0 };
  const gateway = createQAGateway(authPort, restPort, state, faults);
  let chrome;
  let client;
  let scenarioError;
  try {
    const source = premiumEvidence === "before" ? resolve("..", "..") : process.cwd();
    if (source !== process.cwd()) {
      const baseline = spawnSync("git", ["diff", "--quiet", "35a046a3c80fb1b04b38607acc3b73739341e9d5", "--", "src", "vite.config.js", "index.html", "public"], { cwd: source, encoding: "utf8" });
      assert.equal(baseline.status, 0, "Published baseline must be unchanged.");
    }
    if (premiumEvidence === "polish-before") {
      state.dist = buildCommittedFrontend(work, anonToken, "a77b0d197a300fa2a15cdbd1e7758ba1f647726c");
    } else {
      buildFrontend(source, dist, anonToken);
    }
    if (checkPwa) state.dist = buildCommittedFrontend(work, anonToken, "b952f8a");
    await new Promise((resolve, reject) => {
      gateway.once("error", reject);
      gateway.listen(pagePort, "127.0.0.1", resolve);
    });
    const fetchPage = (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(3500) });
    chrome = await startChromeQa({ cdpPort, profileDir: profile, fetchPage });
    const tab = await getCdpWebSocketUrl(cdpPort);
    client = createCdpClient(tab);
    await client.ready;
    await client.send("Page.bringToFront");
    const withDeadline = async (operation, label) => {
      let timer;
      try {
        return await Promise.race([
          operation,
          new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} timed out`)), 12_000); }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    };
    const evaluate = source => withDeadline(evaluateCdp(client, source), "Browser evaluation");
    const click = (label, area = "[role=dialog]") => evaluate(`
      [...document.querySelectorAll(${JSON.stringify(`${area} button`)})]
        .find(button => button.textContent.trim() === ${JSON.stringify(label)}).click()`);
    const setField = (selector, value, fieldType = "HTMLInputElement", eventType = "input") => evaluate(`(() => {
      const field = document.querySelector(${JSON.stringify(selector)});
      const setter = Object.getOwnPropertyDescriptor(${fieldType}.prototype, 'value').set;
      setter.call(field, ${JSON.stringify(value)});
      field.dispatchEvent(new Event(${JSON.stringify(eventType)}, { bubbles: true }));
    })()`);
    const detailsReady = "Boolean(document.querySelector('.agenda-details-modal'))";
    const moveAppointment = async (id, waitFor, series = false) => {
      await client.send("Page.navigate", { url: `${pageOrigin}/agenda?compromisso=${id}` });
      await waitFor(detailsReady);
      await click("Editar ou remarcar");
      await waitFor("Boolean(document.querySelector('#agenda-form input[type=date]'))");
      const date = await evaluate("document.querySelector('#agenda-form input[type=date]').value");
      const nextDate = new Date(Date.parse(date) + 86_400_000).toISOString().slice(0, 10);
      await setField("#agenda-form input[type=date]", nextDate);
      if (series) await evaluate("document.querySelectorAll('#agenda-form input[name=scope]')[1].click()");
      await click("Salvar alterações");
      if (series) {
        await waitFor("document.querySelector('[role=alertdialog]')?.textContent.includes('2 ocorrências futuras serão alteradas')");
        await click("Alterar série", "[role=alertdialog]");
      }
      await waitFor("Boolean(document.querySelector('#agenda-context-message'))");
      assert.match(await evaluate("document.querySelector('#agenda-context-message').value"), /foi reagendada para/);
    };
    let displayedHours;
    for (const [theme, width, height] of [["light", 1366, 900], ["dark", 390, 844], ["light", 320, 740]]) {
      await client.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
      const timezoneId = width === 390 ? "Asia/Tokyo" : "America/Sao_Paulo";
      await client.send("Emulation.setTimezoneOverride", { timezoneId });
      const waitFor = async expression => {
        try {
          await waitForBrowserReadiness({
            probe: async () => ({ ready: await evaluate(expression), phase: `agenda ${theme} ${width}` }),
            maxTransientRetries: 0,
          });
        } catch (error) {
          const page = await evaluate("({ path: location.pathname, body: (document.body?.innerText || '').slice(0, 500) })").catch(() => null);
          const summary = page ? ` Page ${page.path}: ${page.body}` : "";
          throw new Error(`${error.message} Probe: ${expression}.${summary}`, { cause: error });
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
        if (polishFixtures) {
          await capturePolishEvidence({
            client, evaluate, waitFor, pageOrigin, studentId, appointmentId, polishFixtures,
            before: premiumEvidence === "polish-before", historyRequestCount: () => state.historyRequests,
          });
          assert.equal(state.passwordRequests, 1);
          return;
        }
        if (premiumEvidence) {
          await capturePremiumEvidence({ client, evaluate, waitFor, pageOrigin, studentId, appointmentId, variant: premiumEvidence, faults });
          assert.equal(state.passwordRequests, 1);
          return;
        }
        if (classificationIds?.length) {
          await client.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 740, deviceScaleFactor: 1, mobile: true });
          await client.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 24, topMax: 24, bottom: 20, bottomMax: 20 } });
          await client.send("Page.navigate", { url: `${pageOrigin}/alunos?alunoId=${studentId}` });
          const historyLink = `document.querySelector('a[href="/agenda?historico=${studentId}"]')`;
          await waitFor(`Boolean(${historyLink})`);
          await evaluate(`${historyLink}.click()`);
          await waitFor("Boolean(document.querySelector('#agenda-history-status'))");
          const safeArea = await evaluate(`(() => {
            const close = document.querySelector('[role=dialog] .accessible-modal-close');
            const content = document.querySelector('[role=dialog] .accessible-modal-body');
            content.scrollTop = content.scrollHeight;
            return {
              top: close.getBoundingClientRect().top,
              bottomGap: innerHeight - content.firstElementChild.lastElementChild.getBoundingClientRect().bottom,
            };
          })()`);
          assert.ok(safeArea.top >= 24 && safeArea.bottomGap >= 20, JSON.stringify(safeArea));
          for (const [index, action, status] of [[0, "Registrar realização", "Realizado"], [1, "Registrar falta", "Falta"]]) {
            const url = `${pageOrigin}/agenda?compromisso=${classificationIds[index]}`;
            await client.send("Page.navigate", { url });
            await waitFor("document.querySelector('.agenda-details-modal')?.textContent.includes('pendente de classificação')");
            await click(action);
            await waitFor("!document.querySelector('.agenda-details-modal')");
            await client.send("Page.navigate", { url });
            await waitFor(`document.querySelector('.agenda-details-modal')?.textContent.includes(${JSON.stringify(status)})`);
          }
          console.log("PASS: student detail opens history, mobile emulated safe areas and pending-to-final status actions.");
          return;
        }
        if (checkPwa) {
          await waitFor("Boolean(document.querySelector('.app-sidebar'))");
          await waitFor("Boolean(navigator.serviceWorker?.controller) || navigator.serviceWorker.getRegistration().then(registration => Boolean(registration?.active))");
          console.log("QA: legacy service worker active before reload.");
          await client.send("Page.reload");
          await waitFor("Boolean(document.querySelector('.app-sidebar') && navigator.serviceWorker.controller)");
          console.log("QA: legacy frontend loaded under its service worker.");
          const scriptPath = directory => readFileSync(join(directory, "index.html"), "utf8").match(/<script\b[^>]*\bsrc="(\/assets\/[^"\s]+\.js)"/)[1];
          const newScript = scriptPath(dist);
          assert.notEqual(scriptPath(state.dist), newScript);
          state.dist = dist;
          await withDeadline(client.send("ServiceWorker.enable"), "Enable service worker diagnostics");
          await withDeadline(client.send("ServiceWorker.updateRegistration", { scopeURL: `${pageOrigin}/` }), "Check for new service worker");
          const updateButton = "[...document.querySelectorAll('.pwa-panel-primary')].find(button => /atualizar/i.test(button.textContent))";
          await waitFor(`Boolean(${updateButton})`);
          await withDeadline(client.send("Page.enable"), "Start observing PWA reload");
          await evaluate(`void setTimeout(() => ${updateButton}.click(), 0)`);
          const { state: updateDialog } = await waitForBrowserReadiness({
            probe: async () => {
              const dialog = client.takeEvent("Page.javascriptDialogOpening")?.params;
              return { ready: Boolean(dialog), phase: "PWA native confirmation", dialog };
            },
            maxTransientRetries: 0,
          });
          assert.equal(updateDialog.dialog.type, "confirm");
          assert.match(updateDialog.dialog.message, /Deseja atualizar agora/);
          await withDeadline(client.send("Page.handleJavaScriptDialog", { accept: true }), "Accept PWA confirmation");
          const newBuild = `Boolean(location.pathname === '/dashboard' && document.querySelector('script[type=module][src]')?.getAttribute('src') === ${JSON.stringify(newScript)} && navigator.serviceWorker.controller)`;
          const reload = await waitForBrowserReadiness({
            probe: async () => ({ ready: Boolean(client.takeEvent("Page.loadEventFired")), phase: "PWA reload after accepting the update" }),
            timeoutMs: 20000, maxTransientRetries: 0,
          }).catch(() => null);
          client.close();
          client = createCdpClient(reload ? tab : await getCdpWebSocketUrl(cdpPort));
          await client.ready;
          await client.send("Page.bringToFront");
          await client.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
          if (!reload) {
            console.log("INCONCLUSIVE: PWA automatic reload event, verifying reopen in the same profile.");
            await client.send("Page.navigate", { url: `${pageOrigin}/dashboard` });
          }
          await waitFor(newBuild);
          await client.send("Page.navigate", { url: `${pageOrigin}/agenda?compromisso=${appointmentId}` });
          await waitFor(detailsReady);
          assert.equal(state.passwordRequests, 1);
          console.log("PASS: legacy service worker applied the new build and kept the authenticated session.");
          return;
        }
      }
      await evaluate(`localStorage.setItem('consultoria-theme', ${JSON.stringify(theme)}); localStorage.setItem('consultoria-theme-version', '1');`);
      await client.send("Page.navigate", { url: `${pageOrigin}/agenda?compromisso=${appointmentId}` });
      await waitFor("Boolean(document.querySelector('.agenda-details-modal'))");
      assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
      assert.equal(await evaluate("Intl.DateTimeFormat().resolvedOptions().timeZone"), timezoneId);
      const hours = await evaluate("document.querySelector('.agenda-details-modal').querySelectorAll('dd')[1].textContent");
      displayedHours ??= hours;
      assert.equal(hours, displayedHours);
      await evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b => b.textContent.includes('Preparar pedido')).click()");
      await waitFor("Boolean(document.querySelector('#agenda-context-message'))");
      if (secondStudent) {
        await setField("#agenda-message-student", studentId, "HTMLSelectElement", "change");
        await waitFor(`document.querySelector('#agenda-message-student').value === ${JSON.stringify(studentId)}`);
      }
      assert.match(await evaluate("document.querySelector('#agenda-context-message').value"), /confirmar sua presença/);
      await evaluate(`(() => {
        const field = document.querySelector('#agenda-context-message');
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
        setter.call(field, field.value + '\\nRascunho sintético editado.');
        field.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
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
      assert.match(link.searchParams.get("text"), /Rascunho sintético editado/);
      assert.equal(link.searchParams.has("phone"), false);
      await evaluate(`(() => {
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async text => { window.qaClipboard = text; } }, configurable: true,
        });
        [...document.querySelectorAll('[role=dialog] button')].find(button => button.textContent === 'Copiar mensagem').click();
      })()`);
      await waitFor("document.querySelector('[role=dialog] [role=status]')?.textContent.includes('Mensagem copiada')");
      assert.equal(await evaluate("window.qaClipboard"), link.searchParams.get("text"));
      if (width === 1366 && secondStudent) {
        await setField("#agenda-message-student", secondStudent, "HTMLSelectElement", "change");
        await waitFor("document.querySelector('#agenda-context-message').value.startsWith('Oi, Segundo!')");
        assert.doesNotMatch(await evaluate("document.querySelector('#agenda-context-message').value"), /Rascunho sintético editado/);
        await click("Preparar mensagem no WhatsApp");
        const secondLink = new URL(await evaluate("window.qaWhatsApp"));
        assert.equal(secondLink.searchParams.get("phone"), "5511999990000");
        await setField("#agenda-message-student", studentId, "HTMLSelectElement", "change");
        await waitFor("document.querySelector('#agenda-context-message').value.includes('Rascunho sintético editado')");
        console.log("PASS: independent recipient drafts and normalized valid phone.");
      }
      await client.send("Page.navigate", { url: `${pageOrigin}/agenda?historico=${studentId}` });
      await waitFor("Boolean(document.querySelector('#agenda-history-status'))");
      const modalText = await evaluate("document.querySelector('[role=dialog]').innerText");
      assert.match(modalText, /Taxa de realização/i);
      assert.match(modalText, /Duração prevista dos realizados/i);
      assert.equal(await evaluate("document.body.dataset.theme"), theme);
      assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
      if (process.argv.includes("--screenshots")) {
        const path = resolve("reports", "agenda-professional-evolution", "screenshots");
        mkdirSync(path, { recursive: true });
        const shot = await client.send("Page.captureScreenshot", { format: "png" });
        writeFileSync(join(path, `history-${theme}-${width}.png`), Buffer.from(shot.data, "base64"));
      }
      console.log(`PASS: browser ${theme} ${width}px (${timezoneId}), São Paulo display, deep link, intercepted WhatsApp and clipboard, monthly history and no page overflow.`);
      if (width === 320 && seriesIds) {
        assert.equal(await evaluate("document.querySelector('[role=dialog]').contains(document.activeElement)"), true);
        await client.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
        await client.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
        await waitFor("!document.querySelector('#agenda-history-status')");
        await client.send("Page.navigate", { url: `${pageOrigin}/agenda?compromisso=${appointmentId}` });
        await waitFor(detailsReady);
        await evaluate("document.querySelector('[data-testid=agenda-cancel-occurrence]').click()");
        await waitFor("Boolean(document.querySelector('[data-testid=agenda-cancel-confirmation-confirm]'))");
        await evaluate("document.querySelector('[data-testid=agenda-cancel-confirmation-confirm]').click()");
        await waitFor("Boolean(document.querySelector('#agenda-context-message'))");
        assert.match(await evaluate("document.querySelector('#agenda-context-message').value"), /foi cancelada/);
        await client.send("Page.navigate", { url: `${pageOrigin}/agenda?compromisso=${appointmentId}` });
        await waitFor("document.querySelector('.agenda-details-modal')?.textContent.includes('Cancelado')");
        console.log("PASS: mobile history has keyboard focus and Escape, and individual cancellation persists before communication.");
      }
      if (width !== 1366) continue;

      if (checkPagination) {
        const total = await evaluate("Number(document.querySelector('[role=dialog] dd').textContent)");
        assert.ok(total > 20);
        assert.equal(await evaluate("document.querySelector('[role=dialog] tbody').rows.length"), 20);
        await evaluate("[...document.querySelectorAll('[role=dialog] button')].find(button => button.textContent.includes('Mostrar mais atendimentos')).click()");
        await waitFor(`document.querySelector('[role=dialog] tbody').rows.length === ${total}`);
        assert.equal(await evaluate("Number(document.querySelector('[role=dialog] dd').textContent)"), total);
        await evaluate("document.querySelector('[role=dialog] button[aria-label=\"Mês anterior\"]').click()");
        await waitFor("document.querySelector('[role=dialog]')?.textContent.includes('Nenhum atendimento para este mês e filtro')");
        assert.equal(await evaluate("Number(document.querySelector('[role=dialog] dd').textContent)"), 0);
        console.log("PASS: monthly totals use the full dataset, through pagination and an empty period.");
      }
      if (seriesIds) {
        await moveAppointment(seriesIds[0], waitFor, true);
        assert.equal(await evaluate("document.querySelector('#agenda-message-occurrence').options.length"), 2);
        await client.send("Page.navigate", { url: `${pageOrigin}/agenda?compromisso=${seriesIds[0]}` });
        await waitFor("Boolean(document.querySelector('.agenda-details-modal .agenda-cancel-series'))");
        await evaluate("document.querySelector('.agenda-cancel-series').click()");
        await waitFor("document.querySelector('[data-testid=agenda-cancel-confirmation-dialog]')?.textContent.includes('2 ocorrências futuras')");
        await evaluate("document.querySelector('[data-testid=agenda-cancel-confirmation-confirm]').click()");
        await waitFor("Boolean(document.querySelector('#agenda-message-occurrence'))");
        assert.equal(await evaluate("document.querySelector('#agenda-message-occurrence').options.length"), 2);
        assert.match(await evaluate("document.querySelector('#agenda-context-message').value"), /foi cancelada/);
        await client.send("Page.navigate", { url: `${pageOrigin}/agenda?compromisso=${seriesIds[0]}` });
        await waitFor("document.querySelector('.agenda-details-modal')?.innerText.includes('Cancelado')");
        await evaluate("[...document.querySelectorAll('.agenda-details-modal button')].find(button => button.textContent.trim() === 'Corrigir status').click()");
        await waitFor("Boolean(document.querySelector('#agenda-correction-reason'))");
        assert.equal(await evaluate("document.querySelector('[role=dialog] button[type=submit]').disabled"), true);
        console.log("PASS: series preview, confirmed cancellation, contextual result and required correction reason.");
      }
      if (missingId && foreignId) {
        for (const id of [missingId, foreignId]) {
          await client.send("Page.navigate", { url: `${pageOrigin}/agenda?compromisso=${id}` });
          await waitFor("document.body.textContent.includes('Compromisso não encontrado')");
          assert.equal(await evaluate("Boolean(document.querySelector('.agenda-details-modal'))"), false);
        }
        faults.appointment = appointmentId;
        await client.send("Page.navigate", { url: `${pageOrigin}/agenda?compromisso=${appointmentId}` });
        await waitFor("document.body.textContent.includes('Não foi possível abrir o compromisso')");
        assert.equal(await evaluate("Boolean(document.querySelector('.agenda-details-modal'))"), false);
        faults.appointment = null;
        console.log("PASS: absent, foreign and failed deep-link reads show safe feedback.");
      }
      faults.missingRpcs = new Set(["/rest/v1/rpc/agenda_transicionar_status", "/rest/v1/rpc/agenda_historico_aluno"]);
      try {
        await client.send("Page.navigate", { url: `${pageOrigin}/agenda?compromisso=${appointmentId}` });
        await waitFor("Boolean(document.querySelector('[data-testid=agenda-cancel-occurrence]'))");
        await evaluate("document.querySelector('[data-testid=agenda-cancel-occurrence]').click()");
        await waitFor("Boolean(document.querySelector('[data-testid=agenda-cancel-confirmation-confirm]'))");
        await evaluate("document.querySelector('[data-testid=agenda-cancel-confirmation-confirm]').click()");
        await waitFor("document.querySelector('[data-testid=agenda-cancel-error]')?.textContent.includes('indisponível nesta versão da Agenda')");
        assert.match(await evaluate("document.querySelector('.agenda-details-modal').textContent"), /Agendado/i);
        assert.equal(await evaluate("Boolean(document.querySelector('#agenda-context-message'))"), false);
        await client.send("Page.navigate", { url: `${pageOrigin}/agenda?historico=${studentId}` });
        await waitFor("document.querySelector('[role=dialog] [role=alert]')?.textContent.includes('indisponível nesta versão da Agenda')");
        assert.equal(await evaluate("Boolean(document.querySelector('[role=dialog] dl'))"), false);
        assert.equal(faults.unexpectedWrite, undefined);
      } finally {
        faults.missingRpcs = null;
      }
      await evaluate("[...document.querySelectorAll('[role=dialog] button')].find(button => button.textContent === 'Tentar novamente').click()");
      await waitFor("Boolean(document.querySelector('#agenda-history-status'))");
      console.log("PASS: missing protected RPCs keep status unchanged, stop legacy writes and recover history without fake totals.");
      if (seriesIds) {
        await client.send("Page.navigate", { url: `${pageOrigin}/agenda?compromisso=${appointmentId}` });
        await waitFor(detailsReady);
        await click("Registrar confirmação do aluno");
        await waitFor("document.body.textContent.includes('Registrar confirmação?')");
        await click("Registrar confirmação", "[role=alertdialog]");
        await waitFor("!document.querySelector('.agenda-details-modal')");
        await client.send("Page.navigate", { url: `${pageOrigin}/agenda?compromisso=${appointmentId}` });
        await waitFor("document.querySelector('.agenda-details-modal')?.textContent.includes('Confirmado')");
        await moveAppointment(appointmentId, waitFor);
        await client.send("Page.navigate", { url: `${pageOrigin}/agenda?compromisso=${appointmentId}` });
        await waitFor("document.querySelector('.agenda-details-modal')?.textContent.includes('Agendado')");
        console.log("PASS: manual confirmation and individual reschedule preserve the link and require reconfirmation.");
      }
    }
  } catch (error) {
    scenarioError = error;
    throw error;
  } finally {
    if (client && chrome?.child.exitCode === null) {
      await new Promise(resolve => {
        const settle = () => {
          clearTimeout(timeout);
          chrome.child.removeListener("exit", settle);
          resolve();
        };
        const timeout = setTimeout(settle, 2000);
        chrome.child.once("exit", settle);
        client.send("Browser.close").catch(() => {});
      });
    }
    client?.close();
    if (chrome?.child.exitCode === null) stopOwnedProcessTree(chrome.child);
    gateway.closeAllConnections();
    gateway.close();
    try {
      await removeBrowserWorkDir(work);
    } catch (error) {
      if (scenarioError) throw new AggregateError([scenarioError, error], "Browser scenario and cleanup failed");
      throw error;
    }
  }
}
