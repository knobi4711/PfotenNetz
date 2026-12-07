-- Nachträglich eingespielte Fassung von 20261207193000. Die Prüfung rechnet
-- die 30-Tage-Frist ab `closed_at` (tatsächlicher Abschluss). Beide Migrationen
-- sind idempotent (CREATE OR REPLACE), die spätere Datei gewinnt.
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
  v_check_deadline TIMESTAMPTZ;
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

  IF v_booking.status NOT IN ('confirmed', 'in_progress', 'completed', 'cancelled') THEN
    RAISE EXCEPTION 'Die Betreuung muss bestätigt oder gelaufen sein.'
      USING ERRCODE = '22023';
  END IF;

  -- Nach Abschluss bzw. Stornierung bleibt das Treffen nachvollziehbar, aber
  -- nicht beliebig lange. Danach muss eine neue Betreuung her.
  IF v_booking.status IN ('completed', 'cancelled') THEN
    v_check_deadline := COALESCE(v_booking.closed_at, v_booking.cancelled_at, v_booking.updated_at)
      + INTERVAL '30 days';
    IF v_check_deadline < NOW() THEN
      RAISE EXCEPTION 'Die Identität kann nur bis 30 Tage nach der Betreuung nachgeprüft werden.'
        USING ERRCODE = '22023';
    END IF;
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

  SELECT * INTO v_helper FROM public.profiles WHERE id = v_booking.helper_id FOR UPDATE;

  PERFORM set_config('pfotennetz.identity_check', 'on', true);

  IF p_confirmed THEN
    -- dauerhaft authentifiziert
    UPDATE public.profiles
    SET trust_level = 'silver',
        verified_via = 'identity_live',
        identity_precheck_expires_at = NULL,
        updated_at = NOW()
    WHERE id = v_booking.helper_id;
  ELSE
    -- Die Betreuung darf nicht sichtbar fortschreiten, der Fall geht an die
    -- Administration. Der Helfer bleibt unverifiziert. Ein bereits
    -- abgeschlossener Einsatz wird nicht rückwirkend storniert.
    IF v_booking.status IN ('requested', 'awaiting_seeker', 'confirmed', 'in_progress') THEN
      UPDATE public.bookings
      SET status = 'cancelled',
          cancelled_by = auth.uid(),
          cancelled_at = NOW(),
          cancellation_reason = 'Identität beim Treffen nicht bestätigt',
          updated_at = NOW()
      WHERE id = p_booking_id;
    END IF;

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
