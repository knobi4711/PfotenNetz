-- Blocked times in the internal calendar, e.g. a helper's vacation.
-- A reason is optional: the note column is nullable and purely informational.

CREATE TABLE public.calendar_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  note TEXT CHECK (note IS NULL OR char_length(note) <= 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT calendar_blocks_valid_range CHECK (end_at > start_at)
);

CREATE INDEX calendar_blocks_profile_start_idx
  ON public.calendar_blocks(profile_id, start_at);

ALTER TABLE public.calendar_blocks ENABLE ROW LEVEL SECURITY;

-- Blocks belong to the user's own private calendar.
CREATE POLICY "Own calendar blocks" ON public.calendar_blocks
  FOR ALL USING (profile_id = auth.uid()) WITH CHECK (profile_id = auth.uid());

CREATE POLICY "Admin manage calendar blocks" ON public.calendar_blocks
  FOR ALL USING (is_admin());

CREATE TRIGGER update_calendar_blocks_updated_at
  BEFORE UPDATE ON public.calendar_blocks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.calendar_blocks TO authenticated;

-- Blocked times also protect the helper from new care commitments: assigning
-- a helper (direct request or accepting an open request) whose block overlaps
-- the care window is rejected. Existing bookings stay untouched when a block
-- is created later.
CREATE OR REPLACE FUNCTION public.validate_booking_helper_not_blocked()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.helper_id IS NULL OR NEW.start_at IS NULL OR NEW.end_at IS NULL THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.calendar_blocks AS blocked
    WHERE blocked.profile_id = NEW.helper_id
      AND blocked.start_at < NEW.end_at
      AND blocked.end_at > NEW.start_at
  ) THEN
    RAISE EXCEPTION 'Der gewählte Helfer hat diesen Zeitraum als nicht verfügbar blockiert.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_booking_helper_not_blocked ON public.bookings;
CREATE TRIGGER validate_booking_helper_not_blocked
  BEFORE INSERT OR UPDATE OF helper_id, start_at, end_at ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.validate_booking_helper_not_blocked();

REVOKE ALL ON FUNCTION public.validate_booking_helper_not_blocked() FROM PUBLIC;
