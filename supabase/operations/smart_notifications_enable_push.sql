-- Optional operation after explicit production activation approval.
-- Requires pg_cron, pg_net and two preconfigured Vault entries:
-- aruka_smart_push_url (full Edge Function URL) and aruka_smart_push_worker_secret.
-- Keep the same SQL job name so enabling the transport does not add another cron.
begin;
select cron.schedule(
  'aruka-smart-notifications',
  '*/5 * * * *',
  $command$
    do $cycle$
    declare
      endpoint text;
      worker_secret text;
      cycle_at timestamptz := statement_timestamp();
    begin
      perform private.smart_notifications_cycle(100);
      if not exists (
        select 1 from private.smart_notification_deliveries d
        where d.attempts < 5 and d.expires_at > cycle_at
          and ((d.state = 'pending' and d.next_attempt_at <= cycle_at)
            or (d.state = 'processing' and d.lease_until <= cycle_at))
          and private.smart_push_ready(d, cycle_at) = cycle_at
      ) then return; end if;

      select decrypted_secret into endpoint from vault.decrypted_secrets
        where name = 'aruka_smart_push_url';
      select decrypted_secret into worker_secret from vault.decrypted_secrets
        where name = 'aruka_smart_push_worker_secret';
      if endpoint is null or char_length(coalesce(worker_secret, '')) < 32 then return; end if;

      perform net.http_post(
        url := endpoint,
        body := '{}'::jsonb,
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-aruka-worker-secret', worker_secret),
        timeout_milliseconds := 45000
      );
    end;
    $cycle$;
  $command$
);
commit;
