begin;

alter table public.smart_notifications drop constraint smart_notifications_target_path_check,
  add constraint smart_notifications_target_path_check check (
    target_path is null or target_path in ('/financeiro', '/alunos')
    or target_path ~ '^/agenda[?]compromisso=[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  );

create table public.smart_checkin_schedules (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  aluno_id uuid not null references public.alunos(id) on delete cascade,
  start_on date not null check (start_on between date '2020-01-01' and date '2200-01-01'),
  every_days integer not null check (every_days between 1 and 90),
  enabled boolean not null default true,
  unique (professional_id, aluno_id)
);
alter table public.smart_checkin_schedules enable row level security;
revoke all on public.smart_checkin_schedules from public, anon, authenticated;
grant select on public.smart_checkin_schedules to authenticated;
grant insert (aluno_id, start_on, every_days, enabled), update (start_on, every_days, enabled)
  on public.smart_checkin_schedules to authenticated;
create policy smart_checkin_owner on public.smart_checkin_schedules for all to authenticated
  using (
    professional_id = (select auth.uid())
    and exists (select 1 from public.perfis p where p.user_id = (select auth.uid()) and p.status = 'ativo'
      and (p.role = 'admin' or p.tipo_acesso = 'admin' or (p.role = 'user' and p.tipo_acesso in ('beta', 'assinante'))))
    and exists (select 1 from public.alunos a where a.id = aluno_id and a.user_id = (select auth.uid()))
  )
  with check (
    professional_id = (select auth.uid())
    and exists (select 1 from public.perfis p where p.user_id = (select auth.uid()) and p.status = 'ativo'
      and (p.role = 'admin' or p.tipo_acesso = 'admin' or (p.role = 'user' and p.tipo_acesso in ('beta', 'assinante'))))
    and exists (select 1 from public.alunos a where a.id = aluno_id and a.user_id = (select auth.uid()))
  );
create index smart_checkin_enabled_idx on public.smart_checkin_schedules (start_on, id) where enabled;
create index smart_checkin_aluno_idx on public.smart_checkin_schedules (aluno_id);

create function private.smart_checkin_candidate(s public.smart_checkin_schedules, p_now timestamptz)
returns table (event_key text, due_at timestamptz, expires_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select concat('checkin:', s.id, ':', to_char(clock.day, 'YYYYMMDD')),
    (clock.day + time '09:00') at time zone 'America/Sao_Paulo',
    ((clock.day + 1) + time '00:00') at time zone 'America/Sao_Paulo'
  from (select (p_now at time zone 'America/Sao_Paulo')::date as day) clock
  where s.enabled and clock.day >= s.start_on and (clock.day - s.start_on) % s.every_days = 0
    and (p_now at time zone 'America/Sao_Paulo')::time >= time '09:00'
    and exists (
      select 1 from public.alunos a
      join public.perfis o on o.user_id = a.user_id
      left join public.smart_notification_preferences p on p.professional_id = o.user_id
      where a.id = s.aluno_id and a.user_id = s.professional_id
        and coalesce(a.acompanhamento_status, 'ativo') = 'ativo' and coalesce(p.alunos_enabled, true)
        and o.status = 'ativo'
        and (o.role = 'admin' or o.tipo_acesso = 'admin' or (o.role = 'user' and o.tipo_acesso in ('beta', 'assinante')))
    )
$$;

create function private.smart_checkin_cycle(p_now timestamptz, p_limit integer)
returns integer language plpgsql security invoker set search_path = '' as $$
declare inserted integer;
begin
  if p_limit is null or p_limit not between 1 and 500 then raise invalid_parameter_value; end if;
  with candidates as (
    select s.professional_id, s.id, due.*
    from public.smart_checkin_schedules s
    cross join lateral private.smart_checkin_candidate(s, p_now) due
    where s.enabled and s.start_on <= (p_now at time zone 'America/Sao_Paulo')::date
      and not exists (select 1 from private.smart_notification_jobs j
        where j.professional_id = s.professional_id and j.event_key = due.event_key)
    order by s.id limit p_limit for share of s skip locked
  ), completed as (
    insert into private.smart_notification_jobs
      (professional_id,event_key,event_type,source_id,source_version,due_at,expires_at,state,attempts)
    select c.professional_id,c.event_key,'checkin_due',c.id,c.event_key,c.due_at,c.expires_at,'completed',1
    from candidates c on conflict (professional_id,event_key) do nothing returning *
  ), notices as (
    insert into public.smart_notifications(professional_id,event_key,category,event_type,title,body,target_path)
    select j.professional_id,j.event_key,'alunos','checkin_due','Check-in programado',
      'Confira o acompanhamento que você programou em Alunos.','/alunos'
    from completed j on conflict (professional_id,event_key) do nothing returning id,professional_id,event_key
  ), queued as (
    insert into private.smart_notification_deliveries
      (professional_id,notification_id,subscription_id,channel,next_attempt_at,expires_at)
    select n.professional_id,n.id,s.id,'WEB_PUSH',p_now,j.expires_at
    from notices n
    join completed j on j.professional_id = n.professional_id and j.event_key = n.event_key
    join public.smart_notification_preferences p on p.professional_id = n.professional_id and p.push_enabled
    join private.smart_push_subscriptions s on s.professional_id = n.professional_id and s.revoked_at is null
    on conflict (notification_id,channel,subscription_id) do nothing
  )
  select count(*) into inserted from notices;
  return inserted;
end;
$$;

revoke all on function private.smart_checkin_candidate(public.smart_checkin_schedules,timestamptz),
  private.smart_checkin_cycle(timestamptz,integer)
  from public, anon, authenticated, service_role;

create or replace function private.smart_notifications_cycle(p_limit integer default 100) returns integer
language plpgsql security invoker set search_path = '' as $$
declare activated timestamptz; inserted integer;
begin
  if not pg_try_advisory_xact_lock(38192, 1) then return 0; end if;
  inserted := private.smart_agenda_cycle(p_limit);
  select activated_at into activated from private.smart_notification_runtime;
  inserted := inserted + private.smart_contract_cycle(statement_timestamp(), activated, p_limit);

  inserted := inserted + private.smart_checkin_cycle(statement_timestamp(), p_limit);

  delete from public.smart_notifications n where n.id in (
    select old.id from public.smart_notifications old where old.created_at < now() - interval '90 days'
    order by old.created_at limit p_limit
  );
  delete from private.smart_notification_jobs j where j.id in (
    select old.id from private.smart_notification_jobs old
    where old.created_at < now() - interval '90 days' and old.expires_at < now()
    order by old.created_at limit p_limit
  );
  return inserted;
end;
$$;

create or replace function private.smart_push_ready(p_delivery private.smart_notification_deliveries, p_now timestamptz)
returns timestamptz language sql stable security invoker set search_path = '' as $$
  select case
    when p.quiet_start = p.quiet_end then p_now
    when p.quiet_start < p.quiet_end and local_clock::time >= p.quiet_start and local_clock::time < p.quiet_end
      then (local_clock::date + p.quiet_end) at time zone 'America/Sao_Paulo'
    when p.quiet_start > p.quiet_end and local_clock::time >= p.quiet_start
      then (local_clock::date + 1 + p.quiet_end) at time zone 'America/Sao_Paulo'
    when p.quiet_start > p.quiet_end and local_clock::time < p.quiet_end
      then (local_clock::date + p.quiet_end) at time zone 'America/Sao_Paulo'
    else p_now
  end
  from private.smart_push_subscriptions s
  join auth.sessions session on session.id = s.session_id and session.user_id = s.professional_id
  join public.smart_notification_preferences p on p.professional_id = s.professional_id and p.push_enabled
  join public.smart_notifications n on n.id = p_delivery.notification_id and n.professional_id = s.professional_id
  join private.smart_notification_jobs j on j.professional_id = n.professional_id and j.event_key = n.event_key
  cross join lateral (select p_now at time zone 'America/Sao_Paulo' as local_clock) clock
  where s.id = p_delivery.subscription_id and s.professional_id = p_delivery.professional_id
    and s.revoked_at is null and (session.not_after is null or session.not_after > p_now)
    and n.dismissed_at is null and p_delivery.expires_at > p_now and j.expires_at > p_now
    and exists (
      select 1 from public.agenda_compromissos a
      cross join lateral private.smart_agenda_candidates(a, p_now, j.created_at - interval '7 days') candidate
      where a.id = j.source_id and a.profissional_id = j.professional_id and candidate.event_key = j.event_key
      union all
      select 1 from public.aluno_contratos c
      cross join lateral private.smart_contract_candidate(c, p_now) candidate
      where c.id = j.source_id and c.user_id = j.professional_id and candidate.event_key = j.event_key
      union all
      select 1 from public.smart_checkin_schedules c
      cross join lateral private.smart_checkin_candidate(c, p_now) candidate
      where c.id = j.source_id and c.professional_id = j.professional_id and candidate.event_key = j.event_key
    )
$$;

commit;
