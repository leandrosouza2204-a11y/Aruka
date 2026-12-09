begin;

alter table public.smart_notifications
  add constraint smart_notification_owner_id unique (professional_id, id),
  add column snoozed_until timestamptz;
grant update (snoozed_until) on public.smart_notifications to authenticated;

create or replace function private.smart_notification_state_timestamps() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.read_at := coalesce(old.read_at, case when new.read_at is not null then statement_timestamp() end);
  new.dismissed_at := coalesce(old.dismissed_at, case when new.dismissed_at is not null then statement_timestamp() end);
  if new.snoozed_until is distinct from old.snoozed_until and new.snoozed_until is not null
     and (new.snoozed_until <= statement_timestamp() or new.snoozed_until > statement_timestamp() + interval '7 days') then
    raise exception using errcode = '22023', message = 'INVALID_NOTIFICATION_SNOOZE';
  end if;
  return new;
end;
$$;

alter table public.smart_notification_preferences
  add column confirmation_lead_minutes integer not null default 2880 check (confirmation_lead_minutes between 0 and 10080),
  add column reinforcement_lead_minutes integer not null default 1440 check (reinforcement_lead_minutes between 0 and 10080),
  add column upcoming_lead_minutes integer not null default 120 check (upcoming_lead_minutes between 0 and 1440),
  add column classification_enabled boolean not null default true,
  add constraint smart_confirmation_lead_order check (
    confirmation_lead_minutes = 0 or reinforcement_lead_minutes = 0
    or reinforcement_lead_minutes < confirmation_lead_minutes
  );
grant insert (confirmation_lead_minutes, reinforcement_lead_minutes, upcoming_lead_minutes, classification_enabled),
  update (confirmation_lead_minutes, reinforcement_lead_minutes, upcoming_lead_minutes, classification_enabled)
  on public.smart_notification_preferences to authenticated;

alter table private.smart_notification_jobs add column lease_token uuid;
alter table private.smart_notification_jobs enable row level security;

create table private.smart_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (
    endpoint collate "C" ~ '^https://(fcm[.]googleapis[.]com/(fcm/send|wp)/|updates[.]push[.]services[.]mozilla[.]com/wpush/v2/|web[.]push[.]apple[.]com/)[A-Za-z0-9_:/=+-]+$'
    and char_length(endpoint) <= 1700
    and position('//' in substring(endpoint from 9)) = 0
  ),
  p256dh text not null check (p256dh collate "C" ~ '^B[A-Za-z0-9_-]{86}$'),
  auth_secret text not null check (auth_secret collate "C" ~ '^[A-Za-z0-9_-]{22}$'),
  session_id uuid not null references auth.sessions(id) on delete cascade,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (professional_id, id)
);
create index smart_push_owner_active_idx on private.smart_push_subscriptions (professional_id, id) where revoked_at is null;
create index smart_push_session_idx on private.smart_push_subscriptions (session_id);
alter table private.smart_push_subscriptions enable row level security;

create table private.smart_notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null,
  notification_id uuid not null,
  subscription_id uuid not null,
  channel text not null check (channel = 'WEB_PUSH'),
  state text not null default 'pending' check (state in ('pending', 'processing', 'accepted', 'failed', 'cancelled')),
  attempts integer not null default 0 check (attempts between 0 and 5),
  next_attempt_at timestamptz not null default now(),
  expires_at timestamptz not null,
  lease_token uuid,
  lease_until timestamptz,
  provider_status integer check (provider_status between 100 and 599),
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (professional_id, notification_id) references public.smart_notifications (professional_id, id) on delete cascade,
  foreign key (professional_id, subscription_id) references private.smart_push_subscriptions (professional_id, id) on delete cascade,
  unique (notification_id, channel, subscription_id),
  check ((state = 'processing') = (lease_token is not null and lease_until is not null))
);
create index smart_delivery_due_idx on private.smart_notification_deliveries (next_attempt_at, id) where state = 'pending';
create index smart_delivery_lease_idx on private.smart_notification_deliveries (lease_until) where state = 'processing';
create index smart_delivery_subscription_idx on private.smart_notification_deliveries (professional_id, subscription_id);
alter table private.smart_notification_deliveries enable row level security;
revoke all on private.smart_push_subscriptions, private.smart_notification_deliveries from public, anon, authenticated, service_role;

-- Only these RPCs can expose or change device state. Endpoint and encryption keys stay private.
create function private.smart_push_actor() returns uuid
language sql stable security invoker set search_path = '' as $$
  select p.user_id from public.perfis p
  where p.user_id = auth.uid() and p.status = 'ativo'
    and (p.role = 'admin' or p.tipo_acesso = 'admin' or (p.role = 'user' and p.tipo_acesso in ('beta', 'assinante')))
    and exists (
      select 1 from auth.sessions s where s.user_id = p.user_id
        and s.id::text = auth.jwt()->>'session_id'
        and (s.not_after is null or s.not_after > statement_timestamp())
    )
$$;
revoke all on function private.smart_push_actor() from public, anon, authenticated, service_role;

create function public.smart_push_register(p_endpoint text, p_p256dh text, p_auth text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.smart_push_actor();
  session_key uuid := (auth.jwt()->>'session_id')::uuid;
  result_id uuid;
begin
  if actor is null then raise insufficient_privilege; end if;
  insert into private.smart_push_subscriptions as existing (professional_id, session_id, endpoint, p256dh, auth_secret)
    values (actor, session_key, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set revoked_at = null, session_id = excluded.session_id
    where existing.professional_id = actor
      and existing.p256dh = excluded.p256dh and existing.auth_secret = excluded.auth_secret
  returning id into result_id;
  if result_id is null then
    raise exception using errcode = '42501', message = 'PUSH_SUBSCRIPTION_UNAVAILABLE';
  end if;
  return result_id;
end;
$$;

create function public.smart_push_devices()
returns table (id uuid, created_at timestamptz, current_session boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.created_at, s.session_id::text = auth.jwt()->>'session_id'
  from private.smart_push_subscriptions s
  where s.professional_id = private.smart_push_actor() and s.revoked_at is null
  order by s.created_at desc
$$;

create function public.smart_push_revoke(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid := private.smart_push_actor();
begin
  if actor is null then raise insufficient_privilege; end if;
  update private.smart_push_subscriptions set revoked_at = statement_timestamp()
    where id = p_id and professional_id = actor and revoked_at is null;
  if not found then return false; end if;
  update private.smart_notification_deliveries
    set state = 'cancelled', lease_token = null, lease_until = null, finished_at = statement_timestamp()
    where subscription_id = p_id and professional_id = actor and state in ('pending', 'processing');
  return true;
end;
$$;

revoke all on function public.smart_push_register(text,text,text), public.smart_push_devices(), public.smart_push_revoke(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.smart_push_register(text,text,text), public.smart_push_devices(), public.smart_push_revoke(uuid) to authenticated;

commit;
