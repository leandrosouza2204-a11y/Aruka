import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import process from "node:process";

const candidate = process.argv.includes("--candidate");
const instance = candidate ? "aruka-agenda-qa-final" : "aruka-agenda-qa";
const offset = candidate ? -10000 : 0;
const container = `${instance}-db`;
const authPort = 55425 + offset;
const restPort = 55426 + offset;
const auth = `http://127.0.0.1:${authPort}`;
const rest = `http://127.0.0.1:${restPort}`;

function docker(args, input) {
  const result = spawnSync("docker", args, { input, encoding: "utf8", timeout: 15_000 });
  if (result.status !== 0) throw new Error(result.error?.message || result.stderr.trim() || "Docker command failed");
  return result.stdout.trim();
}

for (const [name, port, key] of [
  [container, String(55422 + offset), null],
  [`${instance}-auth`, String(authPort), "GOTRUE_DB_DATABASE_URL"],
  [`${instance}-rest`, String(restPort), "PGRST_DB_URI"],
]) {
  const [info] = JSON.parse(docker(["inspect", name]));
  assert.equal(info.Config.Labels["aruka.scope"], "agenda-qa");
  assert.equal(info.HostConfig.NetworkMode, `${instance}-net`);
  assert.deepEqual(Object.values(info.HostConfig.PortBindings).flat(), [{ HostIp: "127.0.0.1", HostPort: port }]);
  if (key) {
    const uri = new URL(info.Config.Env.find(value => value.startsWith(`${key}=`)).slice(key.length + 1));
    assert.equal(uri.hostname, container);
    assert.equal(uri.pathname, "/postgres");
  } else {
    assert.ok(info.Mounts.some(mount => mount.Name === `${instance}-data`));
  }
}

function sql(input) {
  return docker(["exec", "-i", container, "psql", "-U", "postgres", "-d", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], input);
}

async function assertSeriesLockBlocksInsert(serieId, ownerId, start, end) {
  const psql = ["exec", "-i", container, "psql", "-U", "postgres", "-d", "postgres", "-At", "-v", "ON_ERROR_STOP=1"];
  const holder = spawn("docker", psql, { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
  const closed = new Promise(resolve => holder.once("close", resolve));
  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Timed out waiting for the QA series lock")), 10_000);
      let output = "";
      holder.once("error", error => { clearTimeout(timeout); reject(error); });
      holder.once("close", code => { clearTimeout(timeout); reject(new Error(`QA lock connection ended with ${code}`)); });
      holder.stdout.on("data", chunk => {
        output += chunk;
        if (output.includes("QA_LOCK_READY")) { clearTimeout(timeout); resolve(); }
      });
      holder.stdin.write(`begin;\nselect id from public.agenda_series where id='${serieId}' and profissional_id='${ownerId}' for update;\n\\echo QA_LOCK_READY\n`);
    });
    const result = spawnSync("docker", psql, {
      encoding: "utf8", timeout: 10_000,
      input: `\\set VERBOSITY verbose
        begin;
        set local lock_timeout='1500ms';
        insert into public.agenda_compromissos (profissional_id, serie_id, ocorrencia_original, titulo, tipo, inicio, fim)
          values ('${ownerId}', '${serieId}', '${start}', 'Inserção concorrente QA', 'pessoal', '${start}', '${end}');
        rollback;`,
    });
    assert.notEqual(result.status, 0, "concurrent insert must wait on the series lock");
    assert.match(result.stderr, /55P03.+lock timeout/);
    assert.match(result.stderr, /FOR KEY SHARE/);
  } finally {
    if (holder.exitCode === null) holder.stdin.end("rollback;\n\\q\n");
    const timeout = setTimeout(() => holder.kill(), 5000);
    await closed;
    clearTimeout(timeout);
  }
}

async function request(base, path, { token, method = "GET", body } = {}) {
  let response;
  try {
    response = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
  } catch (error) {
    throw new Error(`${method} ${path.split("?")[0]}: ${error.message}`, { cause: error });
  }
  const raw = await response.text();
  return { ok: response.ok, status: response.status, data: raw ? JSON.parse(raw) : null };
}

