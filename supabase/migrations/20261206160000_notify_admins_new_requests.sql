-- Neue Bestätigungsanfragen gehen an alle Administrator:innen.
--
-- Bisher erfuhren Admins nur zufällig von einer neuen Helper-Anfrage: Sie
-- mussten die Admin-Seite von Hand öffnen. Diese Migration legt beim Anlegen
-- einer Prüfanfrage eine In-App-Benachrichtigung für jede:n Admin an.
--
-- Regeln:
--   * Auslöser ist der INSERT auf `verifications` mit Status `pending`
--   * Empfänger sind alle Profile mit `role = 'admin'`, ausgenommen die
--     anfragende Person selbst
--   * `notification_prefs.push_enabled = false` wird respektiert (der
--     bestehende Push-Worker wertet diese Einstellung aus; die In-App-Zeile
--     soll gar nicht erst entstehen, wenn jemand keine Push-Hinweise will)
--   * `data.url` bleibt mobil; `data.web_url` führt im Web direkt auf die
--     Admin-Seite (siehe notificationDeepLink)
CREATE OR REPLACE FUNCTION public.notify_admin_new_verification_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin RECORD;
  v_name TEXT;
  v_type TEXT;
BEGIN
  -- Nur neue, offene Anfragen lösen aus.
  IF NEW.status IS DISTINCT FROM 'pending' THEN
    RETURN NEW;
  END IF;

  -- Nur die beiden Helper-Nachweise; andere Typen haben keinen Admin-Flow.
  IF NEW.type NOT IN ('id_document', 'liability_insurance') THEN
    RETURN NEW;
  END IF;

  v_type := CASE NEW.type
    WHEN 'id_document' THEN 'Ausweis'
    WHEN 'liability_insurance' THEN 'Haftpflichtversicherung'
    ELSE NEW.type::TEXT
  END;

  SELECT COALESCE(NULLIF(BTRIM(display_name), ''), 'Eine Person')
  INTO v_name
  FROM public.profiles
  WHERE id = NEW.user_id;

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
      'Neue Bestätigungsanfrage',
      COALESCE(v_name, 'Eine Person') || ' hat einen Nachweis eingereicht (' || v_type || ').',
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

DROP TRIGGER IF EXISTS notify_admin_new_verification_request_after_insert ON public.verifications;
CREATE TRIGGER notify_admin_new_verification_request_after_insert
  AFTER INSERT ON public.verifications
  FOR EACH ROW EXECUTE FUNCTION public.notify_admin_new_verification_request();

-- Web-Ziel in der Datenbank-Route registrieren, damit der Web-Client direkt
-- auf die Admin-Seite springt (die Zuordnung im Client kennt bestehende
-- mobilen Pfade; `/admin/verifications` ist bereits ein Web-Pfad).
