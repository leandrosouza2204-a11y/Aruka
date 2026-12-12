begin;

create table public.smart_monitoring_schedules (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  aluno_id uuid not null references public.alunos(id) on delete cascade,
  kind text not null check (kind in ('workout_review', 'physical_assessment')),
  scheduled_on date check (scheduled_on between date '2020-01-01' and date '2200-01-01'),
  version integer not null default 1,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  unique (aluno_id, kind)
);

alter table public.smart_monitoring_schedules enable row level security;
revoke all on public.smart_monitoring_schedules from public, anon, authenticated, service_role;
grant select on public.smart_monitoring_schedules to authenticated;
grant insert (aluno_id, kind, scheduled_on), update (scheduled_on)
  on public.smart_monitoring_schedules to authenticated;

create policy smart_monitoring_owner on public.smart_monitoring_schedules
  for all to authenticated
  using (
    professional_id = (select auth.uid())
    and exists (select 1 from public.alunos a
      where a.id = aluno_id and a.user_id = (select auth.uid()))
    and exists (select 1 from public.perfis p where p.user_id = (select auth.uid())
      and p.status = 'ativo'
      and (p.role = 'admin' or p.tipo_acesso = 'admin' or (p.role = 'user' and p.tipo_acesso in ('beta', 'assinante'))))
  )
  with check (
    professional_id = (select auth.uid())
    and exists (select 1 from public.alunos a
      where a.id = aluno_id and a.user_id = (select auth.uid()))
    and exists (select 1 from public.perfis p where p.user_id = (select auth.uid())
      and p.status = 'ativo'
      and (p.role = 'admin' or p.tipo_acesso = 'admin' or (p.role = 'user' and p.tipo_acesso in ('beta', 'assinante'))))
  );

create index smart_monitoring_owner_idx on public.smart_monitoring_schedules (professional_id, aluno_id);
create index smart_monitoring_date_idx on public.smart_monitoring_schedules (scheduled_on, id)
  where scheduled_on is not null;

create function private.smart_monitoring_prepare() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.scheduled_on is not distinct from old.scheduled_on then return new; end if;
    new.version := old.version + 1;
  end if;
  if new.scheduled_on < (statement_timestamp() at time zone 'America/Sao_Paulo')::date then
    raise check_violation using message = 'Schedule must be today or in the future';
  end if;
  new.updated_at := statement_timestamp();
  return new;
end;
$$;

create trigger smart_monitoring_prepare before insert or update of scheduled_on
  on public.smart_monitoring_schedules for each row execute function private.smart_monitoring_prepare();

-- Revoked from API roles. The row trigger can resolve only the exact old version.
create function private.smart_monitoring_invalidate() returns trigger
language plpgsql security definer set search_path = '' as $$
declare old_key text := concat('monitoring:', old.id, ':', old.version);
begin
  if old.scheduled_on is null then return null; end if;
  update private.smart_notification_jobs set state = 'cancelled', lease_token = null, lease_until = null
    where professional_id = old.professional_id and event_key = old_key
      and state in ('pending', 'processing');
  with resolved as (
    update public.smart_notifications set resolved_at = statement_timestamp()
      where professional_id = old.professional_id and event_key = old_key and resolved_at is null
      returning id
  )
  update private.smart_notification_deliveries d
    set state = 'cancelled', lease_token = null, lease_until = null, finished_at = statement_timestamp()
    from resolved r where d.notification_id = r.id and d.state in ('pending', 'processing');
  return null;
end;
$$;

create trigger smart_monitoring_rescheduled after update of scheduled_on on public.smart_monitoring_schedules
  for each row when (old.scheduled_on is distinct from new.scheduled_on)
  execute function private.smart_monitoring_invalidate();
create trigger smart_monitoring_removed after delete on public.smart_monitoring_schedules
  for each row execute function private.smart_monitoring_invalidate();

