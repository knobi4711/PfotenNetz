-- PfotenNetz Migration: Favoriten für Helfer:innen
--
-- Wer schon einmal mit einer Helferin oder einem Helfer zusammengearbeitet hat,
-- soll die Person schnell wiederfinden können. Die Favoriten hängen am eigenen
-- Konto (nicht am Gerät), damit sie auf App und Web identisch sind.
--
-- Die Liste ist unabhängig von der aktuellen Helfersuche: Favoriten bleiben
-- sichtbar, auch wenn die Person gerade außerhalb des Suchradius liegt oder
-- keine aktive Verfügbarkeit hinterlegt hat. Nur die Entfernung entfällt, wenn
-- für das eigene Profil kein Standort gespeichert ist.

CREATE TABLE public.helper_favorites (
  seeker_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  helper_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (seeker_id, helper_id),
  CONSTRAINT helper_favorites_no_self CHECK (seeker_id <> helper_id)
);

CREATE INDEX helper_favorites_seeker_idx
  ON public.helper_favorites(seeker_id, created_at DESC);
CREATE INDEX helper_favorites_helper_idx
  ON public.helper_favorites(helper_id);

ALTER TABLE public.helper_favorites ENABLE ROW LEVEL SECURITY;

-- Favoriten sind privat: Jede Person sieht und ändert ausschließlich die
-- eigenen Einträge. Neue Favoriten dürfen nur auf verifizierte Helfer:innen
-- (bzw. helfende Admins) zeigen. Die Prüfung läuft über die bestehende
-- SECURITY-DEFINER-Funktion, weil die Profil-RLS fremde Zeilen für den
-- Aufrufer verbirgt und ein direktes EXISTS sonst immer falsch wäre.
CREATE POLICY "Users read own helper favorites"
  ON public.helper_favorites FOR SELECT TO authenticated
  USING (seeker_id = auth.uid());

CREATE POLICY "Users create own helper favorites"
  ON public.helper_favorites FOR INSERT TO authenticated
  WITH CHECK (
    seeker_id = auth.uid()
    AND public.profile_accepts_contact_requests(helper_id)
  );

CREATE POLICY "Users delete own helper favorites"
  ON public.helper_favorites FOR DELETE TO authenticated
  USING (seeker_id = auth.uid());

REVOKE ALL ON public.helper_favorites FROM anon;
GRANT SELECT, INSERT, DELETE ON public.helper_favorites TO authenticated;

-- Liefert die Favoriten mit denselben öffentlichen Angaben wie die
-- Helfersuche. Die Koordinaten sind wie dort auf drei Nachkommastellen
-- gerundet; die genaue Position wird nie ausgegeben.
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

  -- Der eigene Standort ist optional: Ohne Zuhause bleibt die Entfernung leer.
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
  ORDER BY favorite.created_at DESC;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.list_favorite_helpers() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_favorite_helpers() TO authenticated;
