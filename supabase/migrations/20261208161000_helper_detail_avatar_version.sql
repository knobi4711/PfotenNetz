-- Helferprofil liefert die Versionsmarke des Profilfotos mit.
--
-- Ohne sie verwendet die signierte URL fuer fremde Profilbilder immer denselben
-- Pfad; nach einem Foto-Wechsel saehe die Helfersuche-Karte weiter das alte,
-- gecachte Bild. Mit `avatar_updated_at` aendert sich die URL je Upload.

DROP FUNCTION IF EXISTS public.get_helper_detail(uuid);

CREATE FUNCTION public.get_helper_detail(p_helper_id uuid)
 RETURNS TABLE(helper_id uuid, display_name text, avatar_url text, avatar_updated_at timestamptz, trust_level text, verified_via text, latitude double precision, longitude double precision, distance_km numeric, rating numeric, total_walks integer, available_days integer[], slots jsonb, vouch_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_lat DOUBLE PRECISION;
  v_lon DOUBLE PRECISION;
  v_has_location BOOLEAN := FALSE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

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
    helper.avatar_updated_at,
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
$function$;

REVOKE ALL ON FUNCTION public.get_helper_detail(uuid) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_helper_detail(uuid) TO authenticated, service_role;
