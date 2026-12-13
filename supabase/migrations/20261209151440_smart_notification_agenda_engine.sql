begin;

alter table private.smart_notification_jobs
  add column next_attempt_at timestamptz not null default now();
create index smart_job_attempt_idx on private.smart_notification_jobs (next_attempt_at, id) where state = 'pending';
create index smart_agenda_start_idx on public.agenda_compromissos (inicio, id) where tipo = 'atendimento' and status in ('agendado', 'confirmado');
create index smart_agenda_end_idx on public.agenda_compromissos (fim, id) where tipo = 'atendimento' and status in ('agendado', 'confirmado');

-- Persist the activation boundary only when the first internal cycle is run.
create table private.smart_notification_runtime (
  singleton boolean primary key default true check (singleton),
  activated_at timestamptz not null
);
alter table private.smart_notification_runtime enable row level security;
revoke all on private.smart_notification_runtime from public, anon, authenticated, service_role;

create function private.smart_agenda_candidates(
  p_occurrence public.agenda_compromissos, p_now timestamptz, p_activated_at timestamptz
)
returns table (event_key text, event_type text, source_version text, due_at timestamptz, expires_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  with prefs as (
    select
      coalesce(p.agenda_enabled, true) as enabled,
      coalesce(p.confirmation_lead_minutes, 2880) as confirmation,
      coalesce(p.reinforcement_lead_minutes, 1440) as reinforcement,
      coalesce(p.upcoming_lead_minutes, 120) as upcoming,
      coalesce(p.classification_enabled, true) as classification,
      concat(extract(epoch from p_occurrence.inicio), '/', extract(epoch from p_occurrence.fim), '/',
        (select e.id from public.agenda_eventos e
         where e.profissional_id = p_occurrence.profissional_id and e.compromisso_id = p_occurrence.id
           and e.tipo = 'reagendamento'
         order by e.ocorrido_em desc, e.id desc limit 1)) as version
    from (values (1)) v(n)
    left join public.smart_notification_preferences p on p.professional_id = p_occurrence.profissional_id
  )
  select concat('agenda:', p_occurrence.id, ':', prefs.version, ':', rule.kind, ':', rule.stage),
    rule.kind, prefs.version, rule.due, rule.expires
  from prefs
  cross join lateral (
    select case selected.stage when 'reinforcement' then 'confirmation_reinforcement' else 'confirmation_pending' end,
      selected.stage, p_occurrence.inicio - make_interval(mins => selected.minutes), p_occurrence.inicio
    from (
      select v.stage, v.minutes
      from (values ('initial', prefs.confirmation), ('reinforcement', prefs.reinforcement)) v(stage, minutes)
      where v.minutes > 0 and p_now >= p_occurrence.inicio - make_interval(mins => v.minutes)
      order by v.minutes limit 1
    ) selected
    where p_occurrence.status = 'agendado'
    union all
    select 'upcoming', 'upcoming', p_occurrence.inicio - make_interval(mins => prefs.upcoming), p_occurrence.inicio
    where prefs.upcoming > 0
    union all
    select 'classification_pending', 'classification', p_occurrence.fim, p_occurrence.fim + interval '7 days'
    where prefs.classification and p_occurrence.fim >= p_activated_at
  ) rule(kind, stage, due, expires)
  where p_occurrence.tipo = 'atendimento' and p_occurrence.status in ('agendado', 'confirmado')
    and prefs.enabled and p_now >= p_activated_at and p_now >= rule.due and p_now < rule.expires
    and exists (
      select 1 from public.perfis p
      where p.user_id = p_occurrence.profissional_id and p.status = 'ativo'
        and (p.role = 'admin' or p.tipo_acesso = 'admin' or (p.role = 'user' and p.tipo_acesso in ('beta', 'assinante')))
    )
$$;

create function private.smart_enqueue_agenda(p_now timestamptz, p_activated_at timestamptz, p_limit integer default 100)
returns integer language plpgsql security invoker set search_path = '' as $$
declare inserted integer;
begin
  if p_limit is null or p_limit not between 1 and 500 then raise invalid_parameter_value; end if;
  with occurrences as (
    select a from public.agenda_compromissos a
    where a.tipo = 'atendimento' and a.status in ('agendado', 'confirmado')
      and a.inicio > p_now and a.inicio <= p_now + interval '7 days'
    union all
    select a from public.agenda_compromissos a
    where a.tipo = 'atendimento' and a.status in ('agendado', 'confirmado')
      and a.fim > p_now - interval '7 days' and a.fim between p_activated_at and p_now
  )
  insert into private.smart_notification_jobs
    (professional_id, event_key, event_type, source_id, source_version, due_at, expires_at, next_attempt_at)
  select (o.a).profissional_id, c.event_key, c.event_type, (o.a).id, c.source_version, c.due_at, c.expires_at, p_now
  from occurrences o cross join lateral private.smart_agenda_candidates(o.a, p_now, p_activated_at) c
  where not exists (select 1 from private.smart_notification_jobs j
    where j.professional_id = (o.a).profissional_id and j.event_key = c.event_key)
  order by c.due_at, (o.a).id, c.event_key limit p_limit
  on conflict (professional_id, event_key) do nothing;
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

create function private.smart_claim_agenda(p_now timestamptz, p_limit integer default 100)
returns table (id uuid, lease_token uuid) language plpgsql security invoker set search_path = '' as $$
begin
  if p_limit is null or p_limit not between 1 and 500 then raise invalid_parameter_value; end if;
  with expired as (
    select j.id from private.smart_notification_jobs j
    where j.event_key like 'agenda:%' and (
      (j.state = 'pending' and j.expires_at <= p_now)
      or (j.state = 'processing' and j.lease_until <= p_now and (j.attempts >= 5 or j.expires_at <= p_now))
    )
    order by j.expires_at, j.id limit p_limit for update skip locked
  )
  update private.smart_notification_jobs j set
    state = case when j.expires_at <= p_now then 'cancelled' else 'failed' end,
    lease_token = null, lease_until = null
  from expired e where j.id = e.id;

  return query
  with ready as (
    select j.id from private.smart_notification_jobs j
    where j.event_key like 'agenda:%' and j.expires_at > p_now and j.attempts < 5
      and ((j.state = 'pending' and j.next_attempt_at <= p_now)
        or (j.state = 'processing' and j.lease_until <= p_now))
    order by j.next_attempt_at, j.id limit p_limit for update skip locked
  )
  update private.smart_notification_jobs j set state = 'processing', attempts = j.attempts + 1,
    lease_token = gen_random_uuid(), lease_until = p_now + interval '2 minutes'
  from ready where j.id = ready.id returning j.id, j.lease_token;
end;
$$;

create function private.smart_complete_agenda(p_id uuid, p_token uuid, p_now timestamptz, p_activated_at timestamptz)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  job private.smart_notification_jobs%rowtype;
  occurrence public.agenda_compromissos%rowtype;
  notice_id uuid;
  outcome text;
begin
  select * into job from private.smart_notification_jobs j
    where j.id = p_id and j.state = 'processing' and j.lease_token = p_token and j.lease_until > p_now
    for update;
  if not found then return 'stale'; end if;

  select * into occurrence from public.agenda_compromissos a
    where a.id = job.source_id and a.profissional_id = job.professional_id for share;
  if job.expires_at <= p_now or not exists (
    select 1 from private.smart_agenda_candidates(occurrence, p_now, p_activated_at) c where c.event_key = job.event_key
  ) then
    outcome := 'cancelled';
  else
    insert into public.smart_notifications (professional_id, event_key, category, event_type, title, body, target_path)
    values (job.professional_id, job.event_key, 'agenda', job.event_type,
      case job.event_type
        when 'confirmation_pending' then 'Solicite a confirmação'
        when 'confirmation_reinforcement' then 'Confirmação pendente'
        when 'upcoming' then 'Próximo atendimento'
        when 'classification_pending' then 'Classificação pendente'
      end,
      case job.event_type
        when 'confirmation_pending' then 'Um atendimento agendado ainda precisa de confirmação.'
        when 'confirmation_reinforcement' then 'Confira a confirmação do atendimento na Agenda.'
        when 'upcoming' then 'O horário de um atendimento está próximo.'
        when 'classification_pending' then 'Confira o resultado de um atendimento encerrado.'
      end, '/agenda?compromisso=' || occurrence.id)
    on conflict (professional_id, event_key) do nothing returning id into notice_id;

    if notice_id is not null then
      insert into private.smart_notification_deliveries
        (professional_id, notification_id, subscription_id, channel, next_attempt_at, expires_at)
      select job.professional_id, notice_id, s.id, 'WEB_PUSH', p_now, job.expires_at
      from private.smart_push_subscriptions s
      join public.smart_notification_preferences p on p.professional_id = s.professional_id and p.push_enabled
      where s.professional_id = job.professional_id and s.revoked_at is null
      on conflict (notification_id, channel, subscription_id) do nothing;
    end if;
    outcome := 'completed';
  end if;

  update private.smart_notification_jobs set state = outcome, lease_token = null, lease_until = null where id = p_id;
  return outcome;
exception when lock_not_available or serialization_failure or deadlock_detected then
  update private.smart_notification_jobs j set
    state = case when j.attempts >= 5 then 'failed' else 'pending' end,
    next_attempt_at = p_now + make_interval(secs => (30 * power(2, j.attempts - 1))::integer),
    lease_token = null, lease_until = null
  where j.id = p_id and j.lease_token = p_token and j.lease_until > p_now;
  return 'retry';
end;
$$;

create function private.smart_agenda_cycle(p_limit integer default 100) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  cycle_at timestamptz := statement_timestamp();
  activated_at timestamptz;
  completed_count integer := 0;
  claim record;
begin
  if not pg_try_advisory_xact_lock(38192, 1) then return 0; end if;
  insert into private.smart_notification_runtime (activated_at) values (cycle_at) on conflict do nothing;
  select r.activated_at into activated_at from private.smart_notification_runtime r;
  perform private.smart_enqueue_agenda(cycle_at, activated_at, p_limit);
  for claim in select * from private.smart_claim_agenda(cycle_at, p_limit) loop
    if private.smart_complete_agenda(claim.id, claim.lease_token, cycle_at, activated_at) = 'completed' then
      completed_count := completed_count + 1;
    end if;
  end loop;
  return completed_count;
end;
$$;

revoke all on function private.smart_agenda_candidates(public.agenda_compromissos,timestamptz,timestamptz),
  private.smart_enqueue_agenda(timestamptz,timestamptz,integer), private.smart_claim_agenda(timestamptz,integer),
  private.smart_complete_agenda(uuid,uuid,timestamptz,timestamptz), private.smart_agenda_cycle(integer)
  from public, anon, authenticated, service_role;

commit;
