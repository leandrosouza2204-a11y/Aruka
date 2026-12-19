import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const database = 'aruka-smart-notifications-qa-db';
const auth = 'http://127.0.0.1:46425';
const rest = 'http://127.0.0.1:46426';
const runId = randomUUID();
const actors = [];

function docker(args, input) {
  const result = spawnSync('docker', args, { input, encoding: 'utf8', timeout: 15000 });
  if (result.status !== 0) throw new Error('Isolated QA Docker operation failed');
  return result.stdout.trim();
}

const [dbInfo] = JSON.parse(docker(['inspect', database]));
assert.equal(dbInfo.Config.Labels['aruka.scope'], 'smart-notifications-qa');
assert.equal(dbInfo.HostConfig.NetworkMode, 'aruka-smart-notifications-qa-net');
assert.ok(dbInfo.Mounts.some(mount => mount.Name === 'aruka-smart-notifications-qa-data'));
for (const [name, port, variable] of [
  ['aruka-smart-notifications-qa-auth', '46425', 'GOTRUE_DB_DATABASE_URL'],
  ['aruka-smart-notifications-qa-rest', '46426', 'PGRST_DB_URI'],
]) {
  const [service] = JSON.parse(docker(['inspect', name]));
  assert.equal(service.Config.Labels['aruka.scope'], 'smart-notifications-qa');
  assert.equal(service.HostConfig.NetworkMode, 'aruka-smart-notifications-qa-net');
  assert.deepEqual(Object.values(service.HostConfig.PortBindings).flat(), [{ HostIp: '127.0.0.1', HostPort: port }]);
  const databaseUri = new URL(service.Config.Env.find(value => value.startsWith(variable + '=')).slice(variable.length + 1));
  assert.equal(databaseUri.hostname, database);
  assert.equal(databaseUri.pathname, '/postgres');
}

function sql(text) {
  return docker(['exec', '-i', database, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At'], text);
}

async function authRequest(path, token, body) {
  const response = await fetch(auth + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000), redirect: 'error',
  });
  const raw = await response.text();
  return { status: response.status, data: raw ? JSON.parse(raw) : null };
}

async function provision(name) {
  const email = `qa-push-switch-${runId}-${name}@example.invalid`;
  const password = `${randomUUID()}Aa9!`;
  const result = await authRequest('/signup', null, { email, password });
  assert.equal(result.status, 200);
  const actor = { id: result.data.user.id, token: result.data.access_token, email, password };
  assert.match(actor.id, /^[0-9a-f-]{36}$/);
  actors.push(actor);
  sql(`insert into public.perfis(user_id,nome,role,tipo_acesso,status) values ('${actor.id}','QA Push Switch','user','beta','ativo') on conflict (user_id) do update set role=excluded.role,tipo_acesso=excluded.tipo_acesso,status=excluded.status;`);
  return actor;
}

function device(label) {
  return { p_endpoint: `https://fcm.googleapis.com/wp/qa-${runId}-${label}`, p_p256dh: 'B' + 'A'.repeat(86), p_auth: 'A'.repeat(22) };
}

