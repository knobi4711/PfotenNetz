-- Täglicher Ablauf der Selfie-Vorprüfung: ist die 90-Tage-Gültigkeit vorbei,
-- fällt die Person ehrlich auf „nicht verifiziert" zurück. Die Rolle bleibt,
-- Helfen ist weiterhin möglich.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'expire-identity-prechecks') THEN
    PERFORM cron.schedule(
      'expire-identity-prechecks',
      '30 3 * * *',
      $cron$SELECT public.expire_identity_prechecks();$cron$
    );
  END IF;
END
$$;