async function professional() {
  const credentials = { email: `agenda-${randomUUID()}@example.invalid`, password: randomUUID() + "Aa9!" };
  const session = await request(auth, "/signup", {
    method: "POST",
    body: credentials,
  });
  assert.ok(session.ok, `QA Auth signup failed (${session.status}: ${session.data?.error_code})`);
  const { access_token: token, user } = session.data;
  assert.ok(token);
  assert.match(user.id, /^[a-f0-9-]{36}$/);
  const student = randomUUID();
  sql(`
    insert into public.perfis(user_id, nome, role, tipo_acesso, status)
      values ('${user.id}', 'Profissional QA', 'user', 'beta', 'ativo')
      on conflict (user_id) do update set tipo_acesso = 'beta', status = 'ativo';
    insert into public.alunos(id,user_id,nome,whatsapp,inicio,plano)
      values ('${student}', '${user.id}', 'Aluno QA', '', current_date, 'Plano QA');
    insert into public.aceites_legais(user_id, politica_versao, termos_versao, politica_aceita, termos_aceitos, aceito_em)
      values ('${user.id}', '1.0', '1.0', true, true, now());
  `);
  return { id: user.id, student, token, credentials };
}

const select = (path, user) => request(rest, path, { token: user?.token });
const rpc = (name, body, user) => request(rest, `/rpc/${name}`, { method: "POST", body, token: user?.token });
function ok(result, scenario) {
  assert.ok(result.ok, `${scenario}: HTTP ${result.status} ${result.data?.code || ""} ${result.data?.message || ""}`);
  return result.data;
}

function localToken(role) {
  const secret = docker(["exec", container, "printenv", "JWT_SECRET"]);
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const body = [encode({ alg: "HS256", typ: "JWT" }), encode({ role, exp: Math.floor(Date.now() / 1000) + 3600 })].join(".");
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}

async function browser(owner, appointmentId, scenarios = {}) {
  const { verifyAgendaInBrowser } = await import("./browser-smoke.mjs");
  await verifyAgendaInBrowser({
    credentials: owner.credentials, studentId: owner.student, appointmentId,
    anonToken: localToken("anon"), authPort, restPort, ...scenarios,
  });
}

async function deleteSyntheticOwner(owner) {
  ok(await request(auth, `/admin/users/${owner.id}`, { method: "DELETE", token: localToken("service_role") }), "delete synthetic owner through Auth");
  assert.equal(sql(`select count(*) from public.agenda_compromissos where profissional_id='${owner.id}'`), "0");
  assert.equal(sql(`select count(*) from public.agenda_eventos where profissional_id='${owner.id}'`), "0");
}

