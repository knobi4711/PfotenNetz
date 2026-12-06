-- `verified_via` war nicht selbst geschützt: Wer `trust_level` unverändert ließ
-- und nur `verified_via` setzte, kam am Namensschutz vorbei. Geschützt ist das
-- jetzt ebenfalls.
CREATE OR REPLACE FUNCTION public.protect_profile_security_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_decision BOOLEAN := FALSE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.admin_decision_context c
    WHERE c.user_id = NEW.id AND c.expires_at > NOW()
  ) INTO v_admin_decision;

  IF TG_OP = 'INSERT' THEN
    IF NEW.id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Profile id must match authenticated user';
    END IF;
    IF NEW.role IS DISTINCT FROM 'user'
       OR NEW.trust_level IS DISTINCT FROM 'basic'
       OR NEW.verified_via IS NOT NULL THEN
      RAISE EXCEPTION 'Role, trust level and verification source are server-managed';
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

  IF NOT v_admin_decision AND NOT public.is_admin() AND NEW.role IS DISTINCT FROM OLD.role THEN
    IF NOT (
      (NEW.role = 'helper' AND OLD.role = 'user')
      OR (NEW.role = 'user' AND OLD.role = 'helper' AND NEW.id = auth.uid())
    ) THEN
      RAISE EXCEPTION 'Role changes are server-managed';
    END IF;
  END IF;

  IF NOT v_admin_decision AND NEW.trust_level IS DISTINCT FROM OLD.trust_level THEN
    RAISE EXCEPTION 'Trust level is server-managed';
  END IF;

  IF NOT v_admin_decision AND NEW.verified_via IS DISTINCT FROM OLD.verified_via THEN
    RAISE EXCEPTION 'Verification source is server-managed';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_profile_security_fields() FROM PUBLIC;
