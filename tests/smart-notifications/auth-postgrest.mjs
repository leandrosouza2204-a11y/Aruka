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
  const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000) });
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
function anonToken() {
  const secret = docker(['exec', container, 'printenv', 'JWT_SECRET']);
  const enc = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const payload = `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ role: 'anon', exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  return `${payload}.${createHmac('sha256', secret).update(payload).digest('base64url')}`;
}
const a = await user(true), b = await user(true), student = await user(false);
sql(`insert into public.smart_notifications(professional_id,event_key,category,event_type,title,body) values ('${a.id}','qa-a','agenda','qa','QA',''),('${b.id}','qa-b','agenda','qa','QA','');`);
const path = '/smart_notifications?select=event_key';
const ra = await request('http://127.0.0.1:46426', path, a.token);
assert.equal(ra.status, 200); assert.deepEqual(ra.data.map(x => x.event_key), ['qa-a']);
const rb = await request('http://127.0.0.1:46426', path, b.token);
assert.equal(rb.status, 200); assert.deepEqual(rb.data.map(x => x.event_key), ['qa-b']);
const studentPrefs = await request('http://127.0.0.1:46426', '/smart_notification_preferences', student.token, 'POST', {});
assert.equal(studentPrefs.status, 403);
const anonymous = await request('http://127.0.0.1:46426', path, anonToken());
assert.ok([401, 403].includes(anonymous.status));
const forged = await request('http://127.0.0.1:46426', '/smart_notifications', a.token, 'POST', { professional_id: a.id, event_key: 'forged', category: 'agenda', event_type: 'qa', title: 'QA', body: '' });
assert.ok([401, 403].includes(forged.status));
console.log('PASS: Auth signup, PostgREST ownership, student, anonymous and forged insertion');
