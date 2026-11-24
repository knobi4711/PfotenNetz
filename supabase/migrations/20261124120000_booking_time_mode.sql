-- PfotenNetz Migration: Betreuungsanfragen mit variablem Zeitmodus
--
-- Beim Erstellen einer Anfrage kann statt fester Uhrzeiten auch
-- "Individuell/variabel" gewählt werden. Der Datumsbereich (von/bis) bleibt
-- dabei Pflicht; nur die genaue Uhrzeit wird zwischen anfragender Person und
-- Helper im Chat abgestimmt.
--
-- Gespeichert wird der Datumsbereich als Tagesgrenzen in start_at/end_at
-- (00:00 bis 23:59 Ortszeit des Clients). Damit funktionieren Sichtbarkeit,
-- Ablauf und Sortierung unverändert. `time_mode` steuert die Darstellung und
-- ob die Verfügungbarkeits-Uhrzeiten geprüft werden.
--
-- Die Spalten bleiben technisch nullable (Migrationshistorie), der
-- Check-Constraint verlangt aber für jede Anfrage einen vollständigen,
-- geordneten Datumsbereich.

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS time_mode TEXT NOT NULL DEFAULT 'fixed';

ALTER TABLE public.bookings ALTER COLUMN start_at DROP NOT NULL;
ALTER TABLE public.bookings ALTER COLUMN end_at DROP NOT NULL;

ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS chk_bookings_time_mode;
ALTER TABLE public.bookings
  ADD CONSTRAINT chk_bookings_time_mode CHECK (
    start_at IS NOT NULL
    AND end_at IS NOT NULL
    AND end_at > start_at
  );

-- Insert-Validierung: jeder Datumsbereich braucht Beginn und Ende in der
-- richtigen Reihenfolge, unabhängig vom Zeitmodus.
CREATE OR REPLACE FUNCTION public.validate_booking_insert()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_owner_id UUID;
BEGIN
  IF NEW.seeker_id IS NULL THEN RAISE EXCEPTION 'Booking seeker is required'; END IF;
  SELECT owner_id INTO v_owner_id FROM public.pets WHERE id = NEW.pet_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pet not found'; END IF;
  IF v_owner_id IS DISTINCT FROM NEW.seeker_id THEN RAISE EXCEPTION 'Pet does not belong to the seeker'; END IF;
  IF NEW.time_mode NOT IN ('fixed', 'flexible') THEN
    RAISE EXCEPTION 'Invalid booking time mode';
  END IF;
  IF NEW.end_at IS NULL OR NEW.start_at IS NULL OR NEW.end_at <= NEW.start_at THEN
    RAISE EXCEPTION 'Booking end must be after start';
  END IF;
  IF NEW.status IS DISTINCT FROM 'requested' THEN RAISE EXCEPTION 'New bookings must start as requested'; END IF;
  IF NEW.helper_id IS NOT DISTINCT FROM NEW.seeker_id THEN
    RAISE EXCEPTION 'Seeker and helper must be different users';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.private_profile_addresses WHERE profile_id = NEW.seeker_id
  ) THEN
    RAISE EXCEPTION 'Add a private home address to your profile before creating a request';
  END IF;
  RETURN NEW;
END;
$$;

