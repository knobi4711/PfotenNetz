-- Zeitgesteuerte Aufgaben in der Datenbank statt auf einem fremden Runner.
--
-- Push-Versand und Aufbewahrungsfristen laufen als Edge Functions im selben
-- Projekt (EU-Region). pg_cron stößt sie an, pg_net übernimmt den HTTP-Aufruf.
--
-- Einmalige Voraussetzung: das Vault-Secret `cron_function_key` mit dem
-- Service-Role-Key anlegen (SQL-Editor, nicht im Repository):
--   select vault.create_secret('<SERVICE_ROLE_KEY>', 'cron_function_key',
--     'Autorisierung für die Cron-Aufrufe der Edge Functions');
-- Fehlt das Secret, antworten die Funktionen mit 401 und es wird nichts
-- gelöscht oder versendet — es passiert nichts Falsches, nur nichts Nützliches.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE OR REPLACE FUNCTION public.cron_function_authorization()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 'Bearer ' || COALESCE(
    (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_function_key'),
    ''
  );
$$;

REVOKE ALL ON FUNCTION public.cron_function_authorization() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cron_function_authorization() FROM anon, authenticated;

-- Bestehende Jobs gleichen Namens entfernen, damit die Migration wiederholbar ist.
DO $$
DECLARE
  existing RECORD;
BEGIN
  FOR existing IN SELECT jobid FROM cron.job WHERE jobname IN (
    'pfotennetz-send-push',
    'pfotennetz-retention'
  )
  LOOP
    PERFORM cron.unschedule(existing.jobid);
  END LOOP;
END;
$$;

SELECT cron.schedule(
  'pfotennetz-send-push',
  '*/5 * * * *',
  $job$
  SELECT net.http_post(
    url := 'https://njkyujhbcolvtcnlahsk.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', public.cron_function_authorization()
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $job$
);

SELECT cron.schedule(
  'pfotennetz-retention',
  '15 3 * * *',
  $job$
  SELECT net.http_post(
    url := 'https://njkyujhbcolvtcnlahsk.supabase.co/functions/v1/retention',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', public.cron_function_authorization()
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $job$
);
