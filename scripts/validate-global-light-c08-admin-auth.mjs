import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

if (process.env.VITE_SUPABASE_URL !== 'http://127.0.0.1:54321' || !process.env.QA_USER_PASSWORD) throw Error('LOCAL_SYNTHETIC_QA_REQUIRED');
const source = readFileSync('scripts/lib/local-supabase-runtime.mjs', 'utf8');
const key = source.match(/DEFAULT_LOCAL_ANON_KEY\s*=\s*"([^"]+)/)[1];
const client = createClient(process.env.VITE_SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
for (const [label, email] of [['LOCAL_ADMIN_A', 'admin.qa.local@aruka.test'], ['LOCAL_ADMIN_B', 'admin.cycle8@example.invalid']]) {
  const { data, error } = await client.auth.signInWithPassword({ email, password: process.env.QA_USER_PASSWORD });
  console.log(label, error ? 'UNAVAILABLE' : 'AUTHENTICATED');
  if (data?.session) await client.auth.signOut();
}
const serviceKey = source.match(/DEFAULT_LOCAL_SERVICE_ROLE_KEY\s*=\s*"([^"]+)/)[1];
const localAdmin = createClient(process.env.VITE_SUPABASE_URL, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: users, error: listError } = await localAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
if (listError) throw Error('LOCAL_USER_INVENTORY_UNAVAILABLE');
for (const candidate of users.users.filter(user => /(?:qa|cycle8).*(@aruka\.test|@example\.invalid)$/i.test(user.email || ''))) {
  const { data } = await localAdmin.from('perfis').select('role,tipo_acesso').eq('user_id', candidate.id).maybeSingle();
  if (data?.role !== 'admin' && data?.tipo_acesso !== 'admin') continue;
  const { data: session, error } = await client.auth.signInWithPassword({ email: candidate.email, password: process.env.QA_USER_PASSWORD });
  console.log('OTHER_SYNTHETIC_ADMIN', error ? 'PASSWORD_UNAVAILABLE' : 'AUTHENTICATED');
  if (session?.session) await client.auth.signOut();
}