async function verifyCompetingStatusAndSeries() {
  const owner = await professional();
  const start = Date.now() + 3 * 86400000;
  const timing = {
    p_inicio: new Date(start).toISOString(),
    p_fim: new Date(start + 3600000).toISOString(),
  };
  const creation = { ...timing, p_titulo: "Concorrência QA", p_tipo: "atendimento", p_aluno_ids: [owner.student] };
  try {
    const { compromisso_id: id } = ok(await rpc("agenda_criar_compromisso", creation, owner), "create competing status fixture");
    const [appointment] = ok(await select(`/agenda_compromissos?id=eq.${id}`, owner), "read status fixture");
    const responses = await Promise.all(["confirmado", "cancelado"].map(status =>
      rpc("agenda_transicionar_status", {
        p_compromisso_id: id, p_versao: appointment.updated_at, p_novo_status: status, p_request_id: randomUUID(),
        p_origem_confirmacao: status === "confirmado" ? "QA" : null,
      }, owner)));
    assert.equal(responses.filter(response => response.ok).length, 1);
    assert.equal(responses.find(response => !response.ok).status, 409);
    const statusHistory = ok(await select(`/agenda_eventos?compromisso_id=eq.${id}`, owner), "status race history");
    assert.equal(statusHistory.length, 1);
    assert.equal(statusHistory[0].status_novo, responses.find(response => response.ok).data.status);

    const seriesTime = {
      p_inicio: new Date(start + 86400000).toISOString(),
      p_fim: new Date(start + 90000000).toISOString(),
    };
    const { compromisso_ids: [anchor, sibling] } = ok(await rpc("agenda_criar_compromisso", {
      ...creation, ...seriesTime, p_recorrencia: { frequencia: "semanal", intervalo: 1, quantidade: 2 },
    }, owner), "create individual versus series fixture");
    const [base] = ok(await select(`/agenda_compromissos?id=eq.${anchor}`, owner), "read anchor");
    const preview = ok(await rpc("agenda_previa_serie", { p_compromisso_id: anchor, p_operacao: "editar" }, owner), "series preview");
    assert.equal(preview.ancora_versao, base.updated_at);
    const edit = { ...creation, ...seriesTime, p_compromisso_id: anchor, p_observacoes: "" };
    const [single, bulk] = await Promise.all([
      rpc("agenda_editar_ocorrencia", { ...edit, p_titulo: "Edição individual", p_versao: base.updated_at, p_request_id: randomUUID() }, owner),
      rpc("agenda_editar_serie_protegida", { ...edit, p_titulo: "Edição da série", p_previa: preview, p_request_id: randomUUID() }, owner),
    ]);
    assert.equal([single, bulk].filter(response => response.ok).length, 1);
    assert.equal([single, bulk].find(response => !response.ok).status, 409);
    const rows = ok(await select(`/agenda_compromissos?id=in.(${anchor},${sibling})`, owner), "inspect competing edits");
    assert.equal(rows.find(row => row.id === anchor).is_exception, single.ok);
    assert.equal(rows.find(row => row.id === sibling).titulo, single.ok ? creation.p_titulo : "Edição da série");
    console.log("PASS: competing status transitions and individual edit versus series edit, with one winner and no partial updates.");
  } finally {
    await deleteSyntheticOwner(owner);
  }
}

if (process.argv.includes("--race-only")) {
  await verifyCompetingStatusAndSeries();
  process.exit(0);
}

if (process.argv.includes("--history-only")) {
  const owner = await professional();
  try {
    const now = new Date();
    const nextMonth = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 5, 1, 3);
    const previousMonth = new Date(nextMonth - 86400000).toISOString().slice(0, 7);
    const destinationMonth = new Date(nextMonth).toISOString().slice(0, 7);
    const readMonth = async (month) => ok(await rpc("agenda_historico_aluno", {
      p_aluno_id: owner.student, p_mes: `${month}-01`,
    }, owner), `read student month ${month}`);
    const { compromisso_id: id } = ok(await rpc("agenda_criar_compromisso", {
      p_titulo: "Fronteira mensal QA", p_tipo: "atendimento", p_aluno_ids: [owner.student],
      p_inicio: new Date(nextMonth - 60000).toISOString(), p_fim: new Date(nextMonth).toISOString(),
    }, owner), "create just before São Paulo month boundary");
    assert.deepEqual((await readMonth(previousMonth)).aulas.map(row => row.id), [id]);
    assert.deepEqual((await readMonth(destinationMonth)).aulas, []);
    let [appointment] = ok(await select(`/agenda_compromissos?id=eq.${id}`, owner), "read monthly fixture");
    for (const seconds of [0, 3600]) {
      const start = nextMonth + seconds * 1000;
      appointment = ok(await rpc("agenda_reagendar_ocorrencia", {
        p_compromisso_id: id, p_versao: appointment.updated_at, p_request_id: randomUUID(),
        p_inicio: new Date(start).toISOString(), p_fim: new Date(start + 60000).toISOString(),
      }, owner), "reschedule across or within the boundary");
      assert.equal(appointment.id, id);
    }
    assert.deepEqual((await readMonth(previousMonth)).aulas, []);
    assert.deepEqual((await readMonth(destinationMonth)).aulas.map(row => row.id), [id]);
    const occurrenceMonth = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(now).slice(0, 7);
    const { eventos: events } = await readMonth(occurrenceMonth);
    assert.equal(events.length, 2);
    assert.equal(new Set(events.map(event => event.id)).size, 2);
    assert.ok(events.every(event => event.compromisso_id === id && event.tipo === "reagendamento"));
    assert.equal(Date.parse(events[0].inicio_novo), Date.parse(events[1].inicio_anterior));
    console.log("PASS: São Paulo month boundary, stable occurrence ID and two distinct, ordered reschedule events.");
  } finally {
    await deleteSyntheticOwner(owner);
  }
  process.exit(0);
}

