-- Vertrauensstufen auf das reduzieren, was tatsächlich vergeben wird.
--
-- Die Datenbank kannte vier Stufen, vergeben wurde nur `silver` (nach
-- ID-Dokument und Haftpflichtnachweis durch die Administration). `gold` setzte
-- nie jemand, `bronze` auch nicht. Zwei Stufen, die es gibt, aber nicht geben
-- kann, sind eine Lüge in der Oberfläche — deshalb fallen sie weg.
--
-- Die Funktionen, die `IN ('silver', 'gold')` prüfen, bleiben unverändert: sie
-- werden für `gold` einfach nie mehr wahr.

UPDATE public.profiles SET trust_level = 'basic' WHERE trust_level = 'bronze';
UPDATE public.profiles SET trust_level = 'silver' WHERE trust_level = 'gold';

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_trust_level_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_trust_level_check CHECK (trust_level IN ('basic', 'silver'));

ALTER TABLE public.community_events
  DROP CONSTRAINT IF EXISTS community_events_required_trust_level_check;

UPDATE public.community_events SET required_trust_level = 'basic' WHERE required_trust_level = 'bronze';
UPDATE public.community_events SET required_trust_level = 'silver' WHERE required_trust_level = 'gold';

ALTER TABLE public.community_events
  ADD CONSTRAINT community_events_required_trust_level_check
  CHECK (required_trust_level IN ('basic', 'silver'));