-- Offene Anfragen verschwinden weiterhin mit dem Ende ihres Zeitraums; das
-- gilt für feste und variable Anfragen gleichermaßen.
CREATE OR REPLACE FUNCTION public.helper_matches_open_booking(p_booking_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  v_booking public.bookings;
  v_helper public.profiles;
  v_seeker public.profiles;
  v_request_location GEOGRAPHY(POINT, 4326);
BEGIN
  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND OR v_booking.status <> 'requested'
     OR (v_booking.end_at IS NOT NULL AND v_booking.end_at <= NOW()) THEN
    RETURN FALSE;
  END IF;
  IF v_booking.helper_id = auth.uid() THEN RETURN TRUE; END IF;
  IF v_booking.helper_id IS NOT NULL THEN RETURN FALSE; END IF;

  -- Admins moderieren jede Anfrage und dürfen sie ohne lokalen Treffer annehmen.
  IF public.is_admin() THEN RETURN TRUE; END IF;

  IF NOT public.is_verified_helper() THEN RETURN FALSE; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.private_profile_addresses WHERE profile_id = auth.uid()
  ) THEN RETURN FALSE; END IF;

  SELECT * INTO v_helper FROM public.profiles WHERE id = auth.uid();
  SELECT * INTO v_seeker FROM public.profiles WHERE id = v_booking.seeker_id;
  SELECT exact_location INTO v_request_location
  FROM public.booking_private_locations WHERE booking_id = p_booking_id;

  RETURN (
    (
      v_helper.postal_code IS NOT NULL
      AND v_seeker.postal_code IS NOT NULL
      AND v_helper.postal_code = v_seeker.postal_code
    ) OR (
      v_helper.location IS NOT NULL
      AND v_request_location IS NOT NULL
      AND ST_DWithin(v_helper.location, v_request_location, v_seeker.kiez_radius_km * 1000)
    )
  ) AND (
    -- Ohne beide Standorte lässt sich kein Radius prüfen; dann trägt die PLZ.
    v_helper.location IS NULL
    OR v_request_location IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.helper_availabilities AS availability
      WHERE availability.helper_id = v_helper.id
        AND availability.is_active
        AND v_booking.type::TEXT = ANY(availability.booking_types)
        AND ST_DWithin(
          v_helper.location,
          v_request_location,
          availability.max_distance_km * 1000
        )
    )
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.helper_matches_open_booking(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.helper_matches_open_booking(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.helper_can_accept_open_booking(p_booking_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings;
  v_helper public.profiles;
  v_seeker public.profiles;
  v_request_location GEOGRAPHY(POINT, 4326);
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND OR v_booking.status <> 'requested'
     OR (v_booking.end_at IS NOT NULL AND v_booking.end_at <= NOW()) THEN
    RETURN FALSE;
  END IF;
  IF v_booking.seeker_id = auth.uid() THEN
    RETURN FALSE;
  END IF;

  -- Direkt zugewiesene Anfrage: Der zugewiesene Helfer darf annehmen.
  IF v_booking.helper_id = auth.uid() THEN
    RETURN TRUE;
  END IF;
  IF v_booking.helper_id IS NOT NULL THEN
    RETURN FALSE;
  END IF;

  SELECT * INTO v_helper FROM public.profiles WHERE id = auth.uid();
  SELECT * INTO v_seeker FROM public.profiles WHERE id = v_booking.seeker_id;
  SELECT exact_location INTO v_request_location
  FROM public.booking_private_locations WHERE booking_id = p_booking_id;

  IF NOT (
    (
      v_helper.postal_code IS NOT NULL
      AND v_seeker.postal_code IS NOT NULL
      AND v_helper.postal_code = v_seeker.postal_code
    ) OR (
      v_helper.location IS NOT NULL
      AND v_request_location IS NOT NULL
      AND ST_DWithin(
        v_helper.location,
        v_request_location,
        v_seeker.kiez_radius_km * 1000
      )
    )
  ) THEN
    RETURN FALSE;
  END IF;

  -- Admins dürfen lokal annehmen, ohne Helper-Verifikation.
  IF public.is_admin() THEN
    RETURN TRUE;
  END IF;

  IF NOT public.is_verified_helper() THEN
    RETURN FALSE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.private_profile_addresses WHERE profile_id = auth.uid()
  ) THEN
    RETURN FALSE;
  END IF;

  -- Ohne beide Standorte lässt sich die Reisebereitschaft nicht prüfen;
  -- dann trägt die PLZ (wie bei der Sichtbarkeit).
  IF v_helper.location IS NULL OR v_request_location IS NULL THEN
    RETURN TRUE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.helper_availabilities AS availability
    WHERE availability.helper_id = v_helper.id
      AND availability.is_active
      AND v_booking.type::TEXT = ANY(availability.booking_types)
      AND ST_DWithin(
        v_helper.location,
        v_request_location,
        availability.max_distance_km * 1000
      )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.helper_can_accept_open_booking(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.helper_can_accept_open_booking(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.helper_accept_booking(p_booking_id UUID)
RETURNS public.bookings AS $$
DECLARE
  v_booking public.bookings;
  v_group_id UUID;
BEGIN
  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found'; END IF;
  IF v_booking.status <> 'requested' THEN
    RAISE EXCEPTION 'Booking must be in requested status to accept';
  END IF;
  IF v_booking.end_at IS NOT NULL AND v_booking.end_at <= NOW() THEN
    RAISE EXCEPTION 'Booking has expired';
  END IF;
  IF v_booking.seeker_id = auth.uid() THEN
    RAISE EXCEPTION 'The seeker cannot accept their own booking';
  END IF;
  IF NOT public.helper_can_accept_open_booking(p_booking_id) THEN
    RAISE EXCEPTION 'Diese Anfrage liegt außerhalb deines Nachbarschafts-Radius.';
  END IF;
  IF v_booking.helper_id IS NOT NULL AND v_booking.helper_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'This booking has already been taken';
  END IF;

  v_group_id := v_booking.booking_group_id;
  IF v_group_id IS NOT NULL THEN
    PERFORM 1 FROM public.bookings b
    WHERE b.booking_group_id = v_group_id FOR UPDATE;
    IF EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.booking_group_id = v_group_id
        AND (
          b.status <> 'requested'
          OR (b.end_at IS NOT NULL AND b.end_at <= NOW())
          OR (b.helper_id IS NOT NULL AND b.helper_id IS DISTINCT FROM auth.uid())
        )
    ) THEN
      RAISE EXCEPTION 'All pets in the request must still be available';
    END IF;
  END IF;

  UPDATE public.bookings
  SET helper_id = auth.uid(), status = 'awaiting_seeker', updated_at = NOW()
  WHERE id = p_booking_id OR (v_group_id IS NOT NULL AND booking_group_id = v_group_id);
  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  RETURN v_booking;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Neue Signatur mit Zeitmodus; der Default hält ältere App-Versionen
-- funktionsfähig, die noch keinen Zeitmodus senden.
DROP FUNCTION IF EXISTS public.seeker_update_booking_request(
  UUID, public.booking_type, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, public.currency,
  INTEGER, NUMERIC, BOOLEAN, TEXT, TEXT
);

CREATE OR REPLACE FUNCTION public.seeker_update_booking_request(
  p_booking_id UUID,
  p_type public.booking_type,
  p_start_at TIMESTAMPTZ,
  p_end_at TIMESTAMPTZ,
  p_meeting_address TEXT,
  p_currency public.currency,
  p_price_eur_cents INTEGER,
  p_price_kiez_hours NUMERIC,
  p_is_urgent BOOLEAN,
  p_care_notes TEXT,
  p_care_location TEXT,
  p_time_mode TEXT DEFAULT 'fixed'
)
RETURNS public.bookings AS $$
DECLARE
  v_booking public.bookings;
  v_group_id UUID;
BEGIN
  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  IF v_booking.seeker_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Only the seeker can edit this booking';
  END IF;

  IF v_booking.status <> 'requested' THEN
    RAISE EXCEPTION 'Booking can only be edited before helper acceptance';
  END IF;

  v_group_id := v_booking.booking_group_id;

  -- Lock and validate every row before changing any of them. This prevents a
  -- grouped request from being edited partially while a helper accepts it.
  IF v_group_id IS NOT NULL THEN
    PERFORM 1
    FROM public.bookings b
    WHERE b.booking_group_id = v_group_id
    FOR UPDATE;

    IF EXISTS (
      SELECT 1
      FROM public.bookings b
      WHERE b.booking_group_id = v_group_id
        AND (b.seeker_id IS DISTINCT FROM auth.uid() OR b.status <> 'requested')
    ) THEN
      RAISE EXCEPTION 'All pets in the request must still be editable';
    END IF;
  END IF;

  IF p_time_mode NOT IN ('fixed', 'flexible') THEN
    RAISE EXCEPTION 'Invalid booking time mode';
  END IF;

  IF p_end_at IS NULL OR p_start_at IS NULL OR p_end_at <= p_start_at THEN
    RAISE EXCEPTION 'Booking end must be after start';
  END IF;

  IF p_price_eur_cents < 0 OR p_price_kiez_hours < 0 THEN
    RAISE EXCEPTION 'Booking prices cannot be negative';
  END IF;

  IF p_currency::TEXT IN ('EUR', 'PER_VISIT')
     AND (p_price_eur_cents <= 0 OR p_price_kiez_hours <> 0) THEN
    RAISE EXCEPTION 'Euro bookings require a positive euro price';
  END IF;

  IF p_currency = 'KIEZ_HOURS'::public.currency
     AND (p_price_eur_cents <> 0 OR p_price_kiez_hours < 0) THEN
    RAISE EXCEPTION 'Kiez-Hours bookings require a Kiez-Hours price';
  END IF;

  IF p_care_location NOT IN ('at_owner_home', 'at_owner_home_live_in', 'at_helper_home') THEN
    RAISE EXCEPTION 'Invalid care location';
  END IF;

  IF p_care_notes IS NOT NULL AND char_length(p_care_notes) > 2000 THEN
    RAISE EXCEPTION 'Care notes may not exceed 2000 characters';
  END IF;

  UPDATE public.bookings
  SET type = p_type,
      time_mode = p_time_mode,
      start_at = p_start_at,
      end_at = p_end_at,
      meeting_address = NULLIF(BTRIM(p_meeting_address), ''),
      currency = p_currency,
      price_eur_cents = p_price_eur_cents,
      price_kiez_hours = p_price_kiez_hours,
      is_urgent = p_is_urgent,
      care_notes = NULLIF(BTRIM(p_care_notes), ''),
      care_location = p_care_location,
      updated_at = NOW()
  WHERE id = p_booking_id
     OR (v_group_id IS NOT NULL AND booking_group_id = v_group_id);

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id;

  RETURN v_booking;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.seeker_update_booking_request(
  UUID, public.booking_type, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, public.currency,
  INTEGER, NUMERIC, BOOLEAN, TEXT, TEXT, TEXT
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.seeker_update_booking_request(
  UUID, public.booking_type, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, public.currency,
  INTEGER, NUMERIC, BOOLEAN, TEXT, TEXT, TEXT
) TO authenticated;
