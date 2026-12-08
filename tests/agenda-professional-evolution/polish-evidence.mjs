import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { waitForBrowserReadiness } from "../../scripts/lib/browser-qa-runtime.mjs";

const viewports = [[1440, 900], [1366, 900], [1280, 800], [768, 1024], [390, 844], [360, 800], [320, 740]];
const sections = ["resumo", "atendimentos", "alteracoes"];

export async function capturePolishEvidence({ client, evaluate, waitFor, pageOrigin, studentId, appointmentId, polishFixtures, before, historyRequestCount }) {
  const { pendingId, longTitle, secondStudent } = polishFixtures;
  const directory = resolve("reports", "agenda-professional-evolution", "g9r1", before ? "before" : "after");
  mkdirSync(directory, { recursive: true });
  const frames = [];
  const history = `/agenda?historico=${studentId}`;
  const details = `/agenda?compromisso=${appointmentId}`;
  const pendingDetails = `/agenda?compromisso=${pendingId}`;
  const body = ".accessible-modal-body";
  const close = ".accessible-modal-close";
  const navigate = path => client.send("Page.navigate", { url: pageOrigin + path });
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const has = selector => `Boolean(document.querySelector(${JSON.stringify(selector)}))`;
  const visible = selector => `Boolean(document.querySelector(${JSON.stringify(selector)})?.getClientRects().length)`;
  const waitForHistory = () => waitFor(has(".agenda-history-summary"));
  const waitForDetails = () => waitFor(has(".agenda-details-modal"));
  async function pressKey(key, code, windowsVirtualKeyCode, text) {
    const event = { key, code, windowsVirtualKeyCode };
    await client.send("Input.dispatchKeyEvent", { type: "keyDown", ...event, text });
    await client.send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
  }
  const screenshot = async (name) => {
    const image = await client.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(resolve(directory, `${name}.png`), Buffer.from(image.data, "base64"));
  };
  async function viewport(width, height) {
    const mobile = width <= 390;
    await client.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    await client.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: mobile ? 24 : 0, topMax: mobile ? 24 : 0, bottom: mobile ? 20 : 0, bottomMax: mobile ? 20 : 0 } });
  }
  async function measure(theme, width, view) {
    const frame = await evaluate(`(() => {
      const dialog = document.querySelector('[role=dialog]');
      const scroll = dialog?.querySelector('.accessible-modal-body');
      const rect = dialog?.getBoundingClientRect();
      return { page: document.documentElement.scrollWidth - innerWidth,
        viewportBottom: innerHeight, top: rect?.top ?? null, bottom: rect?.bottom ?? null,
        internal: scroll ? scroll.scrollWidth - scroll.clientWidth : 0,
        clipped: dialog ? dialog.scrollWidth - dialog.clientWidth : 0 };
    })()`);
    frames.push({ theme, width, view, ...frame });
    if (!before) {
      const safe = width <= 390 ? { top: 24, bottom: 20 } : { top: 0, bottom: 0 };
      assert.ok(frame.page <= 1 && frame.internal <= 1 && frame.clipped <= 1
        && (frame.top === null || (frame.top >= safe.top - 1 && frame.bottom <= frame.viewportBottom - safe.bottom + 1)),
      JSON.stringify({ theme, width, view, ...frame }));
    }
  }
  async function showSection(section) {
    await click(`[data-history-target="${section}"]`);
    await waitFor(visible(`[data-history-section="${section}"][data-history-active="true"]`));
    assert.equal(await evaluate(`document.querySelector('[data-history-target="${section}"]').getAttribute('aria-pressed')`), "true");
    for (const other of sections.filter(id => id !== section)) {
      assert.equal(await evaluate(visible(`[data-history-section="${other}"]`)), false);
    }
  }
  async function filterFor(status) {
    await evaluate(`(() => {
      const field = document.querySelector('#agenda-history-status');
      field.value = ${JSON.stringify(status)};
      field.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
  }
  const readMetrics = () => evaluate(`Object.fromEntries([...document.querySelectorAll('.agenda-history-metrics > div')].map(row => [
    row.querySelector('dt').textContent,
    row.querySelector('dd span').textContent,
  ]))`);
  const rows = () => evaluate("document.querySelector('.agenda-history-table tbody').rows.length");
  const monthLabel = () => evaluate("document.querySelector('.agenda-history-period strong').textContent");
  const longCard = `.agenda-event strong[title=${JSON.stringify(longTitle)}]`;
  let metrics;

  for (const theme of ["light", "dark"]) {
    await viewport(1440, 900);
    await evaluate(`localStorage.setItem('consultoria-theme','${theme}'); localStorage.setItem('consultoria-theme-version','1')`);
    await navigate(history);
    await waitForHistory();
    assert.equal(await evaluate("document.body.dataset.theme"), theme);
    const currentMetrics = await readMetrics();
    metrics ??= currentMetrics;
    assert.deepEqual(currentMetrics, metrics);
    assert.equal(metrics["Ocupação da agenda"], "Indisponível");
    assert.ok(metrics["Horas futuras previstas"]);
    if (!before) {
      assert.equal(await evaluate("document.querySelectorAll('.agenda-history-metrics [data-agenda-metric-tone]').length"), 5);
      assert.equal(await evaluate("document.querySelectorAll('.agenda-history-metrics progress').length"), 2);
    }
    for (const [width, height] of viewports) {
      if (before && ![1440, 390].includes(width)) continue;
      await viewport(width, height);
      if (width > 390) {
        if (!before) {
          assert.equal(await evaluate(visible(".agenda-history-sections")), false);
          for (const id of sections) assert.equal(await evaluate(visible(`[data-history-section="${id}"]`)), true);
        }
        await measure(theme, width, "history");
        if (width === 1440) await screenshot(`history-${theme}-1440`);
        continue;
      }
      if (before) {
        await screenshot(`summary-${theme}-390`);
        if (theme === "light") {
          await evaluate("document.querySelector('#agenda-history-status').scrollIntoView({block:'start'})");
          await screenshot("attendances-light-390");
          await evaluate("document.querySelector('.agenda-history-timeline').scrollIntoView({block:'start'})");
          await screenshot("changes-light-390");
        }
        continue;
      }
      const reads = historyRequestCount();
      for (const section of sections) {
        await showSection(section);
        await measure(theme, width, section);
        if (width === 390 && section === "resumo") await screenshot(`summary-${theme}-390`);
        if (width === 390 && theme === "light" && section === "atendimentos") await screenshot("attendances-light-390");
        if (width === 390 && theme === "light" && section === "alteracoes") await screenshot("changes-light-390");
      }
      assert.equal(historyRequestCount(), reads, "Section changes must reuse the loaded month");
    }

    await navigate(details);
    await waitForDetails();
    for (const [width, height] of viewports) {
      if (before && ![1440, 390].includes(width)) continue;
      await viewport(width, height);
      await measure(theme, width, "details");
      if (!before) {
        assert.equal(await evaluate("document.querySelectorAll('.agenda-details-actions .app-button-primary').length"), 1);
        assert.equal(await evaluate("document.querySelectorAll('.agenda-details-history-link').length"), 2);
        if (width <= 390) {
          assert.equal(await evaluate(`[...document.querySelectorAll('.agenda-details-actions button')].every(button => Math.abs(button.clientWidth - button.parentElement.clientWidth) <= 3)`), true);
        }
      }
      if (theme === "light" && [1440, 390].includes(width)) await screenshot(`details-light-${width}`);
    }
    if (!before) {
      await viewport(320, 490);
      await measure(theme, 320, "details-short-viewport");
      const scroll = await evaluate(`(() => {
        const scroll = document.querySelector('${body}');
        scroll.scrollTop = scroll.scrollHeight;
        return { offset: scroll.scrollTop, action: document.querySelector('[data-testid=agenda-cancel-occurrence]').getBoundingClientRect().bottom, bottom: scroll.getBoundingClientRect().bottom };
      })()`);
      assert.ok(scroll.offset > 0 && scroll.action <= scroll.bottom + 1);
    }

    await viewport(390, 844);
    await navigate(pendingDetails);
    await waitForDetails();
    if (!before) {
      assert.equal(await evaluate("document.querySelector('.agenda-details-status .agenda-status-badge').textContent"), "Pendente");
      assert.equal(await evaluate("document.querySelector('.agenda-details-status .agenda-status-badge').dataset.agendaStatus"), "agendado");
      assert.equal(await evaluate("document.querySelector('.agenda-details-status small').textContent"), "Aguardando classificação.");
      assert.equal(await evaluate("document.querySelector('.agenda-details-actions .app-button-primary').textContent"), "Registrar realização");
    }
    if (theme === "light") await screenshot("pending-light-390");
    await click(close);
    await waitFor(`!${has(".agenda-details-modal")}`);
    for (const [selector, label] of [[".agenda-day-list", "Dia"], [".agenda-calendar-semana", "Semana"], [".agenda-calendar-mes", "Mês"]]) {
      await evaluate(`[...document.querySelectorAll('.agenda-view-switch button')].find(button => button.textContent === ${JSON.stringify(label)}).click()`);
      await waitFor(has(before ? `${selector} .agenda-event` : `${selector} ${longCard}`));
      for (const [width, height] of viewports) {
        if (before && width !== 1440) continue;
        await viewport(width, height);
        await measure(theme, width, label);
        if (!before) {
          const readTitle = `(() => {
            const title = document.querySelector(${JSON.stringify(`${selector} ${longCard}`)});
            const card = title?.closest('button');
            return { accessible: card?.getAttribute('aria-label').includes(${JSON.stringify(longTitle)}),
              short: [...document.querySelectorAll('${selector} .agenda-event strong')].some(item => item.textContent === 'Pilates'),
              clamp: title && getComputedStyle(title).webkitLineClamp,
              lines: title && Math.round(title.getBoundingClientRect().height / parseFloat(getComputedStyle(title).lineHeight)),
              pending: card?.dataset.agendaPending,
              period: document.querySelector('.agenda-period-label')?.textContent };
          })()`;
          const { state: { title } } = await waitForBrowserReadiness({
            probe: async () => {
              const snapshot = await evaluate(readTitle);
              return { ready: snapshot.accessible && snapshot.short, phase: `${label} ${width} px (${snapshot.period})`, title: snapshot };
            },
            maxTransientRetries: 0,
          });
          assert.ok(title.clamp === "2" && title.lines >= 1 && title.lines <= 2 && title.pending === "true", JSON.stringify({ label, width, ...title }));
          if (width === 1440 && label === "Semana") assert.equal(title.lines, 2);
        }
        if (theme === "dark" && width === 1440 && label === "Semana") await screenshot("calendar-dark-1440");
      }
    }
  }

  if (!before) {
    await viewport(320, 740);
    await navigate(history);
    await waitForHistory();
    const reads = historyRequestCount();
    await showSection("atendimentos");
    assert.equal(await rows(), 20);
    await click(".agenda-history-more");
    await waitFor("document.querySelector('.agenda-history-table tbody').rows.length > 20");
    const pageLength = await rows();
    await showSection("alteracoes");
    await showSection("atendimentos");
    assert.equal(await rows(), pageLength);
    await filterFor("pendente");
    await waitFor("Boolean(document.querySelector('.agenda-history-table tbody [data-agenda-pending=true]'))");
    const filteredRows = await rows();
    assert.equal(await evaluate("[...document.querySelectorAll('.agenda-history-table tbody tr')].every(row => row.querySelector('[data-agenda-pending=true]')?.textContent === 'Pendente')"), true);
    await showSection("resumo");
    assert.deepEqual(await readMetrics(), metrics);
    await showSection("atendimentos");
    assert.equal(await evaluate("document.querySelector('#agenda-history-status').value"), "pendente");
    assert.equal(await rows(), filteredRows);
    assert.equal(historyRequestCount(), reads);

    for (const section of sections) {
      await showSection(section);
      const month = await monthLabel();
      await click('[aria-label="Mês anterior"]');
      await waitForHistory();
      assert.notEqual(await monthLabel(), month);
      await waitFor(visible(`[data-history-section="${section}"]`));
      await click('[aria-label="Próximo mês"]');
      await waitForHistory();
      assert.equal(await monthLabel(), month);
      await waitFor(visible(`[data-history-section="${section}"]`));
    }
    await showSection("atendimentos");
    await click(".agenda-history-table tbody a");
    await waitForDetails();
    for (const [label, target] of [
      ["Registrar confirmação do aluno", '[role="alertdialog"]'],
      ["Editar ou remarcar", "#agenda-form"],
      ["Preparar pedido de confirmação", "#agenda-context-message"],
      ["Cancelar ocorrência", '[data-testid="agenda-cancel-confirmation-dialog"]'],
    ]) {
      await navigate(details);
      await waitForDetails();
      await evaluate(`[...document.querySelectorAll('.agenda-details-actions button')].find(button => button.textContent.trim() === ${JSON.stringify(label)}).click()`);
      await waitFor(has(target));
    }
    for (const id of [studentId, secondStudent]) {
      await navigate(details);
      await waitForDetails();
      await click(`a[href="/agenda?historico=${id}"]`);
      await waitForHistory();
      assert.equal(await evaluate("new URL(location.href).searchParams.get('historico')"), id);
    }
    await waitFor("document.activeElement.matches('.agenda-history-modal .accessible-modal-close')");
    await evaluate("document.querySelector('[data-history-target=atendimentos]').focus()");
    await pressKey("Tab", "Tab", 9);
    assert.equal(await evaluate("document.activeElement.dataset.historyTarget"), "alteracoes");
    await pressKey(" ", "Space", 32, " ");
    await waitFor(visible('[data-history-section="alteracoes"][data-history-active="true"]'));
    assert.equal(await evaluate("document.activeElement.dataset.historyTarget"), "alteracoes");
    await pressKey("Escape", "Escape", 27);
    await waitFor(`!${has(".agenda-history-modal")}`);
  }
  writeFileSync(resolve(directory, "matrix.json"), JSON.stringify(frames, null, 2) + "\n");
  writeFileSync(resolve(directory, "metrics.json"), JSON.stringify(metrics, null, 2) + "\n");
  console.log(`PASS: G9.R.1 ${before ? "baseline" : "candidate"}, ${frames.length} viewport measurements and synthetic captures.`);
}
