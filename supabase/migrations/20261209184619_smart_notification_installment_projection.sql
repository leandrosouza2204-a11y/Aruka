begin;

alter table public.smart_notifications add column resolved_at timestamptz;
alter table public.smart_notification_preferences add column installment_overdue_enabled boolean not null default true;
grant insert (installment_overdue_enabled), update (installment_overdue_enabled)
  on public.smart_notification_preferences to authenticated;

-- Server equivalent of filtrarPagamentosContratoAtual and calcularSituacaoParcelamento.
-- Require a current contract and an unambiguous link to the active student projection.
create function private.smart_installment_projection(p_contract uuid, p_owner uuid, p_today date)
returns table (next_installment integer, due_on date, settled boolean, outstanding_cents bigint, overdue boolean)
language sql stable security invoker set search_path = '' as $$
  with context as (
    select a.id as student_id, a.inicio, a.vencimento, c.vencimento as original_end,
      c.created_at as contract_created_at, round(a.valor * 100)::bigint as contract_cents,
      case when p.permite_parcelamento then greatest(p.quantidade_parcelas, 1)
        when a.plano = 'trimestralParcelado' then 3 else 1 end as installments,
      greatest(coalesce(p.intervalo_parcelas_meses, 1), 1) as month_step
    from public.aluno_contratos c
    join public.alunos a on a.id = c.aluno_id and a.user_id = c.user_id and a.inicio = c.inicio
    left join public.planos p on p.user_id = a.user_id and p.id::text = a.plano
    where c.id = p_contract and c.user_id = p_owner and c.status = 'ativo'
      and coalesce(a.acompanhamento_status, 'ativo') = 'ativo'
  ), payments as (
    select m.valor,
      case when length(btrim(m.parcela)) <= 24 and btrim(m.parcela) ~ '^[+]?[0-9]+([.][0-9]+)?$'
        then btrim(m.parcela)::numeric end as installment
    from context c
    join public.pagamentos m on m.user_id = p_owner and m.aluno_id = c.student_id
    where case
      when m.vencimento_novo is not null and (c.vencimento is not null or c.original_end is not null) then
        (m.vencimento_novo = c.vencimento or m.vencimento_novo = c.original_end) and (
          not exists (select 1 from public.aluno_contratos other
            where other.user_id = p_owner and other.aluno_id = c.student_id and other.id <> p_contract
              and other.vencimento = m.vencimento_novo)
          or ((m.vencimento_parcela is null or m.vencimento_parcela >= c.inicio)
            and m.created_at >= c.contract_created_at and m.data_pagamento >= c.inicio)
        )
      else coalesce(m.vencimento_parcela, m.data_pagamento) >= c.inicio
        and (c.vencimento is null or coalesce(m.vencimento_parcela, m.data_pagamento) <= c.vencimento)
    end
  ), summary as (
    select coalesce(sum(round(valor * 100)), 0)::bigint as received,
      array_agg(distinct trunc(installment)::integer) filter (
        where valor > 0 and installment >= 1 and installment <= c.installments
      ) as paid
    from context c cross join payments
  ), projected as (
    select c.*, greatest(c.contract_cents - t.received, 0) as outstanding,
      case when c.contract_cents > 0 and t.received >= c.contract_cents then null
        else coalesce(
          (select i from generate_series(1, c.installments) i
            where not i = any(coalesce(t.paid, array[]::integer[])) order by i limit 1),
          case when c.contract_cents > 0 then c.installments end
        ) end as pending
    from context c cross join summary t
    where c.installments between 2 and 120 and c.month_step between 1 and 120
  )
  select p.pending, d.due, p.pending is null, p.outstanding, coalesce(d.due < p_today, false)
  from projected p
  cross join lateral (
    select (p.inicio + make_interval(months => (p.pending - 1) * p.month_step))::date as due
  ) d
$$;

