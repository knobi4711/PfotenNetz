-- Die Admin-Anwendung setzt nach zwei Freigaben Rolle und Vertrauensstufe.
-- Der Namensschutz (`protect_profile_security_fields`) verhinderte das bisher
-- mit „Trust level is server-managed“, weil er jede Änderung an `trust_level`
-- abfing — auch die der Admin-Funktion selbst.
--
-- Lösung: Die Admin-Funktion setzt für ihre eigene Transaktion ein Flag; nur
-- wenn es gesetzt ist, darf sie die Vertrauensstufe schreiben. Direkte Aufrufe
-- über die API bleiben blockiert, ein Flag von außen wäre über PostgREST nicht
-- setzbar (set_config wäre als RPC nicht erreichbar).
CREATE OR REPLACE FUNCTION public.protect_profile_security_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_decision BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  v_admin_decision := COALESCE(current_setting('pfotennetz.admin_decision', true), '') = 'on';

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

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_profile_security_fields() FROM PUBLIC;

-- Das Flag darf nur die Admin-Funktion setzen. Damit es nicht am Transaktions-
-- ende in einer offenen Sitzung stehen bleibt, ist es `set_config(..., true)`
-- (transaktionslokal) — im Zweifel ohnehin leer.
CREATE OR REPLACE FUNCTION public.admin_decide_helper_application(
  p_user_id UUID,
  p_status verification_status,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles;
  v_open INTEGER;
  v_approved INTEGER;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can decide helper applications'
      USING ERRCODE = '42501';
  END IF;
  IF p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Verification status must be approved or rejected'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT COUNT(*) INTO v_open
  FROM public.verifications
  WHERE user_id = p_user_id
    AND type IN ('id_document', 'liability_insurance')
    AND status = 'pending';

  IF v_open = 0 THEN
    RAISE EXCEPTION 'No open verification for this user' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.verifications
  SET status = p_status,
      reviewed_by = auth.uid(),
      reviewed_at = NOW(),
      rejection_reason = CASE
        WHEN p_status = 'rejected' THEN NULLIF(TRIM(p_rejection_reason), '')
        ELSE NULL
      END,
      updated_at = NOW()
  WHERE user_id = p_user_id
    AND type IN ('id_document', 'liability_insurance')
    AND status = 'pending';

  IF p_status = 'approved' THEN
    SELECT COUNT(*) INTO v_approved
    FROM public.verifications
    WHERE user_id = p_user_id
      AND type IN ('id_document', 'liability_insurance')
      AND status = 'approved';

    IF v_approved = 2 THEN
      PERFORM set_config('pfotennetz.admin_decision', 'on', true);
      UPDATE public.profiles
      SET role = CASE WHEN role = 'admin' THEN 'admin' ELSE 'helper' END,
          trust_level = 'silver',
          verified_via = 'identity',
          updated_at = NOW()
      WHERE id = p_user_id
      RETURNING * INTO v_profile;
      PERFORM set_config('pfotennetz.admin_decision', 'off', true);
    END IF;
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_decide_helper_application(UUID, verification_status, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_decide_helper_application(UUID, verification_status, TEXT) TO authenticated;
