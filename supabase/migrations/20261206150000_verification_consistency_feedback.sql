-- Korrektur nach dem echten API-Test.
--
-- Befund: `PATCH profiles { "verified_via": "identity" }` als Nutzer antwortet
-- mit 200, weil der Trigger den Wert stillschweigend auf NULL zurücksetzt.
-- Sicher ist das (der Wert wird nicht gespeichert), aber ehrlich ist es nicht:
-- Ein 200, der nichts tut, verdeckt Fehler. Die Sperre soll wie bei
-- `trust_level` mit einer Fehlermeldung antworten.
--
-- Zusätzlich: Die Spalten `zz_probe4`, `zz_probe5`, `zz_probe7`, `zz_probe8`
-- stammen aus Diagnoseläufen und sind keine Fachdaten. Sie werden entfernt.

-- 1. Diagnose-Reste aus `profiles` (idempotent).
ALTER TABLE public.profiles
  DROP COLUMN IF EXISTS zz_probe4,
  DROP COLUMN IF EXISTS zz_probe5,
  DROP COLUMN IF EXISTS zz_probe7,
  DROP COLUMN IF EXISTS zz_probe8;

-- 2. Der Konsistenz-Trigger darf unerlaubte Änderungen nicht mehr verschlucken.
--    Er bleibt für Skripte (service_role, Migrationen) nützlich: Dort setzt er
--    `verified_via` passend zum Vertrauensniveau. Für Client-Rollen wirft er.
CREATE OR REPLACE FUNCTION public.enforce_verification_consistency()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Client-Rollen dürfen `verified_via` nicht selbst setzen. Statt den Wert
  -- still auf NULL zu setzen, wird der Versuch abgewiesen.
  IF auth.uid() IS NOT NULL
     AND NOT public.is_admin()
     AND NEW.verified_via IS DISTINCT FROM OLD.verified_via THEN
    RAISE EXCEPTION 'Verification source is server-managed'
      USING ERRCODE = '42501';
  END IF;

  -- Administrator und Server halten die Kombination konsistent.
  IF NEW.role = 'admin' THEN
    IF NEW.trust_level = 'silver' AND NEW.verified_via IS NULL THEN
      NEW.verified_via := 'identity';
    ELSIF NEW.trust_level = 'basic' THEN
      NEW.verified_via := NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.trust_level = 'silver' THEN
    NEW.verified_via := COALESCE(NEW.verified_via, 'identity');
  ELSE
    NEW.verified_via := NULL;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_verification_consistency() FROM PUBLIC;