create function private.smart_installment_candidate(p_contract uuid, p_owner uuid, p_now timestamptz)
returns table (event_key text, source_version text, event_type text, due_at timestamptz, expires_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  with clock as (select (p_now at time zone 'America/Sao_Paulo')::date as today)
  select concat('installment:', p_contract, ':', identity.key, ':', rule.days),
    identity.key, case when rule.days = -1 then 'installment_overdue' else 'installment_due' end,
    ((p.due_on - rule.days) + time '00:00') at time zone 'America/Sao_Paulo',
    ((p.due_on + case when rule.days = -1 then 8 else 1 end) + time '00:00') at time zone 'America/Sao_Paulo'
  from clock
  join public.perfis actor on actor.user_id = p_owner and actor.status = 'ativo'
    and (actor.role = 'admin' or actor.tipo_acesso = 'admin' or (actor.role = 'user' and actor.tipo_acesso in ('beta', 'assinante')))
  left join public.smart_notification_preferences prefs on prefs.professional_id = p_owner
  cross join lateral private.smart_installment_projection(p_contract,p_owner,clock.today) p
  cross join lateral (select concat(p.next_installment, ':', to_char(p.due_on,'YYYYMMDD')) as key) identity
  cross join lateral (
    select limits.days from (
      select leads.days from unnest(coalesce(prefs.contract_lead_days,array[7,3,1])) leads(days)
        where p.due_on - clock.today between 0 and leads.days
      union all select -1 where coalesce(prefs.installment_overdue_enabled,true)
        and p.due_on - clock.today between -7 and -1
    ) limits order by limits.days limit 1
  ) rule
  where not p.settled and coalesce(prefs.financeiro_enabled,true)
$$;

create index smart_installment_resolution_idx on public.smart_notifications (created_at,id)
  where event_type in ('installment_due','installment_overdue') and resolved_at is null;

create function private.smart_installment_cycle(p_now timestamptz, p_activated timestamptz, p_limit integer)
returns integer language plpgsql security invoker set search_path = '' as $$
declare inserted integer;
begin
  if p_limit is null or p_limit not between 1 and 500 then raise invalid_parameter_value; end if;
  with obsolete as (
    select n.id from public.smart_notifications n
    join private.smart_notification_jobs j on j.professional_id = n.professional_id and j.event_key = n.event_key
    where n.event_type in ('installment_due','installment_overdue') and n.resolved_at is null
      and not exists (
        select 1 from private.smart_installment_projection(j.source_id,j.professional_id,(p_now at time zone 'America/Sao_Paulo')::date) p
        where not p.settled and concat(p.next_installment, ':',to_char(p.due_on,'YYYYMMDD')) = j.source_version
      )
    order by n.created_at,n.id limit p_limit for update of n skip locked
  ), resolved as (
    update public.smart_notifications n set resolved_at = p_now from obsolete o where n.id = o.id returning n.id
  )
  update private.smart_notification_deliveries d set state='cancelled', lease_token=null, lease_until=null, finished_at=p_now
    from resolved r where d.notification_id=r.id and d.state in ('pending','processing');

  with candidates as (
    select c.id,c.user_id,c.aluno_id,x.*
    from public.aluno_contratos c
    join public.alunos a on a.id=c.aluno_id and a.user_id=c.user_id
    cross join lateral private.smart_installment_candidate(c.id,c.user_id,p_now) x
    where c.status='ativo'
      and (x.event_type <> 'installment_overdue' or x.due_at >= p_activated)
      and not exists (select 1 from private.smart_notification_jobs j
        where j.professional_id=c.user_id and j.event_key=x.event_key)
    order by x.due_at,c.id limit p_limit for share of c,a skip locked
  ), completed as (
    insert into private.smart_notification_jobs
      (professional_id,event_key,event_type,source_id,source_version,due_at,expires_at,state,attempts)
    select c.user_id,c.event_key,c.event_type,c.id,c.source_version,c.due_at,c.expires_at,'completed',1 from candidates c
    on conflict (professional_id,event_key) do nothing returning *
  ), notices as (
    insert into public.smart_notifications (professional_id,event_key,category,event_type,title,body,target_path)
    select j.professional_id,j.event_key,'financeiro',j.event_type,
      case when j.event_type='installment_overdue' then 'Parcela vencida' else 'Parcela próxima do vencimento' end,
      'Confira a parcela em aberto e o histórico de pagamentos em Financeiro.',
      '/financeiro?alunoId=' || c.aluno_id
    from completed j join candidates c on c.user_id=j.professional_id and c.event_key=j.event_key
    on conflict (professional_id,event_key) do nothing returning id,professional_id,event_key
  ), queued as (
    insert into private.smart_notification_deliveries
      (professional_id,notification_id,subscription_id,channel,next_attempt_at,expires_at)
    select n.professional_id,n.id,s.id,'WEB_PUSH',p_now,j.expires_at
    from notices n
    join completed j on j.professional_id=n.professional_id and j.event_key=n.event_key
    join public.smart_notification_preferences p on p.professional_id=n.professional_id and p.push_enabled
    join private.smart_push_subscriptions s on s.professional_id=n.professional_id and s.revoked_at is null
    on conflict (notification_id,channel,subscription_id) do nothing
  )
  select count(*) into inserted from notices;
  return inserted;
end;
$$;

revoke all on function private.smart_installment_projection(uuid,uuid,date),
  private.smart_installment_candidate(uuid,uuid,timestamptz), private.smart_installment_cycle(timestamptz,timestamptz,integer)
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

  inserted := inserted + private.smart_closure_cycle(statement_timestamp(), activated, p_limit);

  inserted := inserted + private.smart_installment_cycle(statement_timestamp(), activated, p_limit);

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
    )
$$;

commit;
