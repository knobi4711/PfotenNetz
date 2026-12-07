-- Aufräumen verwaister Verifizierungsdateien.
--
-- Problem: `uploadVerificationFile` lädt die Datei zuerst und verknüpft sie
-- danach. Fällt die Prüfzeile zwischen diesen Schritten weg (z. B. Admin-Reset,
-- Kontolöschung während des Uploads), bleibt das Objekt ohne Bezug im Bucket
-- liegen. Der `retention`-Job löscht über `storage_paths` und findet es nie.
--
-- Regel: Objekte in `verification-docs`, die in keiner Prüfanfrage vorkommen
-- und älter als 7 Tage sind, werden gelöscht. Die Kulanzfrist schützt laufende
-- Uploads und Verknüpfungen.
--
-- Die Funktion meldet die Anzahl der gelöschten Objekte; der tägliche Cron-Job
-- ruft sie direkt auf (kein HTTP, damit kein zusätzliches Secret nötig ist).

CREATE OR REPLACE FUNCTION public.cleanup_orphaned_verification_files()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_orphan RECORD;
  v_count INTEGER := 0;
BEGIN
  -- Nur der Dienst/der Cron-Job darf aufräumen.
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only the service role can clean verification storage'
      USING ERRCODE = '42501';
  END IF;

  FOR v_orphan IN
    SELECT o.name
    FROM storage.objects AS o
    WHERE o.bucket_id = 'verification-docs'
      AND o.created_at < NOW() - INTERVAL '7 days'
      AND NOT EXISTS (
        SELECT 1
        FROM public.verifications AS v
        WHERE o.name = ANY (v.storage_paths)
      )
  LOOP
    DELETE FROM storage.objects WHERE bucket_id = 'verification-docs' AND name = v_orphan.name;
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_orphaned_verification_files() FROM PUBLIC;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-orphaned-verification-files') THEN
    PERFORM cron.schedule(
      'cleanup-orphaned-verification-files',
      '45 3 * * *',
      $cron$SELECT public.cleanup_orphaned_verification_files();$cron$
    );
  END IF;
END
$$;
