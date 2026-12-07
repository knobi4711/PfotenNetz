-- Vorprüfung per Selfie, Abschluss per Live-Check: Serverlogik.
--
-- Ablauf:
--   1. Neue Helper:in lädt ein Selfie mit sichtbarem Lichtbild auf dem Ausweis
--      hoch (`type = 'selfie_id'`, Status `pending`).
--   2. Administrator sieht das Bild und bestätigt den ganzen Antrag →
--      `identity_selfie`, gültig 90 Tage (`identity_precheck_expires_at`).
--   3. Bei der ersten Betreuung kontrolliert der Tierhalter den Ausweis
--      persönlich. Erst dann gilt die Person dauerhaft als authentifiziert
--      (`identity_live`). Verweigert der Tierhalter, ist die Betreuung
--      blockiert und der Fall landet bei der Administration.
--
-- Warum der Zwischenstand eigen ist: Ein Selfie beweist nicht, dass die Person
-- am Gerät mit dem Ausweis übereinstimmt. Das kann nur ein Mensch vor Ort. Das
-- Badge sagt deshalb genau das und verfällt nach 90 Tagen.

-- ---------------------------------------------------------------------------
-- 1. Live-Check je Betreuung
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_identity_checks (
  booking_id UUID PRIMARY KEY
    REFERENCES public.bookings(id) ON DELETE CASCADE
    DEFERRABLE INITIALLY DEFERRED,
  checked_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  check_role TEXT NOT NULL CHECK (check_role IN ('seeker', 'helper', 'admin')),
  outcome TEXT NOT NULL CHECK (outcome IN ('confirmed', 'failed')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT booking_identity_checks_note_length
    CHECK (note IS NULL OR char_length(note) <= 500)
);

ALTER TABLE public.booking_identity_checks ENABLE ROW LEVEL SECURITY;

-- Sichtbar für die Beteiligten der Betreuung und die Administration.
CREATE POLICY "Booking participants read identity check"
  ON public.booking_identity_checks FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = booking_identity_checks.booking_id
        AND (b.seeker_id = auth.uid() OR b.helper_id = auth.uid())
    )
  );

REVOKE ALL ON public.booking_identity_checks FROM anon;
GRANT SELECT ON public.booking_identity_checks TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. Nachweis abholen: Prüfstatus für eine Betreuung
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.booking_identity_status(p_booking_id UUID)
RETURNS TABLE (
  helper_id UUID,
  helper_name TEXT,
  helper_verified_via TEXT,
  helper_precheck_expires_at TIMESTAMPTZ,
  check_outcome TEXT,
  check_by_name TEXT,
  checked_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings;
BEGIN
  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT public.is_admin()
     AND v_booking.seeker_id IS DISTINCT FROM auth.uid()
     AND v_booking.helper_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Not a participant of this booking' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    helper.id,
    helper.display_name,
    helper.verified_via,
    helper.identity_precheck_expires_at,
    chk.outcome,
    chk.profile_name,
    chk.created_at
  FROM public.bookings b
  JOIN public.profiles helper ON helper.id = b.helper_id
  LEFT JOIN LATERAL (
    SELECT c.outcome, c.created_at, reviewer.display_name AS profile_name
    FROM public.booking_identity_checks c
    LEFT JOIN public.profiles reviewer ON reviewer.id = c.checked_by
    WHERE c.booking_id = b.id
  ) chk ON TRUE
  WHERE b.id = p_booking_id;
END;
$$;

REVOKE ALL ON FUNCTION public.booking_identity_status(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.booking_identity_status(UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Live-Check erfassen und ggf. die Identität bestätigen
-- ---------------------------------------------------------------------------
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

  SELECT * INTO v_helper FROM public.profiles WHERE id = v_booking.helper_id FOR UPDATE;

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
    -- Administration. Der Helfer bleibt unverifiziert.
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

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  RETURN v_booking;
END;
$$;

REVOKE ALL ON FUNCTION public.record_booking_identity_check(UUID, BOOLEAN, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_booking_identity_check(UUID, BOOLEAN, TEXT) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Admin: Selfie-Vorprüfung entscheiden (ersetzt den alten Doppel-Nachweis)
-- ---------------------------------------------------------------------------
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
  v_confirmed INTEGER;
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
    AND type = 'selfie_id'
    AND status = 'pending';

  IF v_open = 0 THEN
    RAISE EXCEPTION 'Keine offene Selfie-Vorprüfung für diese Person.'
      USING ERRCODE = 'P0002';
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
    AND type = 'selfie_id'
    AND status = 'pending';

  IF p_status = 'approved' THEN
    SELECT COUNT(*) INTO v_confirmed
    FROM public.verifications
    WHERE user_id = p_user_id
      AND type = 'selfie_id'
      AND status = 'approved';

    IF v_confirmed > 0 THEN
      INSERT INTO public.admin_decision_context (user_id, expires_at)
      VALUES (p_user_id, NOW() + INTERVAL '5 minutes')
      ON CONFLICT (user_id) DO UPDATE SET expires_at = EXCLUDED.expires_at;

      UPDATE public.profiles
      SET role = CASE WHEN role = 'admin' THEN 'admin' ELSE 'helper' END,
          trust_level = 'silver',
          verified_via = 'identity_selfie',
          identity_precheck_expires_at = NOW() + INTERVAL '90 days',
          updated_at = NOW()
      WHERE id = p_user_id
      AND verified_via IS DISTINCT FROM 'identity_live'
      RETURNING * INTO v_profile;

      DELETE FROM public.admin_decision_context WHERE user_id = p_user_id;
    END IF;
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_decide_helper_application(UUID, verification_status, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_decide_helper_application(UUID, verification_status, TEXT) TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Ablauf der Vorprüfung
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.expire_identity_prechecks()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  WITH expired AS (
    UPDATE public.profiles
    SET trust_level = 'basic',
        verified_via = NULL,
        identity_precheck_expires_at = NULL,
        updated_at = NOW()
    WHERE verified_via IN ('identity_selfie', 'identity')
      AND identity_precheck_expires_at IS NOT NULL
      AND identity_precheck_expires_at <= NOW()
    RETURNING id
  )
  SELECT COUNT(*) INTO v_count FROM expired;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_identity_prechecks() FROM PUBLIC;
