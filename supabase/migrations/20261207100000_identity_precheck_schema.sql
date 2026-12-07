-- Identitätsnachweis neu aufgebaut: Vorprüfung per Selfie, Abschluss per Live-Check.
--
-- Bisher galt eine Person nach zwei Admin-Freigaben (Ausweis + Haftpflicht) als
-- „Identität geprüft" – ein Stand, den niemand jemals mit der Person am Gerät
-- abgeglichen hat. Der neue Ablauf:
--
--   1. Selfie mit sichtbarem Lichtbild auf dem Ausweis → `pending`
--   2. Administrator bestätigt → `identity_selfie`, gültig 90 Tage
--   3. Bei der ersten Betreuung kontrolliert der Tierhalter den Ausweis
--      persönlich → `identity_live`, dauerhaft
--
-- `profiles.verified_via` bekommt dafür zwei neue Werte. Der alte Wert
-- `identity` bleibt lesbar (Bestandsprofile), wird aber nicht mehr vergeben.

-- ---------------------------------------------------------------------------
-- 1. Herkunft der Verifizierung erweitern
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_verified_via_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_verified_via_check CHECK (
    (trust_level = 'basic' AND verified_via IS NULL)
    OR (trust_level = 'silver' AND verified_via IN ('identity', 'community', 'identity_selfie', 'identity_live'))
  );

COMMENT ON COLUMN public.profiles.verified_via IS
  'identity = Altbestand (Admin-Freigabe vor 2026-12-07), identity_selfie = Selfie-Vorpruefung (90 Tage), identity_live = vor Ort durch Tierhalter bestaetigt, community = Buergschaft. NULL = nicht verifiziert.';

-- Ablauf der Vorprüfung: das Badge verfällt, die Rolle bleibt.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS identity_precheck_expires_at TIMESTAMPTZ;

-- ---------------------------------------------------------------------------
-- 2. Prüfmethoden
-- ---------------------------------------------------------------------------
ALTER TYPE public.verification_type ADD VALUE IF NOT EXISTS 'selfie_id';
