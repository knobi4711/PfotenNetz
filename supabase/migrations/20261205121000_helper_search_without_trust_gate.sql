-- Helfen ohne Prüfung: Rolle und Suche entkoppeln.
--
-- Vorher war `trust_level IN ('silver','gold')` in fast jeder Helfersuche-,
-- Kontakt- und Anfrage-Funktion ein hartes Tor zusätzlich zu `role`. Mit
-- Migration 20261205120000 ist `trust_level` nur noch ein Badge; alle diese
-- Prüfungen fallen weg. Was bleibt:
--
--   * Sichtbar ist, wer `role IN ('helper','admin')` hat, einen Standort
--     hinterlegt und ein aktives, passendes Verfügbarkeitsfenster pflegt.
--   * Verifizierte erscheinen in der Suche zuerst (`verified_via` sortiert vor
--     Entfernung). Das Badge ist damit sichtbar etwas wert, aber kein Tor.
--   * Die Funktionen bekommen zusätzlich `verified_via` zurück, damit die
--     Oberfläche ehrlich zwischen „Identität geprüft" und „Community"
--     unterscheiden kann.

-- ---------------------------------------------------------------------------
-- 1. Helfer:in werden und aufhören (eigene Rolle, serverseitig)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enable_helper_mode()
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil nicht gefunden' USING ERRCODE = 'P0002';
  END IF;

  IF v_profile.role = 'admin' THEN
    RETURN v_profile;
  END IF;
  IF v_profile.role = 'helper' THEN
    RETURN v_profile;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.private_profile_addresses WHERE profile_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Für das Helfen musst du zuerst deine private Wohnadresse im Profil hinterlegen.'
      USING ERRCODE = '23514';
  END IF;

  UPDATE public.profiles
  SET role = 'helper', updated_at = NOW()
  WHERE id = auth.uid()
  RETURNING * INTO v_profile;

  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.enable_helper_mode() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enable_helper_mode() TO authenticated;

