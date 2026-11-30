-- Nutzer:innen blockieren (Google-Play-UGC-Anforderung).
--
-- Wer jemanden blockiert, soll von dieser Person keine Nachrichten, Kontakt-
-- oder Betreuungsanfragen mehr erhalten und sie auch nicht mehr in der
-- Helfersuche sehen. Die Blockierung gilt in beide Richtungen, damit die
-- gesperrte Person nicht einfach über einen zweiten Weg weiter Kontakt aufnimmt.
-- Nach außen wird nicht offengelegt, wer wen blockiert hat.

CREATE TABLE public.user_blocks (
  blocker_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT user_blocks_no_self CHECK (blocker_id <> blocked_id)
);

CREATE INDEX user_blocks_blocked_idx
  ON public.user_blocks(blocked_id, created_at DESC);

ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;

-- Blockierungen sind privat: Niemand sieht, wen eine andere Person blockiert hat.
CREATE POLICY "Users read own blocks"
  ON public.user_blocks FOR SELECT TO authenticated
  USING (blocker_id = auth.uid());

CREATE POLICY "Users create own blocks"
  ON public.user_blocks FOR INSERT TO authenticated
  WITH CHECK (blocker_id = auth.uid() AND blocker_id <> blocked_id);

CREATE POLICY "Users delete own blocks"
  ON public.user_blocks FOR DELETE TO authenticated
  USING (blocker_id = auth.uid());

REVOKE ALL ON public.user_blocks FROM anon;
GRANT SELECT, INSERT, DELETE ON public.user_blocks TO authenticated;

-- Beantwortet nur die Ja/Nein-Frage und gibt keine Block-Beziehungen preis.
-- Der Aufrufer muss selbst Teil des Paares sein, sonst bleibt die Antwort FALSE.
CREATE OR REPLACE FUNCTION public.is_blocked_between(p_user_a UUID, p_user_b UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (p_user_a = auth.uid() OR p_user_b = auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.user_blocks
      WHERE (blocker_id = p_user_a AND blocked_id = p_user_b)
         OR (blocker_id = p_user_b AND blocked_id = p_user_a)
    );
$$;

REVOKE ALL ON FUNCTION public.is_blocked_between(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_blocked_between(UUID, UUID) TO authenticated;

-- Eigene Blockliste für die Einstellungen (Namen sind sonst durch die Profil-RLS
-- verborgen). Gibt ausschließlich die vom Aufrufer selbst blockierten Profile aus.
CREATE OR REPLACE FUNCTION public.list_blocked_users()
RETURNS TABLE (
  blocked_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  blocked_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT blocks.blocked_id, profile.display_name, profile.avatar_url, blocks.created_at
  FROM public.user_blocks AS blocks
  JOIN public.profiles AS profile ON profile.id = blocks.blocked_id
  WHERE blocks.blocker_id = auth.uid()
  ORDER BY blocks.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.list_blocked_users() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_blocked_users() TO authenticated;

-- Kontaktanfragen: keine neuen Anfragen zwischen blockierten Personen.
DROP POLICY IF EXISTS "Users can create contact requests" ON public.contact_requests;
CREATE POLICY "Users can create contact requests" ON public.contact_requests
  FOR INSERT WITH CHECK (
    requester_id = auth.uid()
    AND public.profile_accepts_contact_requests(helper_id)
    AND NOT public.is_blocked_between(auth.uid(), helper_id)
  );

-- Kennenlern-Chat: keine Nachrichten mehr, sobald eine Seite blockiert hat.
DROP POLICY IF EXISTS "Contact participants send private messages" ON public.contact_messages;
CREATE POLICY "Contact participants send private messages" ON public.contact_messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.contact_requests r
      WHERE r.id = contact_messages.contact_request_id
        AND (r.requester_id = auth.uid() OR r.helper_id = auth.uid())
        AND r.status IN ('pending', 'accepted')
        AND NOT public.is_blocked_between(
          auth.uid(),
          CASE WHEN r.requester_id = auth.uid() THEN r.helper_id ELSE r.requester_id END
        )
    )
  );

-- Betreuungs-Chat: gleiche Regel für bestätigte Betreuungen.
DROP POLICY IF EXISTS "Participants send messages" ON public.messages;
CREATE POLICY "Participants send messages" ON public.messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = messages.booking_id
      AND (b.seeker_id = auth.uid() OR b.helper_id = auth.uid())
      AND b.status IN ('confirmed', 'in_progress', 'completed')
      AND NOT public.is_blocked_between(
        auth.uid(),
        CASE WHEN b.seeker_id = auth.uid() THEN b.helper_id ELSE b.seeker_id END
      )
    )
  );

