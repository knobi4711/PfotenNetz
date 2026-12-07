-- Der Live-Check schreibt `verified_via` als SECURITY-DEFINER-Funktion. Der
-- Namensschutz sah darin einen Client-Versuch, weil `auth.uid()` der
-- Tierhalter ist. Er muss das Ergebnis einer echten Live-Prüfung ebenso
-- zulassen wie die Admin-Vorprüfung.
CREATE OR REPLACE FUNCTION public.record_booking_identity_check(
  p_booking_id UUID,
  p_confirmed BOOLEAN,
  p_note TEXT DEFAULT NULL
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings;
  v_helper public.profiles;
  v_role TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found' USING ERRCODE = 'P0002';
  END IF;

  IF public.is_admin() THEN
    v_role := 'admin';
  ELSIF v_booking.seeker_id = auth.uid() THEN
    v_role := 'seeker';
  ELSIF v_booking.helper_id = auth.uid() THEN
    v_role := 'helper';
  ELSE
    RAISE EXCEPTION 'Not a participant of this booking' USING ERRCODE = '42501';
  END IF;

  IF v_booking.helper_id IS NULL THEN
    RAISE EXCEPTION 'Diese Betreuung hat noch keine Helferin und keinen Helfer.'
      USING ERRCODE = '22023';
  END IF;
  IF v_booking.status NOT IN ('confirmed', 'in_progress') THEN
    RAISE EXCEPTION 'Die Betreuung muss bestätigt oder laufend sein.'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.booking_identity_checks WHERE booking_id = p_booking_id) THEN
    RAISE EXCEPTION 'Für diese Betreuung wurde die Identität bereits geprüft.'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.booking_identity_checks (booking_id, checked_by, check_role, outcome, note)
  VALUES (
    p_booking_id,
    auth.uid(),
    v_role,
    CASE WHEN p_confirmed THEN 'confirmed' ELSE 'failed' END,
    NULLIF(TRIM(p_note), '')
  );

  -- Der Namensschutz unterscheidet Client- und Serverpfad über dieselbe
  -- Kontexttabelle wie die Admin-Vorprüfung.
  PERFORM set_config('pfotennetz.identity_check', 'on', true);

  IF p_confirmed THEN
    UPDATE public.profiles
    SET trust_level = 'silver',
        verified_via = 'identity_live',
        identity_precheck_expires_at = NULL,
        updated_at = NOW()
    WHERE id = v_booking.helper_id;
  ELSE
    UPDATE public.bookings
    SET status = 'cancelled',
        cancelled_by = auth.uid(),
        cancelled_at = NOW(),
        cancellation_reason = 'Identität beim Treffen nicht bestätigt',
        updated_at = NOW()
    WHERE id = p_booking_id;

    UPDATE public.profiles
    SET trust_level = 'basic',
        verified_via = NULL,
        identity_precheck_expires_at = NULL,
        updated_at = NOW()
    WHERE id = v_booking.helper_id;
  END IF;

  PERFORM set_config('pfotennetz.identity_check', 'off', true);

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  RETURN v_booking;
END;
$$;

REVOKE ALL ON FUNCTION public.record_booking_identity_check(UUID, BOOLEAN, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_booking_identity_check(UUID, BOOLEAN, TEXT) TO authenticated;

-- Der Namensschutz muss auch den Live-Check-Kontext akzeptieren.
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

  -- Admin-Vorprüfung und Live-Check setzen ein transaktionslokales Flag bzw.
  -- eine Kontextzeile; Client-Aufrufer können beides nicht erzeugen.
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

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_profile_security_fields() FROM PUBLIC;
