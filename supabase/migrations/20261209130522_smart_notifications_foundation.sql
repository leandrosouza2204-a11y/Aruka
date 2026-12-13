begin;

-- The application may read and mark its own notifications, but may not forge them.
create table public.smart_notifications (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references auth.users(id) on delete cascade,
  event_key text not null,
  category text not null check (category in ('agenda', 'financeiro', 'alunos')),
  event_type text not null,
  title text not null check (char_length(title) between 1 and 160),
  body text not null check (char_length(body) <= 500),
  target_path text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  dismissed_at timestamptz,
  unique (professional_id, event_key),
  check (target_path is null or target_path ~ '^/agenda[?]compromisso=[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$')
);
create index smart_notifications_owner_created_idx on public.smart_notifications (professional_id, created_at desc, id desc);
create index smart_notifications_unread_idx on public.smart_notifications (professional_id, created_at desc, id desc) where read_at is null and dismissed_at is null;
alter table public.smart_notifications enable row level security;
revoke all on public.smart_notifications from public, anon, authenticated;
grant select on public.smart_notifications to authenticated;
grant update (read_at, dismissed_at) on public.smart_notifications to authenticated;
create policy smart_notifications_read_own on public.smart_notifications for select to authenticated using (professional_id = (select auth.uid()) and exists (select 1 from public.perfis p where p.user_id = (select auth.uid()) and p.status = 'ativo' and (p.role = 'admin' or p.tipo_acesso = 'admin' or (p.role = 'user' and p.tipo_acesso in ('beta', 'assinante')))));
create policy smart_notifications_update_own on public.smart_notifications for update to authenticated using (professional_id = (select auth.uid()) and exists (select 1 from public.perfis p where p.user_id = (select auth.uid()) and p.status = 'ativo' and (p.role = 'admin' or p.tipo_acesso = 'admin' or (p.role = 'user' and p.tipo_acesso in ('beta', 'assinante'))))) with check (professional_id = (select auth.uid()) and exists (select 1 from public.perfis p where p.user_id = (select auth.uid()) and p.status = 'ativo' and (p.role = 'admin' or p.tipo_acesso = 'admin' or (p.role = 'user' and p.tipo_acesso in ('beta', 'assinante')))));

create table public.smart_notification_preferences (
  professional_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  agenda_enabled boolean not null default true,
  financeiro_enabled boolean not null default true,
  alunos_enabled boolean not null default true,
  push_enabled boolean not null default false,
  quiet_start time not null default '22:00',
  quiet_end time not null default '07:00',
  rules jsonb not null default '{}'::jsonb check (rules = '{}'::jsonb),
  updated_at timestamptz not null default now()
);
alter table public.smart_notification_preferences enable row level security;
revoke all on public.smart_notification_preferences from public, anon, authenticated;
grant select on public.smart_notification_preferences to authenticated;
grant insert (professional_id, agenda_enabled, financeiro_enabled, alunos_enabled, push_enabled, quiet_start, quiet_end, rules) on public.smart_notification_preferences to authenticated;
grant update (agenda_enabled, financeiro_enabled, alunos_enabled, push_enabled, quiet_start, quiet_end, rules) on public.smart_notification_preferences to authenticated;
create policy smart_preferences_read_own on public.smart_notification_preferences for select to authenticated using (professional_id = (select auth.uid()) and exists (select 1 from public.perfis p where p.user_id = (select auth.uid()) and p.status = 'ativo' and (p.role = 'admin' or p.tipo_acesso = 'admin' or (p.role = 'user' and p.tipo_acesso in ('beta', 'assinante')))));
create policy smart_preferences_insert_own on public.smart_notification_preferences for insert to authenticated with check (professional_id = (select auth.uid()) and exists (select 1 from public.perfis p where p.user_id = (select auth.uid()) and p.status = 'ativo' and (p.role = 'admin' or p.tipo_acesso = 'admin' or (p.role = 'user' and p.tipo_acesso in ('beta', 'assinante')))));
create policy smart_preferences_update_own on public.smart_notification_preferences for update to authenticated using (professional_id = (select auth.uid()) and exists (select 1 from public.perfis p where p.user_id = (select auth.uid()) and p.status = 'ativo' and (p.role = 'admin' or p.tipo_acesso = 'admin' or (p.role = 'user' and p.tipo_acesso in ('beta', 'assinante'))))) with check (professional_id = (select auth.uid()) and exists (select 1 from public.perfis p where p.user_id = (select auth.uid()) and p.status = 'ativo' and (p.role = 'admin' or p.tipo_acesso = 'admin' or (p.role = 'user' and p.tipo_acesso in ('beta', 'assinante')))));

create schema if not exists private;
create function private.smart_preferences_touch_updated_at() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin new.updated_at := statement_timestamp(); return new; end;
$$;
revoke all on function private.smart_preferences_touch_updated_at() from public, anon, authenticated;
create trigger smart_preferences_touch before update on public.smart_notification_preferences
for each row execute function private.smart_preferences_touch_updated_at();

create function private.smart_notification_state_timestamps() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.read_at is not null then new.read_at := coalesce(old.read_at, statement_timestamp()); end if;
  if new.dismissed_at is not null then new.dismissed_at := coalesce(old.dismissed_at, statement_timestamp()); end if;
  return new;
end;
$$;
revoke all on function private.smart_notification_state_timestamps() from public, anon, authenticated;
create trigger smart_notification_state before update on public.smart_notifications
for each row execute function private.smart_notification_state_timestamps();

-- Queue is intentionally private; worker and scheduling are separate future changes.
create schema if not exists private;
create table private.smart_notification_jobs (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references auth.users(id) on delete cascade,
  event_key text not null,
  event_type text not null,
  source_id uuid not null,
  source_version text not null,
  due_at timestamptz not null,
  expires_at timestamptz not null,
  state text not null default 'pending' check (state in ('pending', 'processing', 'completed', 'cancelled', 'failed')),
  attempts integer not null default 0 check (attempts between 0 and 5),
  lease_until timestamptz,
  created_at timestamptz not null default now(),
  unique (professional_id, event_key),
  check (expires_at > due_at)
);
create index smart_jobs_due_idx on private.smart_notification_jobs (due_at, id) where state = 'pending';
create index smart_jobs_lease_idx on private.smart_notification_jobs (lease_until) where state = 'processing';
revoke all on private.smart_notification_jobs from public, anon, authenticated;

commit;
