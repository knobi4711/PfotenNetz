-- Einwilligung zur Identitätsprüfung nachweisbar festhalten (Art. 7 Abs. 1 DSGVO).
--
-- Bisher war der Selfie-Upload nur eine Handlung ohne Datensatz. Diese
-- Migration ergänzt eine eigene Einwilligungsart; der Client schreibt sie beim
-- Anfordern der Prüfung, bevor die Prüfzeile entsteht.

ALTER TABLE public.consents
  DROP CONSTRAINT IF EXISTS consents_kind_check;

ALTER TABLE public.consents
  ADD CONSTRAINT consents_kind_check CHECK (kind IN (
    'age_confirmation',
    'terms',
    'privacy',
    'background_location',
    'push_hazard_alerts',
    'push_other',
    'identity_selfie'
  ));

-- Erlaubte Quellen um die beiden Oberflächen ergänzen (Web nutzt 'web',
-- die App 'app'); keine weitere Änderung nötig.
