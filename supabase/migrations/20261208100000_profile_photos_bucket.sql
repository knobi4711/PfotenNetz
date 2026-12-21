-- Profilfotos bekommen ein eigenes, privates Bucket.
--
-- Warum nicht mehr `avatars`?
-- 1. Die Policies in 014 pruefen `auth.uid() = owner`. Android-Uploads koennen
--    `owner` leer lassen (siehe 030 fuer pet-photos) - dann schlaegt jedes
--    Upsert fehl und das Profilbild bleibt alt.
-- 2. Im oeffentlichen Bucket gewaehlt, liefert der Pfad `{user_id}/avatar.jpg`
--    immer dieselbe URL. Ein neues Bild wirkt erst nach Ablauf des CDN-Caches,
--    wirkt also scheinbar "nicht uebernommen".
--
-- Ab hier: privates Bucket, Owner wird ueber das erste Pfadsegment aufgeloest
-- (kein `owner`-Metadaten-Trick), Anzeige ausschliesslich ueber Signed URLs.
-- Pfadstruktur: {user_id}/avatar.jpg

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('profile-photos', 'profile-photos', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Profile photo read by owner" ON storage.objects;
DROP POLICY IF EXISTS "Profile photo upload by owner" ON storage.objects;
DROP POLICY IF EXISTS "Profile photo update by owner" ON storage.objects;
DROP POLICY IF EXISTS "Profile photo delete by owner" ON storage.objects;

CREATE POLICY "Profile photo read by owner" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'profile-photos' AND
    auth.uid() = (storage.foldername(storage.objects.name))[1]::uuid
  );

CREATE POLICY "Profile photo upload by owner" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'profile-photos' AND
    auth.uid() = (storage.foldername(storage.objects.name))[1]::uuid
  );

CREATE POLICY "Profile photo update by owner" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'profile-photos' AND
    auth.uid() = (storage.foldername(storage.objects.name))[1]::uuid
  ) WITH CHECK (
    bucket_id = 'profile-photos' AND
    auth.uid() = (storage.foldername(storage.objects.name))[1]::uuid
  );

CREATE POLICY "Profile photo delete by owner" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'profile-photos' AND
    auth.uid() = (storage.foldername(storage.objects.name))[1]::uuid
  );

-- Kein Datenumzug noetig: das neue Bucket nutzt denselben Pfad
-- ({user_id}/avatar.jpg) wie bisher. Die Dateien werden beim naechsten Upload
-- pro Nutzer:in neu geschrieben; bis dahin zeigt die App signierte URLs aus
-- `avatars` (Fallback), damit niemandem das bisherige Foto verschwindet.
