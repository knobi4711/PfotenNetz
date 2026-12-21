-- Versionsmarke fuer das Profilfoto.
--
-- Das Foto liegt unter einem festen Pfad ({user_id}/avatar.jpg). Nach einem
-- Upload aendert sich die URL nicht, deshalb zeigen App und CDN weiter das
-- gecachte alte Bild ("Profilbild wird nicht uebernommen"). `avatar_updated_at`
-- wird beim Upload gesetzt und fliesst in die signierte URL ein (`?v=...`).
--
-- Bestand wird einmalig aus dem Zeitpunkt der Dateiaenderung vorbelegt.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_updated_at TIMESTAMPTZ;

UPDATE public.profiles AS p
SET avatar_updated_at = o.updated_at
FROM storage.objects AS o
WHERE o.bucket_id = 'profile-photos'
  AND o.name = p.avatar_url
  AND p.avatar_updated_at IS NULL;
