-- Helfer:innen müssen nicht mehr verifiziert sein, um helfen zu dürfen.
--
-- Bisher hat erst die Admin-Freigabe von Ausweis und Haftpflicht
-- `role = 'helper'` gesetzt — und dieselbe Freigabe hat `trust_level = 'silver'`
-- vergeben. Diese eine Stufe war gleichzeitig Rolle und Badge, weshalb die
-- Helfersuche faktisch eine Prüfung vor der ersten Hilfe erzwang.
--
-- Ab jetzt gilt:
--   * `role IN ('helper', 'admin')`  = Person kann helfen
--   * `trust_level = 'silver'`       = echter Zusatz, kein Eintrittsticket
--
-- Der neue `profiles.verified_via`-Wert macht das Badge ehrlich:
-- `identity`  – Ausweis + Haftpflicht durch die Administration geprüft
--   `community` – von zwei Helfer:innen bestätigt (Web-of-Trust)
--   NULL        – nicht verifiziert
--
-- Außerdem wird ein Loch in `profiles` geschlossen: die Rolle war zwar durch
-- `protect_profile_security_fields()` geschützt, der Anzeigename nicht. Wer
-- ungeprüft erscheint, darf sich nicht als beliebige andere Person ausgeben.

-- ---------------------------------------------------------------------------
-- 1. Herkunft der Verifizierung
-- ---------------------------------------------------------------------------
-- Aufräumreste aus der Entwicklungsdiagnose dieses Tages (nur vorhanden, wenn
-- dort getestet wurde; die Anweisung ist hier idempotent).
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS zz_probe5_chk;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS verified_via TEXT;

UPDATE public.profiles
SET verified_via = 'identity'
WHERE trust_level = 'silver' AND verified_via IS NULL;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_verified_via_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_verified_via_check CHECK (
    (trust_level = 'basic' AND verified_via IS NULL)
    OR (trust_level = 'silver' AND verified_via IN ('identity', 'community'))
  );

COMMENT ON COLUMN public.profiles.verified_via IS
  'Wie die Verifizierung entstand: identity = Ausweis/Haftpflicht durch Admins, community = Web-of-Trust. NULL = nicht verifiziert.';

-- Die konsistente Kombination wird auch bei späteren Updates erzwungen.
-- Der Trigger feuert nur auf `trust_level`/`verified_via` und schreibt `role`
-- nicht: Ein reines Rollen-Update (`enable_helper_mode`) läuft nicht durch ihn.
-- Würde er `role` ableiten, sähe der zweite BEFORE-Trigger
-- (`protect_profile_security_fields`) jedes Rollen-Update als
-- Vertrauensänderung und blockierte es.
CREATE OR REPLACE FUNCTION public.enforce_verification_consistency()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Administratoren moderieren unabhängig von der Verifizierung.
  IF NEW.role = 'admin' THEN
    IF NEW.trust_level = 'silver' AND NEW.verified_via IS NULL THEN
      NEW.verified_via := 'identity';
    ELSIF NEW.trust_level = 'basic' THEN
      NEW.verified_via := NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.trust_level = 'silver' THEN
    NEW.verified_via := COALESCE(NEW.verified_via, 'identity');
  ELSE
    NEW.verified_via := NULL;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_verification_consistency() FROM PUBLIC;

DROP TRIGGER IF EXISTS enforce_verification_consistency_before_write ON public.profiles;
CREATE TRIGGER enforce_verification_consistency_before_write
  BEFORE INSERT OR UPDATE OF trust_level, verified_via ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_verification_consistency();