if (process.argv.includes("--browser-only")) {
  const premiumEvidence = process.argv.find(argument => argument.startsWith("--premium-evidence="))?.split("=")[1];
  if (premiumEvidence) assert.ok(candidate && ["before", "after", "polish-before", "polish-after"].includes(premiumEvidence));
  const owner = await professional();
  const other = await professional();
  try {
    const start = new Date(Date.now() + 9 * 86400000).setUTCHours(15, 0, 0, 0);
    const secondStudent = randomUUID();
    sql(`insert into public.alunos(id,user_id,nome,whatsapp,inicio,plano)
      values ('${secondStudent}', '${owner.id}', 'Segundo aluno QA', '(11) 99999-0000', current_date, 'Plano QA')`);
    const { compromisso_id: id } = ok(await rpc("agenda_criar_compromisso", {
      p_titulo: "Atendimento QA do navegador", p_tipo: "atendimento",
      p_inicio: new Date(start).toISOString(), p_fim: new Date(start + 3600000).toISOString(), p_aluno_ids: [owner.student, secondStudent],
    }, owner), "create browser fixture");
    const now = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format();
    const month = now.slice(0, 7);
    ok(await rpc("agenda_criar_compromisso", {
      p_titulo: "Agenda mensal QA", p_tipo: "atendimento", p_aluno_ids: [owner.student],
      p_inicio: `${month}-01T06:00:00.000Z`, p_fim: `${month}-01T07:00:00.000Z`,
      p_recorrencia: { frequencia: "diaria", intervalo: 1, quantidade: 23 },
    }, owner), "create more than one history presentation page");
    const seriesStart = start + 25 * 86400000;
    const { compromisso_ids: seriesIds } = ok(await rpc("agenda_criar_compromisso", {
      p_titulo: "Série QA do navegador", p_tipo: "atendimento", p_aluno_ids: [owner.student],
      p_inicio: new Date(seriesStart).toISOString(), p_fim: new Date(seriesStart + 3600000).toISOString(),
      p_recorrencia: { frequencia: "semanal", intervalo: 1, quantidade: 2 },
    }, owner), "create preview fixture");
    const { compromisso_id: foreignId } = ok(await rpc("agenda_criar_compromisso", {
      p_titulo: "Outro profissional QA", p_tipo: "atendimento", p_aluno_ids: [other.student],
      p_inicio: new Date(start).toISOString(), p_fim: new Date(start + 3600000).toISOString(),
    }, other), "create cross-owner deep-link fixture");
    const classificationIds = [];
    let polishFixtures;
    if (premiumEvidence) {
      for (const [days, hour, title, status] of [
        [-1, 15, "Força e estabilidade", "concluido"],
        [-1, 17, "Mobilidade funcional", "falta"],
        [0, 16, "Treino de potência", "cancelado"],
        [1, 15, "Preparação física", "confirmado"],
        [2, 18, "Treino de recuperação", "agendado"],
      ]) {
        const from = new Date(Date.now() + days * 86400000).setUTCHours(hour, 0, 0, 0);
        const { compromisso_id: fixtureId } = ok(await rpc("agenda_criar_compromisso", {
          p_titulo: title, p_tipo: "atendimento", p_aluno_ids: [owner.student],
          p_inicio: new Date(from).toISOString(), p_fim: new Date(from + 3600000).toISOString(),
        }, owner), "create visual evidence fixture");
        const [fixture] = ok(await select(`/agenda_compromissos?id=eq.${fixtureId}&select=updated_at`, owner), "read visual fixture version");
        assert.ok(fixture?.updated_at);
        const version = fixture.updated_at;
        if (status !== "agendado") {
          ok(await rpc("agenda_transicionar_status", {
            p_compromisso_id: fixtureId, p_versao: version, p_request_id: randomUUID(),
            p_novo_status: status, p_origem_confirmacao: status === "confirmado" ? "Resposta sintética QA" : null,
          }, owner), "classify visual evidence fixture");
        } else {
          ok(await rpc("agenda_reagendar_ocorrencia", {
            p_compromisso_id: fixtureId, p_versao: version, p_request_id: randomUUID(),
            p_inicio: new Date(from + 3600000).toISOString(), p_fim: new Date(from + 7200000).toISOString(),
          }, owner), "record visual evidence reschedule");
        }
      }
    }
    if (premiumEvidence?.startsWith("polish-")) {
      const longTitle = "Treino de força e estabilidade com progressão de cargas";
      const fixtureDate = new Date(Date.now() - 86400000);
      const lastDay = fixtureDate.setUTCHours(20, 0, 0, 0);
      const fixtures = [];
      for (const [title, time] of [[longTitle, lastDay], ["Pilates", lastDay + 3600000]]) {
        const { compromisso_id: fixtureId } = ok(await rpc("agenda_criar_compromisso", {
          p_titulo: title, p_tipo: "atendimento", p_aluno_ids: [owner.student],
          p_inicio: new Date(time).toISOString(), p_fim: new Date(time + 3600000).toISOString(),
        }, owner), "create polish evidence appointment");
        fixtures.push(fixtureId);
      }
      polishFixtures = { pendingId: fixtures[0], longTitle, secondStudent };
    }
    if (process.argv.includes("--access")) {
      for (const daysAgo of [1, 2]) {
        const past = new Date(Date.now() - daysAgo * 86400000).setUTCHours(15, 0, 0, 0);
        const { compromisso_id: classificationId } = ok(await rpc("agenda_criar_compromisso", {
          p_titulo: "Classificação pendente QA", p_tipo: "pessoal",
          p_inicio: new Date(past).toISOString(), p_fim: new Date(past + 3600000).toISOString(),
        }, owner), "create pending classification fixture");
        classificationIds.push(classificationId);
      }
    }
    await browser(owner, id, { seriesIds, foreignId, secondStudent, classificationIds, missingId: randomUUID(), checkPagination: true, checkPwa: process.argv.includes("--pwa"), premiumEvidence, polishFixtures });
  } finally {
    await deleteSyntheticOwner(owner);
    await deleteSyntheticOwner(other);
  }
  process.exit(0);
}

