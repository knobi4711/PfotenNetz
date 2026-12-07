-- Selfie-Vorprüfung: die Verwaltung der Nachweise richtet sich nur noch auf
-- `selfie_id`. Der alte Doppel-Nachweis (Ausweis + Haftpflicht) wird für neue
-- Anträge nicht mehr angeboten; bestehende Zeilen bleiben als Historie.

-- selfie_id ist der Helper-Nachweis, den die Vorprüfung erwartet.
COMMENT ON COLUMN public.verifications.type IS
  'selfie_id = Selfie mit Ausweis (Vorpruefung), id_document/liability_insurance = Altbestand, guarantor/pet_owner_proof = reserviert.';

CREATE OR REPLACE FUNCTION public.notify_admin_new_verification_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin RECORD;
  v_name TEXT;
  v_title TEXT;
  v_body TEXT;
BEGIN
  IF NEW.status IS DISTINCT FROM 'pending' THEN
    RETURN NEW;
  END IF;

  IF NEW.type NOT IN ('id_document', 'liability_insurance', 'selfie_id') THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(NULLIF(BTRIM(display_name), ''), 'Eine Person')
  INTO v_name
  FROM public.profiles
  WHERE id = NEW.user_id;

  v_title := CASE NEW.type
    WHEN 'selfie_id' THEN 'Neue Selfie-Vorprüfung'
    ELSE 'Neue Bestätigungsanfrage'
  END;
  v_body := COALESCE(v_name, 'Eine Person') || ' wartet auf Prüfung'
    || CASE NEW.type
         WHEN 'selfie_id' THEN ' (Selfie mit Ausweis).'
         WHEN 'id_document' THEN ' (Ausweisdokument).'
         WHEN 'liability_insurance' THEN ' (Haftpflichtversicherung).'
         ELSE '.'
       END;

  FOR v_admin IN
    SELECT id
    FROM public.profiles
    WHERE role = 'admin'
      AND id IS DISTINCT FROM NEW.user_id
      AND COALESCE((notification_prefs ->> 'push_enabled')::BOOLEAN, TRUE) IS TRUE
  LOOP
    INSERT INTO public.notifications (user_id, type, title, body, data)
    VALUES (
      v_admin.id,
      'verification_update',
      v_title,
      v_body,
      jsonb_build_object(
        'url', '/admin/verifications',
        'web_url', '/admin/verifications',
        'verification_id', NEW.id,
        'requester_id', NEW.user_id
      )
    );
  END LOOP;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_admin_new_verification_request() FROM PUBLIC;

-- Admin-Liste: nach Typ benennen, damit die Vorprüfung klar erkennbar ist.
CREATE OR REPLACE FUNCTION public.admin_list_helper_verifications()
RETURNS TABLE (
  verification_id UUID,
  user_id UUID,
  email TEXT,
  display_name TEXT,
  profile_role TEXT,
  trust_level TEXT,
  verification_type verification_type,
  verification_status verification_status,
  storage_paths TEXT[],
  created_at TIMESTAMPTZ,
  rejection_reason TEXT
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can review helper verifications';
  END IF;

  RETURN QUERY
  SELECT v.id, v.user_id, p.email, p.display_name, p.role, p.trust_level,
    v.type, v.status, v.storage_paths, v.created_at, v.rejection_reason
  FROM public.verifications AS v
  JOIN public.profiles AS p ON p.id = v.user_id
  WHERE v.type IN ('id_document', 'liability_insurance', 'selfie_id')
    AND v.status = 'pending'
  ORDER BY v.created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_helper_verifications() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_helper_verifications() TO authenticated;

-- Die alte Einzelentscheidung darf das neue Modell nicht unterlaufen.
CREATE OR REPLACE FUNCTION public.admin_review_helper_verification(
  p_verification_id UUID,
  p_status verification_status,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS public.verifications
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_verification public.verifications;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can review helper verifications';
  END IF;
  IF p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Verification status must be approved or rejected';
  END IF;

  UPDATE public.verifications
  SET status = p_status, reviewed_by = auth.uid(), reviewed_at = NOW(),
    rejection_reason = CASE WHEN p_status = 'rejected' THEN NULLIF(TRIM(p_rejection_reason), '') ELSE NULL END,
    updated_at = NOW()
  WHERE id = p_verification_id
    AND type IN ('id_document', 'liability_insurance')
    AND status = 'pending'
  RETURNING * INTO v_verification;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pending helper verification not found';
  END IF;

  -- Ein noch offener Altbestand darf keine Verifizierung mehr vergeben; die
  -- Vorprüfung läuft ausschließlich über admin_decide_helper_application.
  RETURN v_verification;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_helper_verification(UUID, verification_status, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_review_helper_verification(UUID, verification_status, TEXT) TO authenticated;
