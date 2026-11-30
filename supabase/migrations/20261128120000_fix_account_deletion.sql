-- Kontolöschung auch für Nutzer:innen mit Betreuungen, Nachrichten und Meldungen.
--
-- `delete_own_account()` löschte bisher nur die Zeile in `auth.users`. Mehrere
-- Fremdschlüssel auf `profiles` stehen aber auf RESTRICT (Betreuungen als
-- Suchende:r, Nachrichten, Gefahren-/Vermisstmeldungen, Community-Events) und
-- blockierten die Kaskade. Für echte Konten schlug die Löschung deshalb fehl.
--
-- Die Funktion entfernt jetzt zuerst die blockierenden, personenbezogenen
-- Inhalte und löst reine Verweise (z. B. `cancelled_by`) auf. Danach läuft die
-- Kaskade über `auth.users → profiles` wie vorgesehen.

CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Chat-Inhalte (RESTRICT auf profiles).
  DELETE FROM public.messages WHERE sender_id = v_user_id;
  DELETE FROM public.contact_messages WHERE sender_id = v_user_id;

  -- Eigene Betreuungswünsche (RESTRICT auf seeker_id). Als Helfer:in bleibt die
  -- Betreuung erhalten; helper_id wird durch ON DELETE SET NULL geleert.
  DELETE FROM public.bookings WHERE seeker_id = v_user_id;
  UPDATE public.bookings SET cancelled_by = NULL WHERE cancelled_by = v_user_id;

  -- Eigene Gefahren- und Vermisstmeldungen (RESTRICT auf reporter_id).
  DELETE FROM public.hazard_sightings WHERE reporter_id = v_user_id;
  UPDATE public.hazard_sightings SET verified_by = NULL WHERE verified_by = v_user_id;
  DELETE FROM public.hazards WHERE reporter_id = v_user_id;
  UPDATE public.hazards SET resolved_by = NULL WHERE resolved_by = v_user_id;
  DELETE FROM public.missing_pets WHERE reporter_id = v_user_id;

  -- Eigene Community-Events (RESTRICT auf organizer_id).
  DELETE FROM public.community_events WHERE organizer_id = v_user_id;

  -- Kaskade: auth.users → profiles → Tiere, Favoriten, Verfügbarkeiten,
  -- Benachrichtigungen, Zeitkonto, Blockierungen usw.
  DELETE FROM auth.users WHERE id = v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_own_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_own_account() TO authenticated;
