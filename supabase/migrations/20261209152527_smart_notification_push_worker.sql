begin;

create function private.smart_push_ready(p_delivery private.smart_notification_deliveries, p_now timestamptz)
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
  join public.agenda_compromissos a on a.id = j.source_id and a.profissional_id = j.professional_id
  cross join lateral (select p_now at time zone 'America/Sao_Paulo' as local_clock) clock
  where s.id = p_delivery.subscription_id and s.professional_id = p_delivery.professional_id
    and s.revoked_at is null and (session.not_after is null or session.not_after > p_now)
    and n.dismissed_at is null and p_delivery.expires_at > p_now and j.expires_at > p_now
    and exists (
      select 1 from private.smart_agenda_candidates(a, p_now, j.created_at - interval '7 days') candidate
      where candidate.event_key = j.event_key
    )
$$;
revoke all on function private.smart_push_ready(private.smart_notification_deliveries,timestamptz)
  from public, anon, authenticated, service_role;

create function public.smart_push_claim(p_limit integer default 20)
returns table (id uuid, lease_token uuid, subscription_id uuid, endpoint text, p256dh text, auth_secret text, ttl integer)
language plpgsql security definer set search_path = '' as $$
declare
  batch_at timestamptz := statement_timestamp();
  delivery private.smart_notification_deliveries%rowtype;
  eligible_at timestamptz;
begin
  if p_limit is null or p_limit not between 1 and 20 then raise invalid_parameter_value; end if;
  for delivery in
    select d.* from private.smart_notification_deliveries d
    where (d.state = 'pending' and d.next_attempt_at <= batch_at)
      or (d.state = 'processing' and d.lease_until <= batch_at)
    order by d.next_attempt_at, d.id limit p_limit for update skip locked
  loop
    eligible_at := private.smart_push_ready(delivery, batch_at);
    if eligible_at is null or eligible_at >= delivery.expires_at or delivery.attempts >= 5 then
      update private.smart_notification_deliveries d set
        state = case when d.attempts >= 5 then 'failed' else 'cancelled' end,
        lease_token = null, lease_until = null, finished_at = batch_at
      where d.id = delivery.id;
    elsif eligible_at > batch_at then
      update private.smart_notification_deliveries d set state = 'pending', lease_token = null,
        lease_until = null, next_attempt_at = eligible_at where d.id = delivery.id;
    else
      update private.smart_notification_deliveries d set state = 'processing',
        attempts = d.attempts + 1, lease_token = gen_random_uuid(), lease_until = batch_at + interval '2 minutes'
      where d.id = delivery.id returning d.lease_token into lease_token;
      return query select d.id, d.lease_token, s.id, s.endpoint, s.p256dh, s.auth_secret,
        greatest(1, least(300, floor(extract(epoch from d.expires_at - batch_at))::integer))
        from private.smart_notification_deliveries d
        join private.smart_push_subscriptions s on s.id = d.subscription_id
        where d.id = delivery.id;
    end if;
  end loop;
end;
$$;

create function public.smart_push_finish(p_id uuid, p_lease_token uuid, p_status integer default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  delivery private.smart_notification_deliveries%rowtype;
  finished timestamptz := statement_timestamp();
  retry_at timestamptz;
  outcome text;
begin
  if p_status is not null and p_status not between 100 and 599 then raise invalid_parameter_value; end if;
  select * into delivery from private.smart_notification_deliveries d
    where d.id = p_id and d.state = 'processing' and d.lease_token = p_lease_token and d.lease_until > finished
    for update;
  if not found then return false; end if;
  retry_at := finished + make_interval(secs => (60 * power(2, delivery.attempts - 1))::integer);
  outcome := case
    when p_status between 200 and 299 then 'accepted'
    when p_status in (404, 410) then 'failed'
    when (p_status is null or p_status in (408, 429) or p_status >= 500)
      and delivery.attempts < 5 and retry_at < delivery.expires_at then 'pending'
    else 'failed'
  end;
  update private.smart_notification_deliveries d set state = outcome, provider_status = p_status,
    lease_token = null, lease_until = null, next_attempt_at = retry_at,
    finished_at = case when outcome <> 'pending' then finished end
  where d.id = delivery.id;
  if p_status in (404, 410) then
    update private.smart_push_subscriptions set revoked_at = finished where id = delivery.subscription_id;
  end if;
  return true;
end;
$$;

revoke all on function public.smart_push_claim(integer), public.smart_push_finish(uuid,uuid,integer)
  from public, anon, authenticated, service_role;
grant execute on function public.smart_push_claim(integer), public.smart_push_finish(uuid,uuid,integer) to service_role;

commit;