const owner = await professional();
const other = await professional();
const inicio = new Date(Date.now() + 48 * 3600000).toISOString();
const fim = new Date(Date.parse(inicio) + 3600000).toISOString();
const creation = { p_titulo: "Atendimento QA", p_tipo: "atendimento", p_inicio: inicio, p_fim: fim, p_aluno_ids: [owner.student] };
const { compromisso_id: id } = ok(await rpc("agenda_criar_compromisso", creation, owner), "create own appointment");
const path = `/agenda_compromissos?id=eq.${id}`;
const [row] = ok(await select(path, owner), "read own appointment");
assert.equal(row.profissional_id, owner.id);
assert.deepEqual(ok(await select(path, other), "RLS cross-owner read"), []);
assert.equal((await select(path)).ok, false, "anon SELECT");

const confirm = { p_compromisso_id: id, p_versao: row.updated_at, p_novo_status: "confirmado", p_request_id: randomUUID(), p_origem_confirmacao: "Resposta sintética" };
assert.equal((await rpc("agenda_transicionar_status", confirm, other)).ok, false, "cross-owner mutation");
assert.equal((await rpc("agenda_transicionar_status", confirm)).ok, false, "anon mutation");
const simultaneous = await Promise.all([rpc("agenda_transicionar_status", confirm, owner), rpc("agenda_transicionar_status", confirm, owner)]);
simultaneous.forEach(response => assert.equal(ok(response, "simultaneous replay").status, "confirmado"));

