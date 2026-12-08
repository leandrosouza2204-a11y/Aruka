import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const viewports = [[1920, 1080], [1440, 900], [1366, 900], [1280, 800], [1024, 768], [768, 1024], [390, 844], [360, 800], [320, 740]];

export async function capturePremiumEvidence({ client, evaluate, waitFor, pageOrigin, studentId, appointmentId, variant, faults }) {
  const directory = resolve("reports", "agenda-professional-evolution", "g9r", variant);
  mkdirSync(directory, { recursive: true });
  const frames = [];
  const historyReady = "Boolean(document.querySelector('#agenda-history-status'))";
  const detailsReady = "Boolean(document.querySelector('.agenda-details-modal'))";
  const navigate = path => client.send("Page.navigate", { url: pageOrigin + path });
  const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const showHistorySection = section => evaluate(`document.querySelector('[data-history-target="${section}"]')?.click()`);
  const screenshot = async (name) => {
    const image = await client.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(resolve(directory, `${name}.png`), Buffer.from(image.data, "base64"));
  };
  const dimensions = () => evaluate(`(() => {
    const dialog = document.querySelector('[role=dialog]');
    const body = dialog?.querySelector('.accessible-modal-body');
    const rect = dialog?.getBoundingClientRect();
    return { page: document.documentElement.scrollWidth - innerWidth,
      dialog: dialog ? dialog.scrollWidth - dialog.clientWidth : 0,
      body: body ? body.scrollWidth - body.clientWidth : 0,
      visible: !rect || (rect.top >= 0 && rect.bottom <= innerHeight + 1) };
  })()`);
  const verifyLayout = async (theme, width, view) => {
    const size = await dimensions();
    frames.push({ theme, width, view, ...size });
    if (variant === "after") {
      const fits = size.page <= 1 && size.dialog <= 1 && size.body <= 1 && size.visible;
      const overflowing = fits ? [] : await evaluate(`[...document.querySelectorAll('[role=dialog] *')].filter(element => {
        const container = element.closest('.accessible-modal-body');
        return container && element.getBoundingClientRect().right > container.getBoundingClientRect().right + 1;
      }).slice(0, 8).map(element => [element.tagName, element.className, Math.round(element.getBoundingClientRect().width)])`);
      assert.ok(fits, JSON.stringify({ theme, width, view, ...size, overflowing }));
    }
  };
  const history = `/agenda?historico=${studentId}`;
  const details = `/agenda?compromisso=${appointmentId}`;
  async function viewport(width, height) {
    const mobile = width <= 390;
    await client.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    await client.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: mobile ? 24 : 0, topMax: mobile ? 24 : 0, bottom: mobile ? 20 : 0, bottomMax: mobile ? 20 : 0 } });
  }
  for (const theme of ["light", "dark"]) {
    await evaluate(`localStorage.setItem('consultoria-theme', '${theme}'); localStorage.setItem('consultoria-theme-version', '1')`);
    await navigate(history);
    await waitFor(historyReady);
    assert.equal(await evaluate("document.body.dataset.theme"), theme);
    for (const [width, height] of viewports) {
      await viewport(width, height);
      if (width <= 390) await showHistorySection("resumo");
      await evaluate("document.querySelector('.accessible-modal-body').scrollTop = 0");
      await verifyLayout(theme, width, "history");
      if ([1440, 390].includes(width)) await screenshot(`history-${theme}-${width}`);
      if (variant === "after" && width === 390) {
        await showHistorySection("atendimentos");
        await evaluate("document.querySelector('.agenda-history-table').scrollIntoView({ block: 'start' })");
        await screenshot(`table-${theme}-390`);
      }
      if (width === 1440 && theme === "dark") {
        await evaluate("document.querySelector('.accessible-modal-body').scrollTop = document.querySelector('.accessible-modal-body').scrollHeight");
        await screenshot("timeline-dark-1440");
      }
    }
    await navigate(details);
    await waitFor(detailsReady);
    for (const [width, height] of viewports) {
      await viewport(width, height);
      await verifyLayout(theme, width, "details");
      if ([1440, 390].includes(width) && theme === "light") await screenshot(`details-${theme}-${width}`);
    }
    await navigate("/agenda");
    await waitFor("Boolean(document.querySelector('.agenda-calendar, .agenda-day-list'))");
    for (const [view, label] of [["semana", "Semana"], ["dia", "Dia"], ["mes", "Mês"]]) {
      const selector = view === "dia" ? ".agenda-day-list" : `.agenda-calendar-${view}`;
      await evaluate(`[...document.querySelectorAll('.agenda-view-switch button')].find(item => item.textContent === ${JSON.stringify(label)}).click()`);
      await waitFor(`Boolean(document.querySelector('${selector}'))`);
      for (const [width, height] of viewports) {
        if (variant === "after" || width === 1440) {
          await viewport(width, height);
          await verifyLayout(theme, width, view);
          if (width === 1440 && theme === "dark" && view === "semana") {
            if (variant === "after") {
              await waitFor("Boolean(document.querySelector('.agenda-calendar-semana .agenda-event[data-agenda-status]'))");
              const statuses = await evaluate("[...new Set([...document.querySelectorAll('.agenda-calendar-semana .agenda-event[data-agenda-status]')].map(card => card.dataset.agendaStatus))].sort()");
              assert.deepEqual(statuses, ["agendado", "cancelado", "concluido", "confirmado", "falta"]);
            }
            await screenshot("calendar-dark-1440");
          }
        }
      }
    }
  }
  writeFileSync(resolve(directory, "matrix.json"), JSON.stringify(frames, null, 2) + "\n");
  if (variant === "after") {
    await navigate(history);
    await waitFor(historyReady);
    const summary = () => evaluate("document.querySelector('.agenda-history-summary').textContent");
    const totals = await summary();
    await showHistorySection("atendimentos");
    assert.equal(await evaluate("document.querySelector('.agenda-history-table tbody').rows.length"), 20);
    await click(".agenda-history-more");
    await waitFor("document.querySelector('.agenda-history-table tbody').rows.length > 20");
    await evaluate(`(() => {
      const select = document.querySelector('#agenda-history-status');
      select.value = 'confirmado';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await waitFor("document.querySelector('.agenda-history-table tbody').rows.length === 1");
    assert.equal(await summary(), totals);
    await evaluate(`(() => {
      const select = document.querySelector('#agenda-history-status');
      select.value = '';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await waitFor("document.querySelector('.agenda-history-table tbody').rows.length === 20");
    const scroll = await evaluate(`(() => {
      const dialog = document.querySelector('[role=dialog]');
      const body = dialog.querySelector('.accessible-modal-body');
      body.scrollTop = body.scrollHeight;
      return { top: dialog.querySelector('.accessible-modal-close').getBoundingClientRect().top, scroll: body.scrollTop };
    })()`);
    assert.ok(scroll.top >= 24 && scroll.scroll > 0);
    await client.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await waitFor("!document.querySelector('#agenda-history-status')");
    faults.missingRpcs = new Set(["/rest/v1/rpc/agenda_historico_aluno"]);
    faults.delay = 1000;
    await navigate(history);
    await waitFor("document.querySelector('[role=dialog] [role=status]')?.textContent.includes('Carregando histórico')");
    await waitFor("Boolean(document.querySelector('[role=dialog] [role=alert]'))");
    assert.equal(await evaluate("Boolean(document.querySelector('.agenda-history-summary'))"), false);
    faults.missingRpcs = null;
    faults.delay = 0;
    await click("[role=dialog] [role=alert] button");
    await waitFor(historyReady);
    await showHistorySection("atendimentos");
    await click('[aria-label="Mês anterior"]');
    await waitFor("document.querySelector('[role=dialog]')?.textContent.includes('Nenhum atendimento para este mês e filtro')");
    await click('[aria-label="Próximo mês"]');
    await waitFor("Boolean(document.querySelector('.agenda-history-table tbody tr'))");
    await click(".agenda-history-table tbody a");
    await waitFor(detailsReady);
  }
  console.log(`PASS: ${variant} captures and ${frames.length} viewport measurements.`);
}
