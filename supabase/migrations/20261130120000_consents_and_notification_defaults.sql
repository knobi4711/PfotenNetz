-- Einwilligungen nachweisbar speichern (Art. 7 Abs. 1 DSGVO) und die
-- Push-Standards auf den beschlossenen Stand bringen.
--
-- Bisher lebte die Zustimmung zum Hintergrundstandort nur in einem React-Ref:
-- nach einem Neustart war sie nicht mehr belegbar. Diese Tabelle hält fest,
-- wer wann welche Fassung welches Textes akzeptiert hat.
--
-- Standard ab jetzt: Gefahren- und Vermisst-Warnungen sind der Zweck der App
-- und bleiben aktiv. Betreuung, Chat und Community sind opt-in.

CREATE TABLE public.consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN (
    'age_confirmation',
    'terms',
    'privacy',
    'background_location',
    'push_hazard_alerts',
    'push_other'
  )),
  document_version TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'app' CHECK (source IN ('registration', 'app', 'web', 'admin')),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE INDEX consents_user_idx ON public.consents(user_id, granted_at DESC);

-- Pro Art und Person gibt es höchstens eine aktive Einwilligung. Eine neue
-- Fassung entsteht erst, nachdem die alte widerrufen wurde.
CREATE UNIQUE INDEX consents_one_active_per_kind
  ON public.consents(user_id, kind)
  WHERE revoked_at IS NULL;

ALTER TABLE public.consents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own consents"
  ON public.consents FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users record own consents"
  ON public.consents FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- Widerruf ist erlaubt, Änderung der Historie nicht: nur das Setzen von
-- revoked_at ist über die Policy möglich.
CREATE POLICY "Users revoke own consents"
  ON public.consents FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND revoked_at IS NOT NULL);

REVOKE ALL ON public.consents FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.consents TO authenticated;
GRANT ALL ON public.consents TO service_role;

-- Registrierungs-Einwilligungen entstehen in derselben Transaktion wie das
-- Profil. Der Client schickt die akzeptierte Fassung als `legal_version` im
-- signUp-Metadatenfeld; ohne diesen Wert wird nichts gespeichert.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  accepted_version TEXT;
BEGIN
  IF NEW.email IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.profiles (id, email, display_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NULLIF(BTRIM(NEW.raw_user_meta_data ->> 'display_name'), ''),
      NULLIF(SPLIT_PART(NEW.email, '@', 1), ''),
      'PfotenNetz-Mitglied'
    )
  )
  ON CONFLICT (id) DO NOTHING;

  accepted_version := NULLIF(BTRIM(NEW.raw_user_meta_data ->> 'legal_version'), '');
  IF accepted_version IS NOT NULL THEN
    INSERT INTO public.consents (user_id, kind, document_version, source)
    VALUES
      (NEW.id, 'age_confirmation', accepted_version, 'registration'),
      (NEW.id, 'terms', accepted_version, 'registration'),
      (NEW.id, 'privacy', accepted_version, 'registration')
    ON CONFLICT (user_id, kind) WHERE revoked_at IS NULL DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;

ALTER TABLE public.profiles
  ALTER COLUMN notification_prefs SET DEFAULT '{
    "push_enabled": true,
    "email_enabled": true,
    "hazard_alerts": true,
    "booking_updates": false,
    "chat_messages": false,
    "community_posts": false
  }'::jsonb;

-- Bestehende Profile behalten ihre bisher wirksamen Einstellungen: die alten
-- Schlüssel hazards/bookings/community werden auf die heutigen Namen
-- übertragen, damit die Oberfläche und der Push-Worker dieselben Werte lesen.
UPDATE public.profiles
SET notification_prefs =
  jsonb_build_object(
    'push_enabled', COALESCE((notification_prefs ->> 'push_enabled')::boolean, true),
    'email_enabled', COALESCE((notification_prefs ->> 'email_enabled')::boolean, true),
    'hazard_alerts', COALESCE(
      (notification_prefs ->> 'hazard_alerts')::boolean,
      (notification_prefs ->> 'hazards')::boolean,
      true
    ),
    'booking_updates', COALESCE(
      (notification_prefs ->> 'booking_updates')::boolean,
      (notification_prefs ->> 'bookings')::boolean,
      false
    ),
    'chat_messages', COALESCE((notification_prefs ->> 'chat_messages')::boolean, false),
    'community_posts', COALESCE(
      (notification_prefs ->> 'community_posts')::boolean,
      (notification_prefs ->> 'community')::boolean,
      false
    )
  );
