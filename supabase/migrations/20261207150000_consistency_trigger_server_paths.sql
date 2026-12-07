-- Der Konsistenz-Trigger warf bei jedem `verified_via`-Wechsel, auch wenn er
-- vom Server kam. Er muss dieselben Serverpfade kennen wie der Namensschutz
-- (Admin-Vorprüfung und Live-Check).
CREATE OR REPLACE FUNCTION public.enforce_verification_consistency()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_server_decision BOOLEAN := FALSE;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.admin_decision_context c
    WHERE c.user_id = NEW.id AND c.expires_at > NOW()
  ) OR COALESCE(current_setting('pfotennetz.identity_check', true), '') = 'on'
  INTO v_server_decision;

  -- Client-Rollen dürfen `verified_via` nicht selbst setzen.
  IF auth.uid() IS NOT NULL
     AND NOT public.is_admin()
     AND NOT v_server_decision
     AND NEW.verified_via IS DISTINCT FROM OLD.verified_via THEN
    RAISE EXCEPTION 'Verification source is server-managed'
      USING ERRCODE = '42501';
  END IF;

  -- Die Kombination wird nur vom Server normalisiert; eine vom Server
  -- gesetzte Quelle bleibt erhalten.
  IF v_server_decision OR auth.uid() IS NULL THEN
    IF NEW.trust_level = 'silver' AND NEW.verified_via IS NULL THEN
      NEW.verified_via := COALESCE(NEW.verified_via, 'identity');
    ELSIF NEW.trust_level = 'basic' THEN
      NEW.verified_via := NULL;
    END IF;
    RETURN NEW;
  END IF;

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