create function private.smart_monitoring_candidate(s public.smart_monitoring_schedules, p_now timestamptz)
returns table (event_key text, due_at timestamptz, expires_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select concat('monitoring:', s.id, ':', s.version),
    (s.scheduled_on + time '09:00') at time zone 'America/Sao_Paulo',
    (s.scheduled_on + 1)::timestamp at time zone 'America/Sao_Paulo'
  from public.alunos a
  join public.perfis actor on actor.user_id = a.user_id and actor.status = 'ativo'
    and (actor.role = 'admin' or actor.tipo_acesso = 'admin' or (actor.role = 'user' and actor.tipo_acesso in ('beta', 'assinante')))
  left join public.smart_notification_preferences p on p.professional_id = actor.user_id
  where a.id = s.aluno_id and a.user_id = s.professional_id
    and coalesce(a.acompanhamento_status, 'ativo') = 'ativo' and coalesce(p.alunos_enabled, true)
    and (p_now at time zone 'America/Sao_Paulo')::date = s.scheduled_on
    and (p_now at time zone 'America/Sao_Paulo')::time >= time '09:00'
$$;

create function private.smart_monitoring_cycle(p_now timestamptz, p_limit integer) returns integer
language plpgsql security invoker set search_path = '' as $$
declare inserted integer;
begin
  if p_limit is null or p_limit not between 1 and 500 then raise invalid_parameter_value; end if;
  with candidates as (
    select s.id,s.aluno_id,s.professional_id,s.kind,s.version,x.*
    from public.smart_monitoring_schedules s
    cross join lateral private.smart_monitoring_candidate(s,p_now) x
    where s.scheduled_on = (p_now at time zone 'America/Sao_Paulo')::date
      and not exists (select 1 from private.smart_notification_jobs j
        where j.professional_id = s.professional_id and j.event_key = x.event_key)
    order by s.id limit p_limit for share of s skip locked
  ), completed as (
    insert into private.smart_notification_jobs
      (professional_id,event_key,event_type,source_id,source_version,due_at,expires_at,state,attempts)
    select professional_id,event_key,kind,id,version::text,due_at,expires_at,'completed',1
    from candidates on conflict (professional_id,event_key) do nothing returning *
  ), notices as (
    insert into public.smart_notifications(professional_id,event_key,category,event_type,title,body,target_path)
    select j.professional_id,j.event_key,'alunos',j.event_type,
      case j.event_type when 'workout_review' then 'Revisão de treino programada' else 'Avaliação física programada' end,
      'Confira o acompanhamento programado nos detalhes do aluno.',
      '/alunos?alunoId=' || c.aluno_id
    from completed j join candidates c on c.professional_id=j.professional_id and c.event_key=j.event_key
    on conflict (professional_id,event_key) do nothing returning id,professional_id,event_key
  ), queued as (
    insert into private.smart_notification_deliveries
      (professional_id,notification_id,subscription_id,channel,next_attempt_at,expires_at)
    select n.professional_id,n.id,s.id,'WEB_PUSH',p_now,j.expires_at
    from notices n join completed j on j.professional_id=n.professional_id and j.event_key=n.event_key
    join public.smart_notification_preferences p on p.professional_id=n.professional_id and p.push_enabled
    join private.smart_push_subscriptions s on s.professional_id=n.professional_id and s.revoked_at is null
    on conflict (notification_id,channel,subscription_id) do nothing
  )
  select count(*) into inserted from notices;
  return inserted;
end;
$$;

revoke all on function private.smart_monitoring_prepare(), private.smart_monitoring_invalidate(),
  private.smart_monitoring_candidate(public.smart_monitoring_schedules,timestamptz),
  private.smart_monitoring_cycle(timestamptz,integer) from public, anon, authenticated, service_role;

create or replace function private.smart_notifications_cycle(p_limit integer default 100) returns integer
language plpgsql security invoker set search_path = '' as $$
declare activated timestamptz; inserted integer;
begin
  if not pg_try_advisory_xact_lock(38192, 1) then return 0; end if;
  inserted := private.smart_agenda_cycle(p_limit);
  select activated_at into activated from private.smart_notification_runtime;
  inserted := inserted + private.smart_contract_cycle(statement_timestamp(), activated, p_limit);

  inserted := inserted + private.smart_checkin_cycle(statement_timestamp(), p_limit);

  inserted := inserted + private.smart_closure_cycle(statement_timestamp(), activated, p_limit);

  inserted := inserted + private.smart_installment_cycle(statement_timestamp(), activated, p_limit);
  inserted := inserted + private.smart_monitoring_cycle(statement_timestamp(), p_limit);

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
    and n.dismissed_at is null and n.resolved_at is null and p_delivery.expires_at > p_now and j.expires_at > p_now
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
      union all
      select 1 from public.acompanhamento_eventos e
      where e.id = j.source_id and e.user_id = j.professional_id and j.event_key = concat('closure:',e.id)
        and private.smart_closure_candidate(e,p_now)
      union all
      select 1 from private.smart_installment_candidate(j.source_id,j.professional_id,p_now) candidate
      where j.event_type in ('installment_due','installment_overdue') and candidate.event_key=j.event_key
      union all
      select 1 from public.smart_monitoring_schedules m
      cross join lateral private.smart_monitoring_candidate(m,p_now) candidate
      where m.id = j.source_id and m.professional_id = j.professional_id
        and m.kind = j.event_type and candidate.event_key = j.event_key
    )
$$;

commit;