try {
  const a = await provision('a');
  const b = await provision('b');
  let expectedToken = b.token;
  const client = createClient(rest, 'qa-public-placeholder', {
    accessToken: async () => b.token,
    global: { fetch: async (input, init) => {
      const url = new URL(String(input));
      assert.equal(url.origin, rest);
      assert.ok(url.pathname.startsWith('/rest/v1/rpc/smart_push_'));
      assert.ok(new Headers(init.headers).get('Authorization') === `Bearer ${expectedToken}`, 'RPC must carry the expected QA session');
      url.pathname = url.pathname.replace('/rest/v1/', '/');
      return fetch(url, { ...init, signal: AbortSignal.timeout(10000), redirect: 'error' });
    } },
  });
  const original = device('existing');
  expectedToken = a.token;
  const enrolled = await client.rpc('smart_push_register', original).setHeader('Authorization', `Bearer ${a.token}`);
  assert.equal(enrolled.error, null);
  assert.equal(sql(`select count(*) from private.smart_push_subscriptions where professional_id='${a.id}' and endpoint='${original.p_endpoint}'`), '1');

  expectedToken = b.token;
  const refused = await client.rpc('smart_push_register', original);
  assert.ok(refused.error);
  assert.equal(sql(`select count(*) from private.smart_push_subscriptions where professional_id='${b.id}' and endpoint='${original.p_endpoint}'`), '0');

  const logout = await authRequest('/logout?scope=global', a.token);
  assert.equal(logout.status, 204);
  assert.equal(sql(`select count(*) from auth.sessions where user_id='${a.id}'`), '0');
  assert.equal(sql(`select count(*) from private.smart_push_subscriptions where professional_id='${a.id}'`), '0');

  // Reproduce why dispatching under the latest session is insufficient after
  // the original session has ended and its row was removed by cascade.
  const baseline = await client.rpc('smart_push_register', original);
  assert.equal(baseline.error, null);
  assert.equal(sql(`select count(*) from private.smart_push_subscriptions where professional_id='${b.id}' and endpoint='${original.p_endpoint}'`), '1');
  const pinned = device('revoked-session');
  expectedToken = a.token;
  const rejected = await client.rpc('smart_push_register', pinned).setHeader('Authorization', `Bearer ${a.token}`);
  assert.ok(rejected.error);
  assert.ok([401, 403].includes(rejected.status));
  assert.equal(sql(`select count(*) from private.smart_push_subscriptions where endpoint='${pinned.p_endpoint}'`), '0');

  const signedIn = await authRequest('/token?grant_type=password', null, { email: a.email, password: a.password });
  assert.equal(signedIn.status, 200);
  const current = signedIn.data.access_token;
  expectedToken = current;
  const fresh = device('fresh-session');
  const recovered = await client.rpc('smart_push_register', fresh).setHeader('Authorization', `Bearer ${current}`);
  assert.equal(recovered.error, null);
  assert.equal(sql(`select count(*) from private.smart_push_subscriptions s join auth.sessions a on a.id=s.session_id where s.professional_id='${a.id}' and a.user_id=s.professional_id and s.endpoint='${fresh.p_endpoint}'`), '1');
  const repeat = await client.rpc('smart_push_register', fresh).setHeader('Authorization', `Bearer ${current}`);
  assert.equal(repeat.data, recovered.data);
  const aList = await client.rpc('smart_push_devices').setHeader('Authorization', `Bearer ${current}`);
  expectedToken = b.token;
  const bList = await client.rpc('smart_push_devices');
  assert.deepEqual(aList.data.map(row => row.id), [recovered.data]);
  assert.deepEqual(bList.data.map(row => row.id), [baseline.data]);
  assert.equal(sql(`select count(*) from private.smart_notification_deliveries where professional_id in ('${a.id}','${b.id}')`), '0');
  console.log(JSON.stringify({ localAuthPostgrest: true, initialEndpointOwnershipProtected: true, logoutCascade: true,
    defaultSessionWouldRegisterResidualEndpoint: true, revokedPinnedSessionRejected: true,
    freshPinnedSessionRegisteredCorrectOwner: true, repeatedRegistrationSameId: true, isolatedDeviceLists: true, deliveries: 0 }));
} finally {
  for (const actor of actors) {
    assert.ok(actor.email.startsWith(`qa-push-switch-${runId}-`));
    sql(`delete from auth.users where id='${actor.id}' and email='${actor.email}';`);
    assert.equal(sql(`select count(*) from auth.users where id='${actor.id}'`), '0');
    assert.equal(sql(`select count(*) from private.smart_push_subscriptions where professional_id='${actor.id}'`), '0');
  }
  console.log(JSON.stringify({ localQaAccountsRemoved: actors.length }));
}