const direct = await request(rest, path, { token: owner.token, method: "PATCH", body: { status: "agendado", profissional_id: other.id } });
assert.equal(direct.ok, false, "direct update");
assert.equal((await rpc("agenda_atualizar_status", { p_compromisso_id: id, p_status: "agendado" }, owner)).ok, false, "legacy RPC");
assert.equal((await rpc("agenda_lock_serie_ocorrencia", { p_id: id, p_actor: owner.id }, owner)).ok, false, "private function exposure");
const eventsPath = `/agenda_eventos?compromisso_id=eq.${id}`;
assert.equal((await request(rest, eventsPath, { token: owner.token, method: "DELETE" })).ok, false, "event deletion");
const events = ok(await select(eventsPath, owner), "read own immutable history");
assert.equal(events.length, 1);
assert.equal(events[0].status_novo, "confirmado");
assert.deepEqual(ok(await select(eventsPath, other), "RLS cross-owner history"), []);

const month = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(inicio)).slice(0, 7);
const args = { p_aluno_id: owner.student, p_mes: `${month}-01` };
const history = ok(await rpc("agenda_historico_aluno", args, owner), "student history");
assert.equal(history.aulas[0].id, id);
assert.equal(history.aulas[0].status, "confirmado");
assert.equal(ok(await rpc("agenda_historico_aluno", args, other), "RLS cross-owner student history"), null);

const edit = {
  p_compromisso_id: id, p_versao: simultaneous[0].data.updated_at, p_tipo: "atendimento",
  p_inicio: inicio, p_fim: fim, p_observacoes: "", p_aluno_ids: [owner.student],
};
const editPayloads = ["Edição A", "Edição B"].map(title => ({ ...edit, p_titulo: title, p_request_id: randomUUID() }));
const edits = await Promise.all(editPayloads.map(payload => rpc("agenda_editar_ocorrencia", payload, owner)));
assert.equal(edits.filter(result => result.ok).length, 1, "only one editor may commit");
const stale = edits.find(result => !result.ok);
assert.equal(stale.status, 409);
assert.equal(stale.data.message, "AGENDA_STALE_VERSION");
const winner = edits.find(result => result.ok).data;
assert.equal(winner.status, "confirmado");

const shift = (value, hours) => new Date(Date.parse(value) + hours * 3600000).toISOString();
const moves = await Promise.all([2, 4].map(offsetHours =>
  rpc("agenda_reagendar_ocorrencia", {
    p_compromisso_id: id, p_versao: winner.updated_at, p_request_id: randomUUID(),
    p_inicio: shift(inicio, offsetHours), p_fim: shift(fim, offsetHours),
  }, owner)));
assert.equal(moves.filter(result => result.ok).length, 1, "only one reschedule may commit");
assert.equal(moves.find(result => !result.ok).status, 409);
const moved = moves.find(result => result.ok).data;
assert.equal(moved.status, "agendado");
assert.equal(ok(await select(eventsPath, owner), "no duplicate reschedule events").filter(event => event.tipo === "reagendamento").length, 1);
const conflicting = await rpc("agenda_criar_compromisso", { ...creation, p_inicio: moved.inicio, p_fim: moved.fim }, owner);
assert.equal(conflicting.ok, false);
assert.equal(conflicting.data.code, "23P01");

