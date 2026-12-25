/*
  Deletes expired positions from disk every 10 minutes. They are already hidden
  by the read policy, so a missed run never exposes anything.
  pg_cron exists on Supabase but not in the in-memory test database.
*/
do $$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then return; end if;
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('purge-expired-tracking', '*/10 * * * *', 'select private.purge_expired_tracking()');
  -- The scheduler keeps a row per run and never removes them itself.
  perform cron.schedule('purge-job-history', '27 3 * * *', $job$delete from cron.job_run_details where end_time < now() - interval '7 days'$job$);
end $$;
