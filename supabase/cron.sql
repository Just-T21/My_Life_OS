-- MY LIFE OS - Automated Background Web Push Cron (Free Tier Compatible)
-- 1) Deploy `send-reminders` with JWT verification disabled at gateway level
--    (e.g. `supabase functions deploy send-reminders --no-verify-jwt` or turn off
--    "Enforce JWT Verification" in Supabase Dashboard -> Edge Functions -> send-reminders),
--    because the function itself verifies user JWTs (`auth.getUser`) and `x-cron-secret`.
-- 2) Replace YOUR_CRON_SECRET with a random password of your choice
--    and save the EXACT same value as CRON_SECRET in Supabase Edge Function Secrets.
-- 3) Run this SQL once in Supabase -> SQL Editor after deploying `send-reminders`.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Remove old schedule if re-running this script
do $$
begin
  perform cron.unschedule('my-life-os-send-reminders');
exception when others then
  null;
end $$;

select
  cron.schedule(
    'my-life-os-send-reminders',
    '*/5 * * * *',
    $$
    select
      net.http_post(
        url := 'https://etkjvddchftwwvuflede.supabase.co/functions/v1/send-reminders',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-secret', 'YOUR_CRON_SECRET'
        ),
        body := '{}'::jsonb
      );
    $$
  );
