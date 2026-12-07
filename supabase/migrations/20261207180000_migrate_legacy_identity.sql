-- Bestandsprofile in den neuen Ablauf überführen.
--
-- Bis 2026-12-06 wurde `verified_via = 'identity'` nach zwei Admin-Freigaben
-- (Ausweis + Haftpflicht) vergeben — ohne Ablauf und ohne Live-Check. Genau diese
-- Personengruppe soll nicht dauerhaft „verifiziert" bleiben, obwohl niemand sie
-- jemals mit dem Ausweis abgeglichen hat.
--
-- Migration verhält sich rückwärts-sicher: `identity` entspricht inhaltlich
-- der Vorprüfung, also wird es auf `identity_selfie` umgestellt und bekommt
-- eine 90-Tage-Frist ab heute. Wer den Live-Check bei einem Treffen bestätigt,
-- springt danach auf `identity_live` (dauerhaft).

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_verified_via_check;

UPDATE public.profiles
SET verified_via = 'identity_selfie',
    trust_level = 'silver',
    identity_precheck_expires_at = NOW() + INTERVAL '90 days',
    updated_at = NOW()
WHERE verified_via = 'identity';

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_verified_via_check CHECK (
    (trust_level = 'basic' AND verified_via IS NULL)
    OR (trust_level = 'silver' AND verified_via IN ('community', 'identity_selfie', 'identity_live'))
  );

COMMENT ON COLUMN public.profiles.verified_via IS
  'identity_selfie = Selfie-Vorpruefung (90 Tage), identity_live = vor Ort durch Tierhalter bestaetigt, community = Buergschaft. NULL = nicht verifiziert. Der Altwert identity wurde am 2026-12-07 vollstaendig ueberfuehrt.';

-- Die alte Prüfentscheidung darf keine neue Verifizierung mehr vergeben; sie
-- bleibt nur als Historie lesbar. Die Zeilen selbst bleiben unverändert
-- (Nachweis-Prüfung war real, auch wenn das Ergebnis heute anders heißt).
