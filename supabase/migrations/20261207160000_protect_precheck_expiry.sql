-- Befund aus dem API-Test: `identity_precheck_expires_at` war per PATCH
-- beschreibbar. Ein Nutzer konnte damit seinen Vorprüfungs-Zeitraum selbst
-- verlängern. Das Feld ist jetzt serverseitig geschützt.
CREATE OR REPLACE FUNCTION public.protect_profile_security_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_server_decision BOOLEAN := FALSE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.admin_decision_context c
    WHERE c.user_id = NEW.id AND c.expires_at > NOW()
  ) OR COALESCE(current_setting('pfotennetz.identity_check', true), '') = 'on'
  INTO v_server_decision;

  IF TG_OP = 'INSERT' THEN
    IF NEW.id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Profile id must match authenticated user';
    END IF;
    IF NEW.role IS DISTINCT FROM 'user'
       OR NEW.trust_level IS DISTINCT FROM 'basic'
       OR NEW.verified_via IS NOT NULL
       OR NEW.identity_precheck_expires_at IS NOT NULL THEN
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

  IF NOT v_server_decision AND NOT public.is_admin() AND NEW.role IS DISTINCT FROM OLD.role THEN
    IF NOT (
      (NEW.role = 'helper' AND OLD.role = 'user')
      OR (NEW.role = 'user' AND OLD.role = 'helper' AND NEW.id = auth.uid())
    ) THEN
      RAISE EXCEPTION 'Role changes are server-managed';
    END IF;
  END IF;

  IF NOT v_server_decision AND NEW.trust_level IS DISTINCT FROM OLD.trust_level THEN
    RAISE EXCEPTION 'Trust level is server-managed';
  END IF;

  IF NOT v_server_decision AND NEW.verified_via IS DISTINCT FROM OLD.verified_via THEN
    RAISE EXCEPTION 'Verification source is server-managed';
  END IF;

  IF NOT v_server_decision
     AND NEW.identity_precheck_expires_at IS DISTINCT FROM OLD.identity_precheck_expires_at THEN
    RAISE EXCEPTION 'Verification expiry is server-managed';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_profile_security_fields() FROM PUBLIC;

-- Zusätzlich das Schreibrecht auf die Spalte entziehen, damit der Schutz nicht
-- allein an der Triggerreihenfolge hängt.
REVOKE UPDATE (identity_precheck_expires_at) ON public.profiles FROM authenticated;
REVOKE UPDATE (identity_precheck_expires_at) ON public.profiles FROM anon;
