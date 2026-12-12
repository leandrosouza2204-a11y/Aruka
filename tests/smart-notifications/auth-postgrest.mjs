import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID, createHmac } from 'node:crypto';

const container = 'aruka-smart-notifications-qa-db';
function docker(args, input) {
  const result = spawnSync('docker', args, { input, encoding: 'utf8', timeout: 15000 });
  if (result.status !== 0) throw new Error(result.stderr || 'docker failed');
  return result.stdout.trim();
}
const [info] = JSON.parse(docker(['inspect', container]));
assert.equal(info.Config.Labels['aruka.scope'], 'smart-notifications-qa');
assert.equal(info.HostConfig.NetworkMode, 'aruka-smart-notifications-qa-net');
assert.ok(info.Mounts.some(m => m.Name === 'aruka-smart-notifications-qa-data'));
for (const [name, port, key] of [['aruka-smart-notifications-qa-auth', '46425', 'GOTRUE_DB_DATABASE_URL'], ['aruka-smart-notifications-qa-rest', '46426', 'PGRST_DB_URI']]) {
  const [service] = JSON.parse(docker(['inspect', name]));
  assert.equal(service.Config.Labels['aruka.scope'], 'smart-notifications-qa');
  assert.equal(service.HostConfig.NetworkMode, 'aruka-smart-notifications-qa-net');
  assert.deepEqual(Object.values(service.HostConfig.PortBindings).flat(), [{ HostIp: '127.0.0.1', HostPort: port }]);
  const uri = new URL(service.Config.Env.find(value => value.startsWith(key + '=')).slice(key.length + 1));
  assert.equal(uri.hostname, container);
  assert.equal(uri.pathname, '/postgres');
}
const sql = text => docker(['exec', '-i', container, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At'], text);
async function request(base, path, token, method = 'GET', body) {
  const response = await fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', Connection: 'close', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000),
  }).catch(cause => { throw new Error(method + ' ' + path.split('?')[0] + ' could not reach isolated QA', { cause }); });
  const raw = await response.text();
  return { status: response.status, data: raw ? JSON.parse(raw) : null };
}
async function user(professional) {
  const result = await request('http://127.0.0.1:46425', '/signup', null, 'POST', { email: `smart-${randomUUID()}@example.invalid`, password: `${randomUUID()}Aa9!` });
  assert.equal(result.status, 200, 'signup');
  const id = result.data.user.id;
  assert.match(id, /^[0-9a-f-]{36}$/);
  sql(`insert into public.perfis(user_id,nome,role,tipo_acesso,status) values ('${id}','QA','${professional ? 'user' : 'student'}','${professional ? 'beta' : 'pendente'}','ativo') on conflict (user_id) do update set role=excluded.role,tipo_acesso=excluded.tipo_acesso,status=excluded.status;`);
  return { id, token: result.data.access_token };
}
function localToken(role = 'anon') {
  const secret = docker(['exec', container, 'printenv', 'JWT_SECRET']);
  const enc = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const payload = `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ role, exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  return `${payload}.${createHmac('sha256', secret).update(payload).digest('base64url')}`;
}
const actors = [];
try {
  const a = await user(true); actors.push(a);
  const b = await user(true); actors.push(b);
  const student = await user(false); actors.push(student);
  sql(`insert into public.smart_notifications(professional_id,event_key,category,event_type,title,body) values ('${a.id}','qa-a','agenda','qa','QA',''),('${b.id}','qa-b','agenda','qa','QA','');`);
  const path = '/smart_notifications?select=event_key';
  const ra = await request('http://127.0.0.1:46426', path, a.token);
  assert.equal(ra.status, 200); assert.deepEqual(ra.data.map(x => x.event_key), ['qa-a']);
  const rb = await request('http://127.0.0.1:46426', path, b.token);
  assert.equal(rb.status, 200); assert.deepEqual(rb.data.map(x => x.event_key), ['qa-b']);
  const studentPrefs = await request('http://127.0.0.1:46426', '/smart_notification_preferences', student.token, 'POST', {});
  assert.equal(studentPrefs.status, 403);
  const anonymous = await request('http://127.0.0.1:46426', path, localToken());
  assert.ok([401, 403].includes(anonymous.status));
  const forged = await request('http://127.0.0.1:46426', '/smart_notifications', a.token, 'POST', { professional_id: a.id, event_key: 'forged', category: 'agenda', event_type: 'qa', title: 'QA', body: '' });
  assert.ok([401, 403].includes(forged.status));
  console.log('PASS: Auth signup, PostgREST ownership, student, anonymous and forged insertion');
  const rest = 'http://127.0.0.1:46426';
  const api = (path, actor, method, body) => request(rest, path, actor?.token, method, body);
  const rpc = (name, actor, body) => api('/rpc/' + name, actor, 'POST', body);
  const denied = result => assert.ok([401, 403, 404].includes(result.status), 'expected permission denial');
  const one = '/smart_notifications?event_key=eq.qa-a';
  assert.equal((await api(one, b, 'PATCH', { read_at: new Date().toISOString() })).status, 204);
  assert.equal((await api(one + '&select=read_at', a)).data[0].read_at, null);
  assert.equal((await api(one, a, 'PATCH', { read_at: '2000-01-01T00:00:00Z' })).status, 204);
  const readAt = (await api(one + '&select=read_at', a)).data[0].read_at;
  assert.ok(Date.parse(readAt) > Date.now() - 120000);
  assert.equal((await api(one, a, 'PATCH', { read_at: null })).status, 204);
  assert.equal((await api(one + '&select=read_at', a)).data[0].read_at, readAt);
  denied(await api(one, a, 'PATCH', { professional_id: b.id }));
  denied(await api(one, a, 'DELETE'));
  denied(await api('/smart_notification_jobs', a));
  denied(await api('/smart_notification_deliveries', a));
  assert.equal((await api('/smart_notification_preferences', a, 'POST', { upcoming_lead_minutes: -1 })).status, 400);
  assert.throws(() => sql("update public.smart_notifications set target_path = '/agenda?compromisso=%2F' where professional_id = '" + a.id + "'"), /check constraint/);

  const device = { p_endpoint: 'https://fcm.googleapis.com/wp/' + randomUUID(), p_p256dh: 'B' + 'A'.repeat(86), p_auth: 'A'.repeat(22) };
  const register = await rpc('smart_push_register', a, device);
  assert.equal(register.status, 200, register.data?.code + " " + register.data?.message);
  const deviceId = register.data;
  assert.match(deviceId, /^[a-f0-9-]{36}$/);
  assert.deepEqual((await rpc('smart_push_devices', b, {})).data, []);
  assert.equal((await rpc('smart_push_revoke', b, { p_id: deviceId })).data, false);
  denied(await rpc('smart_push_register', b, device));
  denied(await rpc('smart_push_register', student, device));
  assert.equal((await rpc('smart_push_devices', a, {})).data[0].id, deviceId);
  assert.equal((await rpc('smart_push_devices', a, {})).data[0].endpoint, undefined);
  assert.equal((await rpc('smart_push_register', a, { ...device, p_endpoint: 'https://example.invalid/push' })).status, 400);
  assert.equal((await api('/smart_notification_preferences', a, 'POST', { push_enabled: true, quiet_start: '00:00', quiet_end: '23:59' })).status, 201);

  const pupil = randomUUID();
  sql("insert into public.alunos(id,user_id,nome,whatsapp,inicio,plano) values ('" + pupil + "','" + a.id + "','Aluno sintético','','2026-12-09','QA')");
  const start = Date.now() + 70 * 60000;
  const utc = timestamp => new Date(timestamp).toISOString();
  const creation = await rpc('agenda_criar_compromisso', a, {
    p_titulo: 'Atendimento sintético', p_tipo: 'atendimento', p_inicio: utc(start),
    p_fim: utc(start + 30 * 60000), p_aluno_ids: [pupil],
  });
  assert.equal(creation.status, 200, creation.data?.message);
  const occurrence = creation.data.compromisso_id;
  assert.match(occurrence, /^[a-f0-9-]{36}$/);
  const upcoming = "/smart_notifications?event_type=eq.upcoming&target_path=eq." + encodeURIComponent('/agenda?compromisso=' + occurrence);
  assert.deepEqual((await api(upcoming, a)).data, []);
  const now = utc(Date.now() - 1000);
  const activation = utc(Date.now() - 3600000);
  const enqueue = "select private.smart_enqueue_agenda('" + now + "','" + activation + "',100);";
  assert.ok(Number(sql(enqueue)) >= 2);
  assert.equal(sql(enqueue), '0');
  const count = (table, filter) => Number(sql("select count(*) from " + table + " where " + filter + ";"));
  const jobs = "source_id='" + occurrence + "'";
  assert.equal(count('private.smart_notification_jobs', jobs), 2);
  const claim = timestamp => "select id || ':' || lease_token from private.smart_claim_agenda('" + timestamp + "',100);";
  const reserved = sql(claim(now)).split('\n');
  assert.ok(reserved.length >= 2);
  assert.equal(sql(claim(now)), '');
  const recoveredAt = utc(Date.parse(now) + 3 * 60000);
  const recovered = sql(claim(recoveredAt)).split('\n');
  assert.equal(recovered.length, reserved.length);
  const complete = (reservation, timestamp) => {
    const [id, token] = reservation.split(':');
    return "select private.smart_complete_agenda('" + id + "','" + token + "','" + timestamp + "','" + activation + "');";
  };
  assert.equal(sql(complete(reserved[0], recoveredAt)), 'stale');
  sql('begin; ' + complete(recovered[0], recoveredAt) + ' rollback;');
  assert.deepEqual((await api(upcoming, a)).data, []);
  for (const reservation of recovered) assert.equal(sql(complete(reservation, recoveredAt)), 'completed');
  assert.equal(sql(complete(recovered[0], recoveredAt)), 'stale');
  assert.equal((await api(upcoming, a)).data.length, 1);
  assert.deepEqual((await api(upcoming, b)).data, []);
  assert.equal(count('private.smart_notification_deliveries', "subscription_id='" + deviceId + "' and state='pending'"), 2);

  sql("update private.smart_notification_deliveries set next_attempt_at=now() where subscription_id='" + deviceId + "';");
  const worker = { token: localToken('service_role') };
  denied(await rpc('smart_push_claim', a, { p_limit: 20 }));
  assert.deepEqual((await rpc('smart_push_claim', worker, { p_limit: 20 })).data, []);
  // Silence holds push while the internal notifications stay visible.
  assert.equal(count('private.smart_notification_deliveries', "subscription_id='" + deviceId + "' and state in ('pending','cancelled')"), 2);
  const quietEnd = sql("select private.smart_push_ready(d, '2026-12-10T04:00:00Z') from private.smart_notification_deliveries d where d.subscription_id='" + deviceId + "' limit 1;");
  assert.equal(quietEnd, '', 'expired Agenda delivery stays ineligible');

  assert.equal((await api('/smart_notification_preferences?professional_id=eq.' + a.id, a, 'PATCH',
    { quiet_start: '00:00', quiet_end: '00:00' })).status, 204);
  // Reset the synthetic schedule to exercise bounded status transitions without a Web Push request.
  sql("update private.smart_notification_deliveries set state='pending',next_attempt_at=now(),finished_at=null where subscription_id='" + deviceId + "';");
  const claims = (await rpc('smart_push_claim', worker, { p_limit: 20 })).data.filter(d => d.subscription_id === deviceId);
  assert.equal(claims.length, 2);
  const [transient, accepted] = claims;
  const finish = (claim, status) => rpc('smart_push_finish', worker, { p_id: claim.id, p_lease_token: claim.lease_token, p_status: status });
  assert.equal((await finish(transient, 503)).data, true);
  assert.equal((await finish(transient, 200)).data, false);
  assert.equal(count('private.smart_notification_deliveries', "id='" + transient.id + "' and state='pending' and next_attempt_at > now()"), 1);
  assert.equal((await finish(accepted, 201)).data, true);
  assert.equal(count('private.smart_notification_deliveries', "id='" + accepted.id + "' and state='accepted'"), 1);
  assert.equal((await rpc('smart_push_revoke', a, { p_id: deviceId })).data, true);
  assert.equal(count('private.smart_notification_deliveries', "subscription_id='" + deviceId + "' and state='cancelled'"), 1);

  const gone = (await rpc('smart_push_register', a, { ...device, p_endpoint: 'https://fcm.googleapis.com/wp/' + randomUUID() })).data;
  assert.match(gone, /^[a-f0-9-]{36}$/);
  sql("insert into private.smart_notification_deliveries (professional_id,notification_id,subscription_id,channel,expires_at) " +
    "select professional_id,id,'" + gone + "','WEB_PUSH',now()+interval '1 hour' from public.smart_notifications " +
    "where professional_id='" + a.id + "' and event_type='upcoming';");
  const [expiredDevice] = (await rpc('smart_push_claim', worker, { p_limit: 20 })).data.filter(d => d.subscription_id === gone);
  assert.equal((await finish(expiredDevice, 410)).data, true);
  assert.equal(count('private.smart_push_subscriptions', "id='" + gone + "' and revoked_at is not null"), 1);
  console.log('PASS: real Auth/PostgREST, permissions, device isolation, and Agenda source to persisted notification with lease recovery and rollback');
  const scheduledAt = utc(Date.now());
  const seed = (minutes, status = 'agendado', duration = 15, type = 'atendimento') => {
    const id = randomUUID();
    const begins = Date.parse(scheduledAt) + minutes * 60000;
    sql("insert into public.agenda_compromissos(id,profissional_id,titulo,tipo,inicio,fim,status) values ('" +
      id + "','" + a.id + "','Ocorrência QA','" + type + "','" + utc(begins) + "','" +
      utc(begins + duration * 60000) + "','" + status + "');");
    return id;
  };
  const cancelled = seed(180);
  const confirmed = seed(240);
  const rescheduled = seed(290);
  const ignored = seed(350, 'agendado', 15, 'pessoal');
  const classification = seed(-30);
  const boundary = seed(130);
  const findJobs = id => "source_id='" + id + "'";
  sql("select private.smart_enqueue_agenda('" + scheduledAt + "','" + activation + "',100);");
  assert.equal(count('private.smart_notification_jobs', findJobs(ignored)), 0);
  assert.equal(count('private.smart_notification_jobs', findJobs(classification) + " and event_type='classification_pending'"), 1);
  sql("update public.agenda_compromissos set status='cancelado' where id='" + cancelled + "';");
  sql("update public.agenda_compromissos set status='confirmado',confirmacao_origem='manual',confirmacao_autor=profissional_id,confirmacao_em=now() where id='" + confirmed + "';");
  sql("update public.agenda_compromissos set inicio=inicio + interval '3 hours', fim=fim + interval '3 hours' where id='" + rescheduled + "';");
  sql("update private.smart_notification_jobs set due_at=now() - interval '4 minutes', expires_at=now() - interval '1 minute' where source_id='" + boundary + "';");

  const { spawn } = await import('node:child_process');
  const args = ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1'];
  const holder = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  const closed = new Promise(resolve => holder.once('close', resolve));
  let holderOutput = '';
  let holderErrors = '';
  holder.stderr.on('data', chunk => { holderErrors += chunk; });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for the first worker')), 15000);
      holder.once('error', error => { clearTimeout(timer); reject(error); });
      holder.once('close', () => { clearTimeout(timer); reject(new Error(holderErrors || 'First worker exited')); });
      holder.stdout.on('data', chunk => {
        holderOutput += chunk;
        if (holderOutput.includes('QA_CLAIM_READY')) { clearTimeout(timer); resolve(); }
      });
      // Reserve one job and hold its row lock while a second worker claims the rest.
      holder.stdin.write("begin;\nselect id || ':' || lease_token from private.smart_claim_agenda('" + scheduledAt +
        "',1);\n\\echo QA_CLAIM_READY\n");
    });
    const first = holderOutput.match(/[a-f0-9-]{36}:[a-f0-9-]{36}/)?.[0];
    assert.ok(first);
    const others = sql(claim(scheduledAt)).split('\n').filter(Boolean);
    assert.ok(others.length >= 3);
    assert.ok(others.every(item => item.split(':')[0] !== first.split(':')[0]));
    holder.stdin.end('commit;\n\\q\n');
    assert.equal(await closed, 0, holderErrors);
    for (const reservation of [first, ...others]) sql(complete(reservation, scheduledAt));
  } finally {
    if (holder.exitCode === null) holder.kill();
    await closed;
  }

  for (const id of [cancelled, confirmed, rescheduled, boundary]) {
    assert.equal(count('private.smart_notification_jobs', findJobs(id) + " and state='cancelled'"), 1);
  }
  assert.equal(count('private.smart_notification_jobs', findJobs(classification) + " and state='completed'"), 1);
  const disabled = seed(400);
  sql("select private.smart_enqueue_agenda('" + scheduledAt + "','" + activation + "',100);");
  assert.equal((await api('/smart_notification_preferences?professional_id=eq.' + a.id, a, 'PATCH', { agenda_enabled: false })).status, 204);
  for (const reservation of sql(claim(scheduledAt)).split('\n').filter(Boolean)) sql(complete(reservation, scheduledAt));
  assert.equal(count('private.smart_notification_jobs', findJobs(disabled) + " and state='cancelled'"), 1);


  const preferenceRow = '/smart_notification_preferences?professional_id=eq.' + a.id;
  assert.equal((await api(preferenceRow, a, 'PATCH', { contract_lead_days: [31] })).status, 400);
  assert.equal((await api(preferenceRow, a, 'PATCH', { quiet_start: '24:00' })).status, 400);
  assert.equal((await api(preferenceRow, a, 'PATCH', { contract_lead_days: [5] })).status, 204);
  const contract = randomUUID();
  sql("insert into public.aluno_contratos(id,user_id,aluno_id,inicio,vencimento) values ('" + contract + "','" + a.id + "','" + pupil +
    "',(now() at time zone 'America/Sao_Paulo')::date-30,(now() at time zone 'America/Sao_Paulo')::date+3);");
  sql("select private.smart_contract_cycle(now(),now()-interval '1 day',100);");
  const finance = '/smart_notifications?category=eq.financeiro&select=title,target_path';
  assert.equal((await api(finance, a)).data.filter(row => row.target_path === '/financeiro?alunoId=' + pupil).length, 1);
  assert.deepEqual((await api(finance, b)).data, []);
  assert.equal(count('private.smart_notification_jobs', "source_id='" + contract + "' and event_key like '%:5'"), 1);
  sql("update public.aluno_contratos set status='renovado' where id='" + contract + "'; select private.smart_contract_cycle(now()+interval '3 days',now()-interval '1 day',100);");
  assert.equal((await api(finance, a)).data.length, 1, 'renewed contract creates no additional reminders');

  const checkins = '/smart_checkin_schedules';
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', dateStyle: 'short' }).format(new Date());
  denied(await api(checkins, b, 'POST', { aluno_id: pupil, start_on: day, every_days: 7 }));
  assert.equal((await api(checkins, a, 'POST', { aluno_id: pupil, start_on: day, every_days: 7 })).status, 201);
  const [schedule] = (await api(checkins, a)).data;
  assert.deepEqual((await api(checkins, b)).data, []);
  sql("select private.smart_checkin_cycle(('" + day + " 08:59 America/Sao_Paulo')::timestamptz,100);");
  const checkinNotices = '/smart_notifications?event_type=eq.checkin_due';
  assert.deepEqual((await api(checkinNotices, a)).data, []);
  const later = "select private.smart_checkin_cycle(('" + day + " 09:00 America/Sao_Paulo')::timestamptz,100);";
  sql(later);
  sql(later);
  assert.equal((await api(checkinNotices, a)).data[0]?.target_path, '/alunos?alunoId=' + pupil);
  assert.equal((await api(checkins + '?id=eq.' + schedule.id, a, 'PATCH', { enabled: false })).status, 204);
  sql("select private.smart_checkin_cycle(('" + day + " 09:00 America/Sao_Paulo')::timestamptz+interval '7 days',100);");
  assert.equal((await api(checkinNotices, a)).data.length, 1);

  const monitoring = '/smart_monitoring_schedules';
  const monitorDevice = await rpc('smart_push_register', a, { ...device, p_endpoint: device.p_endpoint + '-monitoring' });
  assert.equal(monitorDevice.status, 200);
  const tomorrow = new Date(Date.parse(day + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
  const yesterday = new Date(Date.parse(day + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
  const workout = { aluno_id: pupil, kind: 'workout_review', scheduled_on: day };
  const assessment = { ...workout, kind: 'physical_assessment' };
  const pupilB = randomUUID();
  sql(`insert into public.alunos(id,user_id,nome,whatsapp,inicio,plano)
    values ('${pupilB}','${b.id}','Aluno B sintético','','2026-12-09','QA');`);
  denied(await api(monitoring, b, 'POST', workout));
  denied(await api(monitoring, student, 'POST', workout));
  denied(await request(rest, monitoring, localToken()));
  denied(await api(monitoring, a, 'POST', { ...workout, version: 42 }));
  assert.equal((await api(monitoring, a, 'POST', { ...workout, scheduled_on: yesterday })).status, 400);
  assert.equal((await api(monitoring, a, 'POST', { ...workout, scheduled_on: '2200-01-02' })).status, 400);
  const creates = await Promise.all([api(monitoring, a, 'POST', workout), api(monitoring, a, 'POST', workout)]);
  assert.deepEqual(creates.map(x => x.status).sort(), [201, 409]);
  assert.equal((await api(monitoring, a, 'POST', assessment)).status, 201);
  assert.deepEqual((await api(monitoring, b)).data, []);
  assert.equal((await api(monitoring, b, 'POST', { ...workout, aluno_id: pupilB, scheduled_on: tomorrow })).status, 201);
  assert.deepEqual((await api(monitoring + '?aluno_id=eq.' + pupilB, a)).data, []);
  assert.deepEqual((await api(monitoring, student)).data, []);
  const [reviewRow, assessmentRow] = (await api(monitoring + '?order=kind.desc', a)).data;
  assert.equal(reviewRow.kind, workout.kind);
  assert.equal(assessmentRow.kind, assessment.kind);
  assert.equal(reviewRow.version, 1);
  const reviewPath = monitoring + '?id=eq.' + reviewRow.id;
  const assessmentPath = monitoring + '?id=eq.' + assessmentRow.id;
  denied(await api(reviewPath, a, 'PATCH', { updated_at: '2020-01-01' }));
  denied(await api(reviewPath, a, 'DELETE'));
  assert.equal((await api(reviewPath, b, 'PATCH', { scheduled_on: null })).status, 204);
  assert.equal((await api(reviewPath, a)).data[0].scheduled_on, day);
  assert.equal((await api(preferenceRow, a, 'PATCH', { alunos_enabled: false })).status, 204);
  const monitoringClock = at => "('" + day + ' ' + at + " America/Sao_Paulo')::timestamptz";
  const monitoringCycle = at => 'select private.smart_monitoring_cycle(' + monitoringClock(at) + ',100);';
  const allMonitoring = '/smart_notifications?event_type=in.(workout_review,physical_assessment)';
  sql(monitoringCycle('09:00'));
  assert.deepEqual((await api(allMonitoring, a)).data, []);
  assert.equal((await api(preferenceRow, a, 'PATCH', { alunos_enabled: true, quiet_start: '00:00', quiet_end: '00:00' })).status, 204);
  sql(monitoringCycle('08:59'));
  assert.deepEqual((await api(allMonitoring, a)).data, []);
  await Promise.all([1, 2].map(() => new Promise((resolve, reject) => {
    const process = spawn('docker', args, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
    let errors = '';
    process.stderr.on('data', chunk => { errors += chunk; });
    process.once('error', reject);
    process.once('close', code => code === 0 ? resolve() : reject(new Error(errors || 'Monitoring worker failed')));
    process.stdin.end(monitoringCycle('09:00'));
  })));
  const notices = (await api(allMonitoring, a)).data;
  assert.equal(notices.length, 2);
  assert.ok(notices.every(item => item.resolved_at === null && item.target_path === '/alunos?alunoId=' + pupil));
  assert.deepEqual((await api(allMonitoring, b)).data, []);
  const pushFor = "d.professional_id='" + a.id + "' and n.event_type in ('workout_review','physical_assessment')";
  const readiness = "select count(*) from private.smart_notification_deliveries d join public.smart_notifications n on n.id=d.notification_id where " +
    pushFor + ' and private.smart_push_ready(d,' + monitoringClock('09:01') + ') is not null;';
  assert.equal(sql(readiness), '2');
  assert.equal((await api(reviewPath + '&version=eq.1', a, 'PATCH', { scheduled_on: tomorrow })).status, 204);
  assert.equal((await api(reviewPath + '&version=eq.1', a, 'PATCH', { scheduled_on: null })).status, 204);
  assert.equal((await api(reviewPath, a)).data[0].scheduled_on, tomorrow);
  assert.equal((await api(reviewPath, a)).data[0].version, 2);
  assert.equal((await api(assessmentPath, a)).data[0].scheduled_on, day);
  assert.equal(sql(readiness), '1');
  assert.equal((await api(assessmentPath, a, 'PATCH', { scheduled_on: null })).status, 204);
  assert.equal((await api(assessmentPath, a)).data[0].version, 2);
  assert.equal(sql(readiness), '0');
  const history = (await api(allMonitoring, a)).data;
  assert.deepEqual(history.map(item => item.id).sort(), notices.map(item => item.id).sort());
  assert.ok(history.every(item => item.resolved_at));
  assert.equal(sql("select count(*) from private.smart_notification_deliveries d join public.smart_notifications n on n.id=d.notification_id where " +
    pushFor + " and d.state='cancelled';"), '2');
  sql(monitoringCycle('23:59'));
  assert.equal((await api(allMonitoring, a)).data.length, 2);
  assert.equal((await api(preferenceRow, a, 'PATCH', { push_enabled: false })).status, 204);
  sql("select private.smart_monitoring_cycle(('" + tomorrow + " 09:00 America/Sao_Paulo')::timestamptz,100);");
  assert.equal((await api(allMonitoring, a)).data.length, 3);
  assert.equal((await api(allMonitoring, b)).data.length, 1);
  assert.equal(sql("select count(*) from private.smart_notification_deliveries d join public.smart_notifications n on n.id=d.notification_id where " +
    pushFor + ';'), '2', 'new notice was created with Web Push disabled');
  console.log('PASS: monitoring RLS, independent dates, Sao Paulo cutoff, concurrent idempotency, version conflict, stale delivery and history');

  const due = day.slice(0, 8) + '01';
  sql("update public.alunos set vencimento='" + due + "', acompanhamento_status='encerrado', acompanhamento_motivo='vencimento_sem_renovacao' where id='" + pupil + "';");
  const eventKey = 'encerramento_automatico:' + pupil + ':' + due;
  sql("insert into public.acompanhamento_eventos(user_id,aluno_id,tipo,motivo,vencimento_anterior,metadata,event_key) values ('" +
    a.id + "','" + pupil + "','acompanhamento_encerrado','vencimento_sem_renovacao','" + due +
    "','{\"origem\":\"automatico_90_dias\"}','" + eventKey + "');");
  sql("select private.smart_closure_cycle(now(),now()-interval '1 day',100);");
  sql("select private.smart_closure_cycle(now(),now()-interval '1 day',100);");
  const closure = '/smart_notifications?event_type=eq.automatic_closure';
  assert.equal((await api(closure, a)).data[0]?.target_path, '/financeiro?alunoId=' + pupil);
  assert.equal((await api(closure, a)).data.length, 1);
  assert.deepEqual((await api(closure, b)).data, []);
  assert.equal((await request('http://127.0.0.1:46425', '/admin/users/' + a.id, localToken('service_role'), 'DELETE')).status, 200);
  assert.equal(count('public.smart_notifications', "professional_id='" + a.id + "'"), 0);
  assert.equal(count('private.smart_push_subscriptions', "professional_id='" + a.id + "'"), 0);
  assert.equal(count('private.smart_notification_deliveries', "professional_id='" + a.id + "'"), 0);
  assert.equal(count('private.smart_notification_jobs', "professional_id='" + a.id + "'"), 0);
  assert.equal(count('public.smart_monitoring_schedules', "professional_id='" + a.id + "'"), 0);
  for (const actor of [b, student]) {
    assert.equal((await request('http://127.0.0.1:46425', '/admin/users/' + actor.id, localToken('service_role'), 'DELETE')).status, 200);
  }
  console.log('PASS: Agenda invalidation, expiry, concurrent workers, contracts, check-ins and account deletion');
} finally {
  for (const actor of actors) {
    const result = await request('http://127.0.0.1:46425', '/admin/users/' + actor.id, localToken('service_role'), 'DELETE');
    assert.ok([200, 404].includes(result.status), 'remove synthetic QA account');
  }
}
