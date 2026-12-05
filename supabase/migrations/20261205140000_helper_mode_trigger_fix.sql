-- Helfen ohne Prüfung: Rollenwechsel und Namensschutz vertragen sich.
--
-- Befund aus 0.7.0: `enable_helper_mode()` scheiterte mit
--
--     Identity, role and trust level are server-managed
--
-- Ursache war die Kette der BEFORE-Trigger auf `profiles`:
--
--   1. `enforce_verification_consistency` (UPDATE OF role, trust_level,
--      verified_via) schrieb `NEW.role` bei jedem Update neu — und leitete
--      aus `trust_level = 'silver'` die Rolle ab.
--   2. `protect_profile_security_fields` (BEFORE UPDATE) verglich danach
--      `NEW.role` mit `OLD.role`. Weil der erste Trigger `role` gerade
--      überschrieben hatte, sah er immer eine Änderung — auch dann, wenn der
--      Aufrufer nur `role` setzen wollte.
--
-- Der Fix trennt beide Zuständigkeiten:
--   * `enforce_verification_consistency` feuert nur noch auf `trust_level` und
--     `verified_via` und schreibt `role` nie.
--   * `protect_profile_security_fields` erlaubt genau einen Rollenwechsel: den
--     eigenen von `user` nach `helper`. `admin`, der Rückweg, fremde Zeilen,
--     `trust_level`, Name und E-Mail bleiben server-managed.
--   * `enable_helper_mode` und `disable_helper_mode` nutzen die vorgesehenen
--     Wege; der Rückweg bleibt absichtlich nur über die SECURITY-DEFINER-
--     Funktion möglich.
--
-- Zusätzlich entfernt die Migration Reste aus dem Diagnoselauf dieses Tages
-- (`zz_probe5_chk` auf `profiles`).

-- ---------------------------------------------------------------------------
-- 1. Diagnose-Reste
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS zz_probe5_chk;

-- ---------------------------------------------------------------------------
-- 2. Konsistenz-Trigger: kein Rollen-Schreibzugriff mehr
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_verification_consistency()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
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

DROP TRIGGER IF EXISTS enforce_verification_consistency_before_write ON public.profiles;
CREATE TRIGGER enforce_verification_consistency_before_write
  BEFORE INSERT OR UPDATE OF trust_level, verified_via ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_verification_consistency();

-- ---------------------------------------------------------------------------
-- 3. Namensschutz: eigener Wechsel user -> helper ist erlaubt
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_security_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Trusted server operations (migrations/service role/auth trigger) have no
  -- authenticated user id and remain able to provision or administer profiles.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Profile id must match authenticated user';
    END IF;
    IF NEW.role IS DISTINCT FROM 'user' OR NEW.trust_level IS DISTINCT FROM 'basic' THEN
      RAISE EXCEPTION 'Role and trust level are server-managed';
    END IF;
    RETURN NEW;
  END IF;

  IF NOT public.is_admin() AND (
    NEW.id IS DISTINCT FROM OLD.id OR
    NEW.email IS DISTINCT FROM OLD.email OR
    NEW.display_name IS DISTINCT FROM OLD.display_name OR
    NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN
    RAISE EXCEPTION 'Identity and display name are server-managed';
  END IF;

  IF NOT public.is_admin() AND NEW.role IS DISTINCT FROM OLD.role THEN
    -- Erlaubt für den eigenen Datensatz:
    --   * Helfen beginnen: user -> helper
    --   * Helfen beenden: helper -> user (nur über disable_helper_mode, das
    --     offene Betreuungen vorher prüft)
    -- Alles andere (admin, fremde Zeilen) bleibt server-managed.
    IF NOT (
      (NEW.role = 'helper' AND OLD.role = 'user')
      OR (NEW.role = 'user' AND OLD.role = 'helper' AND NEW.id = auth.uid())
    ) THEN
      RAISE EXCEPTION 'Role changes are server-managed';
    END IF;
  END IF;

  IF NEW.trust_level IS DISTINCT FROM OLD.trust_level THEN
    RAISE EXCEPTION 'Trust level is server-managed';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_profile_security_fields() FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- 4. Helper-Modus
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enable_helper_mode()
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil nicht gefunden' USING ERRCODE = 'P0002';
  END IF;

  IF v_profile.role = 'admin' OR v_profile.role = 'helper' THEN
    RETURN v_profile;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.private_profile_addresses WHERE profile_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Für das Helfen musst du zuerst deine private Wohnadresse im Profil hinterlegen.'
      USING ERRCODE = '23514';
  END IF;

  UPDATE public.profiles
  SET role = 'helper', updated_at = NOW()
  WHERE id = auth.uid()
  RETURNING * INTO v_profile;

  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.enable_helper_mode() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enable_helper_mode() TO authenticated;

CREATE OR REPLACE FUNCTION public.disable_helper_mode()
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil nicht gefunden' USING ERRCODE = 'P0002';
  END IF;

  IF v_profile.role <> 'helper' THEN
    RETURN v_profile;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.helper_id = auth.uid()
      AND b.status IN ('requested', 'awaiting_seeker', 'confirmed', 'in_progress')
  ) THEN
    RAISE EXCEPTION 'Du hast noch offene oder laufende Betreuungen. Schließe sie ab, bevor du aufhörst.'
      USING ERRCODE = '23514';
  END IF;

  -- Der Rückweg läuft ausschließlich hier; der Namensschutz lässt den direkten
  -- Weg absichtlich nicht zu.
  UPDATE public.profiles
  SET role = 'user', updated_at = NOW()
  WHERE id = auth.uid() AND role = 'helper'
  RETURNING * INTO v_profile;

  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.disable_helper_mode() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.disable_helper_mode() TO authenticated;