const series = ok(await rpc("agenda_criar_compromisso", {
  ...creation, p_inicio: shift(inicio, 24), p_fim: shift(fim, 24),
  p_recorrencia: { frequencia: "semanal", intervalo: 1, quantidade: 2 },
}, owner), "create recurring appointments");
const [anchor, exception] = series.compromisso_ids;
const [special] = ok(await select(`/agenda_compromissos?id=eq.${exception}`, owner), "read occurrence");
ok(await rpc("agenda_editar_ocorrencia", {
  ...edit, p_compromisso_id: exception, p_versao: special.updated_at, p_request_id: randomUUID(),
  p_titulo: "Exceção QA", p_inicio: special.inicio, p_fim: special.fim,
}, owner), "mark individual exception");
const preview = operation => rpc("agenda_previa_serie", { p_compromisso_id: anchor, p_operacao: operation }, owner);
const editPreview = ok(await preview("editar"), "preview series edit");
assert.deepEqual(editPreview.itens.map(item => item.id), [anchor]);
const seriesEdit = {
  p_compromisso_id: anchor, p_previa: editPreview, p_request_id: randomUUID(), p_titulo: "Série reagendada",
  p_tipo: "atendimento", p_inicio: shift(inicio, 26), p_fim: shift(fim, 26),
  p_observacoes: "", p_aluno_ids: [owner.student],
};
const changed = ok(await rpc("agenda_editar_serie_protegida", seriesEdit, owner), "edit series");
assert.deepEqual(changed.comunicacoes.map(item => item.id), [anchor]);
assert.deepEqual(changed.comunicacoes[0].alunos.map(item => item.id), [owner.student]);
assert.equal(Date.parse(changed.comunicacoes[0].inicioAnterior), Date.parse(shift(inicio, 24)));
const cancel = { p_compromisso_id: anchor, p_previa: ok(await preview("cancelar"), "preview series cancellation"), p_request_id: randomUUID() };
const pendingEdit = { ...seriesEdit, p_previa: ok(await preview("editar"), "preview again"), p_request_id: randomUUID() };
const cancellations = await Promise.all(Array.from({ length: 2 }, () => rpc("agenda_cancelar_serie_protegida", cancel, owner)));
cancellations.forEach(result => assert.deepEqual(ok(result, "series cancellation replay").comunicacoes.map(item => item.id), [anchor]));
assert.equal(ok(await select(`/agenda_compromissos?id=eq.${exception}`, owner), "preserved exception")[0].status, "agendado");
assert.equal(ok(await select(`/agenda_eventos?compromisso_id=eq.${anchor}`, owner), "series event audit").length, 2);
assert.equal((await rpc("agenda_editar_serie_protegida", pendingEdit, owner)).status, 409, "reject preview after eligibility changes");

const raceStart = shift(inicio, 24 * 20);
const raceEnd = shift(fim, 24 * 20);
const race = ok(await rpc("agenda_criar_compromisso", {
  ...creation, p_inicio: raceStart, p_fim: raceEnd,
  p_recorrencia: { frequencia: "semanal", intervalo: 1, quantidade: 2 },
}, owner), "create separate series for competing mutations");
const raceId = race.compromisso_ids[0];
await assertSeriesLockBlocksInsert(race.serie_id, owner.id, shift(raceStart, 24), shift(raceEnd, 24));
const [raceEditPreview, raceCancelPreview] = await Promise.all(["editar", "cancelar"].map(op =>
  rpc("agenda_previa_serie", { p_compromisso_id: raceId, p_operacao: op }, owner)));
const raceResults = await Promise.all([
  rpc("agenda_editar_serie_protegida", {
    ...seriesEdit, p_compromisso_id: raceId, p_previa: ok(raceEditPreview, "race edit preview"),
    p_request_id: randomUUID(), p_inicio: shift(raceStart, 2), p_fim: shift(raceEnd, 2),
  }, owner),
  rpc("agenda_cancelar_serie_protegida", {
    p_compromisso_id: raceId, p_previa: ok(raceCancelPreview, "race cancellation preview"), p_request_id: randomUUID(),
  }, owner),
]);
assert.equal(raceResults.filter(result => result.ok).length, 1);
assert.equal(raceResults.find(result => !result.ok).status, 409);
const raceHistory = ok(await select(`/agenda_eventos?compromisso_id=in.(${race.compromisso_ids.join(",")})`, owner), "series race history");
assert.equal(raceHistory.length, 2);
assert.equal(new Set(raceHistory.map(event => event.tipo)).size, 1, "only one type of batch event may commit");
console.log("PASS: Auth, PostgREST own/cross/anon access, protected creation, concurrent edit, simultaneous replays, recurring operations, history and series communications.");

if (process.argv.includes("--browser")) await browser(owner, id);
await deleteSyntheticOwner(owner);
assert.equal(sql(`select count(*) from auth.users where id='${other.id}'`), "1");
console.log("PASS: deleting the synthetic professional through Auth removes only that professional's agenda and history.");
await deleteSyntheticOwner(other);