-- Neue Betreuungen mit einer blockierten Person verhindern.
DROP POLICY IF EXISTS "Seeker create booking" ON public.bookings;
CREATE POLICY "Seeker create booking" ON public.bookings
  FOR INSERT WITH CHECK (
    seeker_id = auth.uid()
    AND (helper_id IS NULL OR NOT public.is_blocked_between(auth.uid(), helper_id))
  );

-- Blockierte Helfer:innen nicht erneut als Favorit speichern.
DROP POLICY IF EXISTS "Users create own helper favorites" ON public.helper_favorites;
CREATE POLICY "Users create own helper favorites"
  ON public.helper_favorites FOR INSERT TO authenticated
  WITH CHECK (
    seeker_id = auth.uid()
    AND public.profile_accepts_contact_requests(helper_id)
    AND NOT public.is_blocked_between(auth.uid(), helper_id)
  );

-- Helfersuche blendet blockierte Personen aus (beide Richtungen).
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
    SELECT profiles.id, profiles.display_name, profiles.avatar_url, profiles.trust_level, profiles.location,
      public.haversine_distance(p_latitude, p_longitude, ST_Y(profiles.location::geometry), ST_X(profiles.location::geometry)) / 1000 AS distance_km
    FROM public.profiles AS profiles
    WHERE profiles.role IN ('helper', 'admin') AND profiles.trust_level IN ('silver', 'gold')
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
  SELECT c.id, c.display_name, c.avatar_url, c.trust_level,
    ROUND(ST_Y(c.location::geometry)::NUMERIC, 3)::DOUBLE PRECISION,
    ROUND(ST_X(c.location::geometry)::NUMERIC, 3)::DOUBLE PRECISION,
    ROUND(c.distance_km::NUMERIC, 2), COALESCE(AVG(b.rating_helper), 0)::NUMERIC,
    COUNT(b.id) FILTER (WHERE b.status = 'completed')::INT, m.available_days, m.accepted_species
  FROM candidates c JOIN matching m ON m.helper_id = c.id
  LEFT JOIN public.bookings b ON b.helper_id = c.id
  GROUP BY c.id, c.display_name, c.avatar_url, c.trust_level, c.location, c.distance_km, m.available_days, m.accepted_species
  ORDER BY c.distance_km ASC LIMIT p_limit;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.find_nearby_helpers(DOUBLE PRECISION, DOUBLE PRECISION, NUMERIC, INT, booking_type, TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_nearby_helpers(DOUBLE PRECISION, DOUBLE PRECISION, NUMERIC, INT, booking_type, TEXT, INT) TO authenticated;

-- Favoritenliste: blockierte Personen werden ausgeblendet, bleiben aber gespeichert,
-- damit die Liste nach dem Aufheben der Blockierung wieder vollständig ist.
CREATE OR REPLACE FUNCTION public.list_favorite_helpers()
RETURNS TABLE (
  helper_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  trust_level TEXT,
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
    COALESCE(availability.available_days, '{}'::INT[]),
    favorite.created_at
  FROM public.helper_favorites AS favorite
  JOIN public.profiles AS helper
    ON helper.id = favorite.helper_id
    AND helper.role IN ('helper', 'admin')
    AND helper.trust_level IN ('silver', 'gold')
  LEFT JOIN LATERAL (
    SELECT
      AVG(bookings.rating_helper)::NUMERIC AS rating,
      COUNT(bookings.id) FILTER (WHERE bookings.status = 'completed')::INT AS total_walks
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
