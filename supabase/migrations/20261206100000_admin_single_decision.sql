-- Ein Antrag, eine Entscheidung.
--
-- Bisher musste die Administration jeden Nachweis einzeln freigeben. Das
-- entspricht nicht dem tatsächlichen Arbeitsablauf: Man sieht sich Ausweis und
-- Haftpflicht an und entscheidet dann über den Menschen. Diese Funktion fasst
-- das in einem Schritt zusammen und ist dabei atomar — entweder alle Nachweise
-- des Antrags werden entschieden oder keiner.
--
-- Regeln:
--   * nur Administrator:innen (is_admin())
--   * nur `pending`-Nachweise des genannten Users
--   * „annehmen“ setzt beide Nachweise auf `approved`; anschließend greift die
--     bestehende Logik aus admin_review_helper_verification (trust_level =
--     silver, verified_via = identity) — hier bewusst erneut geprüft, damit der
--     Anstieg nur nach vollständiger Prüfung passiert.
--   * „ablehnen“ setzt alle offenen Nachweise auf `rejected` mit dem Grund.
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
      UPDATE public.profiles
      SET role = CASE WHEN role = 'admin' THEN 'admin' ELSE 'helper' END,
          trust_level = 'silver',
          verified_via = 'identity',
          updated_at = NOW()
      WHERE id = p_user_id
      RETURNING * INTO v_profile;
    END IF;
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_decide_helper_application(UUID, verification_status, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_decide_helper_application(UUID, verification_status, TEXT) TO authenticated;
