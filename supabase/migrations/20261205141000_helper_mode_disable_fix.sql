-- Zusatz-Fix (nach 20261205140000): Auch der Rückweg helper -> user gehört
-- zum eigenen Rollenwechsel. Er läuft ausschließlich über
-- disable_helper_mode(), das offene Betreuungen vorher prüft; der direkte
-- REST-PATCH bleibt gesperrt.
CREATE OR REPLACE FUNCTION public.protect_profile_security_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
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

  -- Erlaubt für den eigenen Datensatz:
  --   * Helfen beginnen: user -> helper
  --   * Helfen beenden: helper -> user (nur über disable_helper_mode, das
  --     offene Betreuungen vorher prüft)
  -- Alles andere (admin, fremde Zeilen) bleibt server-managed.
  IF NOT public.is_admin() AND NEW.role IS DISTINCT FROM OLD.role THEN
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
