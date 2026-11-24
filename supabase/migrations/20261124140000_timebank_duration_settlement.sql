-- PfotenNetz Migration: Abrechnung nach tatsächlicher Betreuungsdauer
--
-- Bisher buchte helper_complete_booking() exakt den eingetragenen
-- price_kiez_hours-Wert. Für Nachbarschafts-Stunden ist dieser Wert aber nur
-- ein Richtwert: Abgerechnet wird die tatsächliche Betreuungsdauer, gerundet
-- auf 5-Minuten-Schritte.
--
-- Regeln dieser Migration:
--   1. Dauerquelle: Summe der Tracking-Sitzungen des Antrags. Bei
--      Mehrtier-Anträgen zählt die längste Buchung, damit parallele Sessions
--      nicht doppelt gebucht werden.
--   2. Ohne Tracking (oder Live-in, wo die Dauer in Tagen gemessen wird) gilt
--      weiterhin der Richtwert price_kiez_hours.
--   3. Rundung: auf den nächsten 5-Minuten-Schritt, mindestens 5 Minuten.
--   4. Der Ledger bleibt bei NUMERIC(x,2). 5 Minuten werden daher als 0,08 h
--      gespeichert; die tatsächlich gebuchten Minuten stehen zusätzlich in
--      metadata.billed_minutes.
--   5. price_kiez_hours = 0 bleibt "Gefallen ohne Abrechnung".

CREATE OR REPLACE FUNCTION public.booking_billable_minutes(p_booking_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings;
  v_seconds NUMERIC;
  v_minutes INTEGER;
BEGIN
  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  -- Live-in care spans whole days; settling the elapsed time as hours would
  -- not match the timebank idea, so the guideline value stays the basis.
  IF v_booking.care_location = 'at_owner_home_live_in' THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(MAX(per_booking.seconds), 0)
    INTO v_seconds
  FROM (
    SELECT b.id,
           COALESCE(SUM(GREATEST(
             ts.total_duration_seconds,
             CASE
               WHEN ts.ended_at IS NULL THEN 0
               ELSE EXTRACT(EPOCH FROM (ts.ended_at - ts.started_at))::INTEGER
             END
           )), 0) AS seconds
    FROM public.bookings b
    LEFT JOIN public.tracking_sessions ts ON ts.booking_id = b.id
    WHERE b.id = p_booking_id
       OR (v_booking.booking_group_id IS NOT NULL
           AND b.booking_group_id = v_booking.booking_group_id)
    GROUP BY b.id
  ) AS per_booking;

  IF v_seconds IS NULL OR v_seconds <= 0 THEN
    RETURN NULL;
  END IF;

  -- Round to the nearest five-minute step, at least five minutes.
  v_minutes := GREATEST(5, (ROUND(v_seconds / 300.0) * 5)::INTEGER);
  RETURN v_minutes;
END;
$$;

COMMENT ON FUNCTION public.booking_billable_minutes(UUID) IS
  'Tracked care minutes of a request in five-minute steps. NULL means the guideline price applies.';

-- Internal helper: only helper_complete_booking() may call it.
REVOKE EXECUTE ON FUNCTION public.booking_billable_minutes(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.booking_billable_minutes(UUID) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.booking_billable_minutes(UUID) FROM anon;

CREATE OR REPLACE FUNCTION public.helper_complete_booking(p_booking_id UUID)
RETURNS public.bookings AS $$
DECLARE
  v_booking public.bookings;
  v_item public.bookings;
  v_group_id UUID;
  v_minutes INTEGER;
  v_hours NUMERIC(6,2);
  v_source TEXT;
  v_metadata JSONB;
BEGIN
  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found'; END IF;
  IF v_booking.helper_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Only the helper can complete this booking';
  END IF;
  IF v_booking.status <> 'in_progress' THEN
    RAISE EXCEPTION 'Booking must be in_progress to complete';
  END IF;

  v_group_id := v_booking.booking_group_id;
  IF v_group_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.booking_group_id = v_group_id
      AND (b.helper_id IS DISTINCT FROM auth.uid() OR b.status <> 'in_progress')
  ) THEN
    RAISE EXCEPTION 'All pets in the request must be in progress before completion';
  END IF;

  FOR v_item IN
    SELECT * FROM public.bookings
    WHERE id = p_booking_id OR (v_group_id IS NOT NULL AND booking_group_id = v_group_id)
    ORDER BY booking_group_position, created_at, id
    FOR UPDATE
  LOOP
    IF (v_group_id IS NULL OR v_item.booking_group_position = 0)
      AND v_item.currency = 'KIEZ_HOURS'::public.currency
      AND v_item.price_kiez_hours > 0 THEN

      v_minutes := public.booking_billable_minutes(v_item.id);

      IF v_minutes IS NULL THEN
        -- No tracking (or live-in): the entered value is the final amount.
        v_hours := v_item.price_kiez_hours;
        v_source := 'guideline';
      ELSE
        v_hours := ROUND(v_minutes / 60.0, 2);
        v_source := 'tracked';
      END IF;

      IF v_hours > 0 THEN
        v_metadata := jsonb_build_object(
          'booking_id', v_item.id,
          'booking_number', v_item.booking_number,
          'billed_minutes', ROUND(v_hours * 60)::INTEGER,
          'duration_source', v_source,
          'guideline_hours', v_item.price_kiez_hours
        );

        PERFORM public.timebank_adjust(
          v_item.helper_id, v_hours, 'earned', 'booking_earned',
          v_item.id, 'Kiez-Hours earned for booking ' || v_item.booking_number,
          v_metadata
        );
        PERFORM public.timebank_adjust(
          v_item.seeker_id, -v_hours, 'spent', 'booking_spent',
          v_item.id, 'Kiez-Hours spent for booking ' || v_item.booking_number,
          v_metadata
        );

        UPDATE public.bookings
        SET status = 'completed', timebank_credits_earned = v_hours,
            timebank_credits_spent = v_hours, updated_at = NOW()
        WHERE id = v_item.id;
      ELSE
        UPDATE public.bookings SET status = 'completed', updated_at = NOW() WHERE id = v_item.id;
      END IF;
    ELSE
      UPDATE public.bookings SET status = 'completed', updated_at = NOW() WHERE id = v_item.id;
    END IF;
  END LOOP;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  RETURN v_booking;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.helper_complete_booking(UUID) TO authenticated;