-- Aufhören ohne Konto-Verlust. Eine erteilte Verifizierung bleibt bestehen,
-- weil sie an die Person gebunden ist, nicht an die Rolle.
CREATE OR REPLACE FUNCTION public.disable_helper_mode()
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil nicht gefunden' USING ERRCODE = 'P0002';
  END IF;

  IF v_profile.role = 'admin' OR v_profile.role = 'user' THEN
    RETURN v_profile;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.helper_id = auth.uid()
      AND b.status IN ('requested', 'awaiting_seeker', 'confirmed', 'in_progress')
  ) THEN
    RAISE EXCEPTION 'Du hast noch offene oder laufende Betreuungen. Schließe sie ab, bevor du aufhörst.'
      USING ERRCODE = '23514';
  END IF;

  UPDATE public.profiles
  SET role = 'user', updated_at = NOW()
  WHERE id = auth.uid()
  RETURNING * INTO v_profile;

  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.disable_helper_mode() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.disable_helper_mode() TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. Sichtbarkeit beim Helfen: Suche
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.find_nearby_helpers(
  p_latitude DOUBLE PRECISION,
  p_longitude DOUBLE PRECISION,
  p_radius_km NUMERIC DEFAULT 1.5,
  p_limit INT DEFAULT 20,
  p_booking_type booking_type DEFAULT NULL,
  p_pet_species TEXT DEFAULT NULL,
  p_day_of_week INT DEFAULT NULL
) RETURNS TABLE (
  helper_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  trust_level TEXT,
  verified_via TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  distance_km NUMERIC,
  rating NUMERIC,
  total_walks INT,
  available_days INT[],
  accepted_species TEXT[]
) AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_latitude NOT BETWEEN -90 AND 90 OR p_longitude NOT BETWEEN -180 AND 180 THEN RAISE EXCEPTION 'Invalid coordinates'; END IF;
  IF p_radius_km NOT BETWEEN 0.5 AND 50 THEN RAISE EXCEPTION 'Radius must be between 0.5 and 50 km'; END IF;
  IF p_limit NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'Limit must be between 1 and 50'; END IF;
  IF p_day_of_week IS NOT NULL AND p_day_of_week NOT BETWEEN 0 AND 6 THEN RAISE EXCEPTION 'Invalid weekday'; END IF;
  IF p_pet_species IS NOT NULL AND p_pet_species NOT IN ('dog', 'cat', 'rabbit', 'guinea_pig', 'bird', 'horse', 'amphibian', 'fish', 'other') THEN RAISE EXCEPTION 'Invalid pet species'; END IF;

  RETURN QUERY
  WITH candidates AS (
    SELECT profiles.id, profiles.display_name, profiles.avatar_url, profiles.trust_level, profiles.verified_via, profiles.location,
      public.haversine_distance(p_latitude, p_longitude, ST_Y(profiles.location::geometry), ST_X(profiles.location::geometry)) / 1000 AS distance_km
    FROM public.profiles AS profiles
    WHERE profiles.role IN ('helper', 'admin')
      AND profiles.location IS NOT NULL AND profiles.id <> auth.uid()
      AND NOT public.is_blocked_between(auth.uid(), profiles.id)
      AND ST_DWithin(profiles.location, ST_SetSRID(ST_MakePoint(p_longitude, p_latitude), 4326)::geography, p_radius_km * 1000)
  ), matching AS (
    SELECT h.id AS helper_id,
      ARRAY_AGG(DISTINCT a.day_of_week ORDER BY a.day_of_week) AS available_days,
      ARRAY(SELECT DISTINCT species FROM public.helper_availabilities a2, unnest(a2.pet_species) species WHERE a2.helper_id = h.id AND a2.is_active) AS accepted_species
    FROM candidates h
    JOIN public.helper_availabilities a ON a.helper_id = h.id AND a.is_active AND a.max_distance_km >= h.distance_km
      AND (p_booking_type IS NULL OR p_booking_type::TEXT = ANY(a.booking_types))
      AND (
        p_pet_species IS NULL
        OR p_pet_species = ANY(a.pet_species)
        OR (p_pet_species IN ('rabbit', 'guinea_pig') AND 'other' = ANY(a.pet_species))
      )
      AND (p_day_of_week IS NULL OR a.day_of_week = p_day_of_week)
    GROUP BY h.id
  )
  SELECT c.id, c.display_name, c.avatar_url, c.trust_level, c.verified_via,
    ROUND(ST_Y(c.location::geometry)::NUMERIC, 3)::DOUBLE PRECISION,
    ROUND(ST_X(c.location::geometry)::NUMERIC, 3)::DOUBLE PRECISION,
    ROUND(c.distance_km::NUMERIC, 2), COALESCE(AVG(b.rating_helper), 0)::NUMERIC,
    COUNT(b.id) FILTER (WHERE b.status = 'completed')::INTEGER, m.available_days, m.accepted_species
  FROM candidates c JOIN matching m ON m.helper_id = c.id
  LEFT JOIN public.bookings b ON b.helper_id = c.id
  GROUP BY c.id, c.display_name, c.avatar_url, c.trust_level, c.verified_via, c.location, c.distance_km, m.available_days, m.accepted_species
  ORDER BY (c.verified_via IS NOT NULL) DESC, c.distance_km ASC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.find_nearby_helpers(DOUBLE PRECISION, DOUBLE PRECISION, NUMERIC, INT, booking_type, TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_nearby_helpers(DOUBLE PRECISION, DOUBLE PRECISION, NUMERIC, INT, booking_type, TEXT, INT) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Detailseite
-- ---------------------------------------------------------------------------
-- Die Rückgabespalten ändern sich (verified_via, vouch_count). PostgreSQL
-- lehnt CREATE OR REPLACE dafür ab, daher wird das Objekt zuerst ersetzt.
DROP FUNCTION IF EXISTS public.get_helper_detail(UUID);
DROP FUNCTION IF EXISTS public.list_favorite_helpers();

CREATE OR REPLACE FUNCTION public.get_helper_detail(
  p_helper_id UUID
) RETURNS TABLE (
  helper_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  trust_level TEXT,
  verified_via TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  distance_km NUMERIC,
  rating NUMERIC,
  total_walks INT,
  available_days INT[],
  slots JSONB,
  vouch_count INT
) AS $$
DECLARE
  v_lat DOUBLE PRECISION;
  v_lon DOUBLE PRECISION;
  v_has_location BOOLEAN := FALSE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Seeker location is optional: distance is NULL when the caller has none.
  SELECT ST_Y(location::geometry), ST_X(location::geometry)
    INTO v_lat, v_lon
    FROM public.profiles WHERE id = auth.uid();

  IF v_lat IS NOT NULL AND v_lon IS NOT NULL THEN
    v_has_location := TRUE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = p_helper_id AND p.role IN ('helper', 'admin')
  ) THEN
    RAISE EXCEPTION 'Helper not found';
  END IF;

  IF public.is_blocked_between(auth.uid(), p_helper_id) THEN
    RAISE EXCEPTION 'Helper not found';
  END IF;

  RETURN QUERY
  SELECT
    helper.id,
    helper.display_name,
    helper.avatar_url,
    helper.trust_level,
    helper.verified_via,
    ROUND(ST_Y(helper.location::geometry)::NUMERIC, 3)::DOUBLE PRECISION,
    ROUND(ST_X(helper.location::geometry)::NUMERIC, 3)::DOUBLE PRECISION,
    CASE
      WHEN v_has_location AND helper.location IS NOT NULL THEN ROUND(
        public.haversine_distance(
          v_lat, v_lon,
          ST_Y(helper.location::geometry),
          ST_X(helper.location::geometry)
        )::NUMERIC / 1000, 2
      )
      ELSE NULL
    END,
    COALESCE(ratings.rating, 0),
    COALESCE(ratings.total_walks, 0),
    COALESCE(availability.available_days, '{}'::INTEGER[]),
    COALESCE(availability.slots, '[]'::JSONB),
    COALESCE(vouches.vouch_count, 0)
  FROM public.profiles AS helper
  LEFT JOIN LATERAL (
    SELECT
      AVG(bookings.rating_helper)::NUMERIC AS rating,
      COUNT(bookings.id) FILTER (WHERE bookings.status = 'completed')::INTEGER AS total_walks
    FROM public.bookings AS bookings
    WHERE bookings.helper_id = helper.id
  ) AS ratings ON TRUE
  LEFT JOIN LATERAL (
    SELECT
      ARRAY_AGG(DISTINCT slots.day_of_week ORDER BY slots.day_of_week) AS available_days,
      JSONB_AGG(
        JSONB_BUILD_OBJECT(
          'day_of_week', slots.day_of_week,
          'start_time', slots.start_time::TEXT,
          'end_time', slots.end_time::TEXT,
          'booking_types', slots.booking_types,
          'max_distance_km', slots.max_distance_km
        )
        ORDER BY slots.day_of_week, slots.start_time
      ) AS slots
    FROM public.helper_availabilities AS slots
    WHERE slots.helper_id = helper.id
      AND slots.is_active
  ) AS availability ON TRUE
  LEFT JOIN LATERAL (
    SELECT COUNT(*)::INTEGER AS vouch_count
    FROM public.helper_vouches AS v
    WHERE v.vouchee_id = helper.id AND v.revoked_at IS NULL
  ) AS vouches ON TRUE
  WHERE helper.id = p_helper_id
  LIMIT 1;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.get_helper_detail(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_helper_detail(UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Kennzahl „Helfer:innen in der Nähe"
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.nearby_helper_count()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN me.location IS NULL THEN NULL
    ELSE (
      SELECT COUNT(DISTINCT helper.id)::bigint
      FROM public.profiles AS helper
      JOIN public.helper_availabilities AS availability
        ON availability.helper_id = helper.id
       AND availability.is_active
      WHERE helper.id <> me.id
        AND helper.role IN ('helper', 'admin')
        AND helper.location IS NOT NULL
        AND public.haversine_distance(
              ST_Y(me.location::geometry),
              ST_X(me.location::geometry),
              ST_Y(helper.location::geometry),
              ST_X(helper.location::geometry)
            ) / 1000 <= availability.max_distance_km
    )
  END
  FROM public.profiles AS me
  WHERE me.id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.nearby_helper_count() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.nearby_helper_count() TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Favoriten
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_favorite_helpers()
RETURNS TABLE (
  helper_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  trust_level TEXT,
  verified_via TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  distance_km NUMERIC,
  rating NUMERIC,
  total_walks INT,
  available_days INT[],
  favorited_at TIMESTAMPTZ
) AS $$
DECLARE
  v_lat DOUBLE PRECISION;
  v_lon DOUBLE PRECISION;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT ST_Y(location::geometry), ST_X(location::geometry)
    INTO v_lat, v_lon
    FROM public.profiles
    WHERE id = auth.uid();

  RETURN QUERY
  SELECT
    helper.id,
    helper.display_name,
    helper.avatar_url,
    helper.trust_level,
    helper.verified_via,
    ROUND(ST_Y(helper.location::geometry)::NUMERIC, 3)::DOUBLE PRECISION,
    ROUND(ST_X(helper.location::geometry)::NUMERIC, 3)::DOUBLE PRECISION,
    CASE
      WHEN v_lat IS NOT NULL AND v_lon IS NOT NULL AND helper.location IS NOT NULL THEN
        ROUND(
          public.haversine_distance(
            v_lat, v_lon,
            ST_Y(helper.location::geometry),
            ST_X(helper.location::geometry)
          )::NUMERIC / 1000, 2
        )
      ELSE NULL
    END,
    COALESCE(ratings.rating, 0),
    COALESCE(ratings.total_walks, 0),
    COALESCE(availability.available_days, '{}'::INTEGER[]),
    favorite.created_at
  FROM public.helper_favorites AS favorite
  JOIN public.profiles AS helper
    ON helper.id = favorite.helper_id
    AND helper.role IN ('helper', 'admin')
  LEFT JOIN LATERAL (
    SELECT
      AVG(bookings.rating_helper)::NUMERIC AS rating,
      COUNT(bookings.id) FILTER (WHERE bookings.status = 'completed')::INTEGER AS total_walks
    FROM public.bookings AS bookings
    WHERE bookings.helper_id = helper.id
  ) AS ratings ON TRUE
  LEFT JOIN LATERAL (
    SELECT ARRAY_AGG(DISTINCT slots.day_of_week ORDER BY slots.day_of_week) AS available_days
    FROM public.helper_availabilities AS slots
    WHERE slots.helper_id = helper.id
      AND slots.is_active
  ) AS availability ON TRUE
  WHERE favorite.seeker_id = auth.uid()
    AND NOT public.is_blocked_between(auth.uid(), helper.id)
  ORDER BY favorite.created_at DESC;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.list_favorite_helpers() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_favorite_helpers() TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. Kontaktanfragen
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.profile_accepts_contact_requests(p_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_profile_id
      AND role IN ('helper', 'admin')
  );
$$;

REVOKE ALL ON FUNCTION public.profile_accepts_contact_requests(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.profile_accepts_contact_requests(UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 7. Offene Betreuungsanfragen
-- ---------------------------------------------------------------------------
-- `is_verified_helper()` bleibt als Name erhalten (viele Policies und
-- Funktionen rufen es auf), bedeutet aber jetzt „darf helfen".
CREATE OR REPLACE FUNCTION public.is_verified_helper()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('helper', 'admin')
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_verified_helper() TO authenticated;

-- Ein unzuverlässiger Helfer darf trotzdem nicht die exakte Adresse und
-- Telefonnummer der suchenden Person abrufen: bei diesen Daten trägt allein
-- die Identitätsprüfung. Wer sie in der Liste sieht, sieht nur Zeitraum,
-- Betreuungsart und Entfernung.
CREATE OR REPLACE FUNCTION public.can_view_booking_private_location(p_booking_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.bookings b
    WHERE b.id = p_booking_id
      AND (
        b.seeker_id = auth.uid()
        OR public.is_admin()
        OR (
          b.helper_id = auth.uid()
          AND b.status IN ('confirmed', 'in_progress', 'completed')
          AND EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.verified_via IS NOT NULL
          )
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_view_booking_private_location(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_booking_private_location(UUID) TO authenticated;

DROP POLICY IF EXISTS "Booking location visible to owner or confirmed helper"
  ON public.booking_private_locations;
DROP POLICY IF EXISTS "Booking location visible to owner or verified confirmed helper"
  ON public.booking_private_locations;

CREATE POLICY "Booking location visible to owner or verified confirmed helper"
  ON public.booking_private_locations FOR SELECT TO authenticated
  USING (public.can_view_booking_private_location(booking_id));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS share_phone_with_unverified_helpers BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN public.profiles.share_phone_with_unverified_helpers IS
  'Bei false sehen Helfer:innen ohne Identitätsprüfung die Telefonnummer nicht. Gilt beim direkten Kontakt nach bestätigter Betreuung; steht aktuell auf true, weil die Nummer heute nur nach Zustimmung geteilt wird.';

-- Neue Tabellen brauchen explizite Data-API-Rechte; RLS begrenzt die Sicht.
GRANT SELECT ON public.booking_private_locations TO authenticated;
