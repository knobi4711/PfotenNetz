-- Add "Streicheln & Spielen" as a bookable care type.
ALTER TYPE public.booking_type ADD VALUE IF NOT EXISTS 'play';

-- Allow the new value in helper availabilities. It is valid for every species,
-- so no additional species constraint is needed (unlike walk/ride).
CREATE OR REPLACE FUNCTION public.validate_helper_availability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_type TEXT;
BEGIN
  IF NEW.day_of_week IS NULL OR NEW.day_of_week < 0 OR NEW.day_of_week > 6 THEN
    RAISE EXCEPTION 'day_of_week must be between 0 and 6';
  END IF;
  IF NEW.end_time IS NULL OR NEW.start_time IS NULL OR NEW.end_time <= NEW.start_time THEN
    RAISE EXCEPTION 'end_time must be after start_time';
  END IF;
  IF NEW.max_distance_km IS NULL OR NEW.max_distance_km <= 0 OR NEW.max_distance_km > 50 THEN
    RAISE EXCEPTION 'max_distance_km must be between 0 and 50';
  END IF;
  IF NEW.booking_types IS NULL THEN
    NEW.booking_types := '{}';
  END IF;
  FOREACH v_type IN ARRAY NEW.booking_types LOOP
    IF v_type NOT IN ('walk', 'feeding', 'play', 'vacation', 'daycare', 'ride') THEN
      RAISE EXCEPTION 'Invalid booking type: %', v_type;
    END IF;
  END LOOP;
  IF 'walk' = ANY(NEW.booking_types) AND NOT ('dog' = ANY(NEW.pet_species)) THEN
    RAISE EXCEPTION 'Walking availability requires dog species';
  END IF;
  IF 'ride' = ANY(NEW.booking_types) AND NOT ('horse' = ANY(NEW.pet_species)) THEN
    RAISE EXCEPTION 'Riding availability requires horse species';
  END IF;
  RETURN NEW;
END;
$$;