-- ---------------------------------------------------------------------------
-- 2. Anzeigename gehört zum Konto, nicht zum Formular
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_security_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Trusted server operations (migrations/service role/auth trigger) have no
  -- authenticated user id and remain able to provision or administer profiles.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Profile id must match authenticated user';
    END IF;
    IF NEW.role IS DISTINCT FROM 'user' OR NEW.trust_level IS DISTINCT FROM 'basic' THEN
      RAISE EXCEPTION 'Role and trust level are server-managed';
    END IF;
    RETURN NEW;
  END IF;

  IF NOT public.is_admin() AND (
    NEW.id IS DISTINCT FROM OLD.id OR
    NEW.email IS DISTINCT FROM OLD.email OR
    NEW.display_name IS DISTINCT FROM OLD.display_name OR
    NEW.role IS DISTINCT FROM OLD.role OR
    NEW.trust_level IS DISTINCT FROM OLD.trust_level OR
    NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN
    RAISE EXCEPTION 'Identity, role and trust level are server-managed';
  END IF;

  RETURN NEW;
END;
$$;

-- Umbenennen läuft ausschließlich über den Server: max. zwei Änderungen pro
-- Jahr, keine Umbenennung im ersten Monat nach der Registrierung. Damit ist
-- ein frisch bestätigtes Profil nicht sofort ein anderes Gesicht.
CREATE TABLE IF NOT EXISTS public.profile_display_name_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS profile_display_name_history_profile_idx
  ON public.profile_display_name_history(profile_id, changed_at DESC);

ALTER TABLE public.profile_display_name_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own name history" ON public.profile_display_name_history;
CREATE POLICY "Users read own name history"
  ON public.profile_display_name_history FOR SELECT TO authenticated
  USING (profile_id = auth.uid() OR public.is_admin());

REVOKE ALL ON public.profile_display_name_history FROM anon;
GRANT SELECT ON public.profile_display_name_history TO authenticated;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS display_name_changed_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.v_profile_display_name_changes()
RETURNS TABLE (change_count INTEGER, last_changed_at TIMESTAMPTZ, next_allowed_at TIMESTAMPTZ)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COUNT(h.id)::INTEGER,
    MAX(h.changed_at),
    CASE
      WHEN COUNT(h.id) = 0 AND p.created_at IS NOT NULL THEN p.created_at + INTERVAL '30 days'
      WHEN COUNT(h.id) > 0 THEN MAX(h.changed_at) + INTERVAL '180 days'
      ELSE NULL
    END
  FROM public.profiles AS p
  LEFT JOIN public.profile_display_name_history AS h ON h.profile_id = p.id
  WHERE p.id = auth.uid()
  GROUP BY p.id, p.created_at;
$$;

REVOKE ALL ON FUNCTION public.v_profile_display_name_changes() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v_profile_display_name_changes() TO authenticated;

CREATE OR REPLACE FUNCTION public.rename_own_profile(p_display_name TEXT)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new TEXT := NULLIF(BTRIM(p_display_name), '');
  v_profile public.profiles;
  -- Die Slots werden ausgeschrieben statt als record/table-typed Variable
  -- angelegt: Die Management-API löst zusammengesetzte Typen nicht auf und
  -- lehnt den Batch sonst ohne Fehlermeldung ab.
  v_change_count INTEGER;
  v_next TIMESTAMPTZ;
  v_last TIMESTAMPTZ;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF v_new IS NULL OR char_length(v_new) < 2 OR char_length(v_new) > 60 THEN
    RAISE EXCEPTION 'Der Anzeigename muss zwischen 2 und 60 Zeichen lang sein.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil nicht gefunden' USING ERRCODE = 'P0002';
  END IF;
  IF v_new = v_profile.display_name THEN
    RETURN v_profile;
  END IF;

  SELECT change_count, last_changed_at, next_allowed_at
    INTO v_change_count, v_last, v_next
    FROM public.v_profile_display_name_changes();

  IF v_change_count >= 2 THEN
    RAISE EXCEPTION 'Der Anzeigename kann nur zweimal im Jahr geändert werden. Nächste Änderung ab %.',
      to_char(v_next, 'DD.MM.YYYY')
      USING ERRCODE = '22023';
  END IF;
  IF v_next IS NOT NULL AND v_next > NOW() THEN
    RAISE EXCEPTION 'Der Anzeigename kann erst ab % geändert werden.',
      to_char(v_next, 'DD.MM.YYYY')
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.profile_display_name_history (profile_id, display_name)
  VALUES (auth.uid(), v_profile.display_name);

  UPDATE public.profiles
  SET display_name = v_new, display_name_changed_at = NOW(), updated_at = NOW()
  WHERE id = auth.uid()
  RETURNING * INTO v_profile;

  RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.rename_own_profile(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rename_own_profile(TEXT) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Verifizierungsanfragen: kein Selbst-Freigeben
-- ---------------------------------------------------------------------------
-- Die alte Policy erlaubte `FOR ALL` auf eigenen Zeilen — inklusive
-- `status = 'approved'` und `reviewed_by`. Das ist die eigentliche Lücke:
-- die Admin-Freigabe zählte nur `status = 'approved'`, nicht wer ihn gesetzt
-- hat.

CREATE OR REPLACE FUNCTION public.enforce_verification_request_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.user_id IS DISTINCT FROM auth.uid()
       OR NEW.status IS DISTINCT FROM 'pending'
       OR NEW.reviewed_by IS NOT NULL
       OR NEW.reviewed_at IS NOT NULL
       OR NEW.rejection_reason IS NOT NULL
       OR COALESCE(cardinality(NEW.storage_paths), 0) > 0 THEN
      RAISE EXCEPTION 'Verification requests must start as pending and cannot carry review data'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.type IS DISTINCT FROM OLD.type
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
     OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
     OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason THEN
    RAISE EXCEPTION 'Verification review data is server-managed' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_verification_request_ownership() FROM PUBLIC;

DROP TRIGGER IF EXISTS enforce_verification_request_ownership_before_write ON public.verifications;
CREATE TRIGGER enforce_verification_request_ownership_before_write
  BEFORE INSERT OR UPDATE ON public.verifications
  FOR EACH ROW EXECUTE FUNCTION public.enforce_verification_request_ownership();

DROP POLICY IF EXISTS "User full access own verifications" ON public.verifications;
DROP POLICY IF EXISTS "Users read own verifications" ON public.verifications;
DROP POLICY IF EXISTS "Users request own verifications" ON public.verifications;

CREATE POLICY "Users read own verifications"
  ON public.verifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users request own verifications"
  ON public.verifications FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND status = 'pending');

-- Änderungen eigener Zeilen sind nur für Nicht-Prüf-Daten erlaubt; der Trigger
-- verhindert jeden Versuch, Status oder Prüferdaten zu setzen.
DROP POLICY IF EXISTS "Users edit own pending verification files" ON public.verifications;
CREATE POLICY "Users edit own pending verification files"
  ON public.verifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status = 'pending')
  WITH CHECK (user_id = auth.uid() AND status = 'pending');

-- Der Push-Trigger in 026 feuert nur beim Übergang in einen neuen Status.
CREATE OR REPLACE FUNCTION public.notify_verification_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'approved' AND OLD.status = 'pending' THEN
    INSERT INTO public.notifications (user_id, type, title, body, data)
    VALUES (
      NEW.user_id,
      'verification_update',
      'Verifizierung bestätigt',
      'Dein Nachweis wurde bestätigt.',
      jsonb_build_object('url', '/(tabs)/profile')
    );
  ELSIF NEW.status = 'rejected' AND OLD.status = 'pending' THEN
    INSERT INTO public.notifications (user_id, type, title, body, data)
    VALUES (
      NEW.user_id,
      'verification_update',
      'Verifizierung abgelehnt',
      COALESCE('Dein Nachweis wurde abgelehnt: ' || NEW.rejection_reason, 'Dein Nachweis wurde abgelehnt.'),
      jsonb_build_object('url', '/(tabs)/profile')
    );
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_verification_event() FROM PUBLIC;
