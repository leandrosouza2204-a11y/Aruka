-- Run only on the approved database after validating the migration chain.
-- In QA use a loopback stack. Keep this operation outside the migration chain
-- so schema deployment leaves the scheduler inactive.
begin;
select cron.schedule(
  'aruka-smart-notifications',
  '*/5 * * * *',
  'select private.smart_notifications_cycle(100)'
);
commit;

-- To disable: select cron.unschedule('aruka-smart-notifications');
