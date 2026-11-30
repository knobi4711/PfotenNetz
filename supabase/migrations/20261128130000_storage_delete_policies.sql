-- Fehlende DELETE-Rechte für die Kontolöschung.
--
-- Die Kontolöschung entfernt vor dem Auth-Delete auch die zugehörigen
-- Storage-Dateien über die Storage-API. Für zwei Buckets fehlte dafür bisher
-- eine DELETE-Policy:
--   * booking-chat-media: nur eigene Uploads (zweites Pfadsegment = Nutzer-ID)
--   * missing-pet-photos: nur Fotos eigener Sichtungen

CREATE POLICY "Booking participants delete own chat media" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'booking-chat-media'
    AND split_part(name, '/', 2) = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = split_part(name, '/', 1)::uuid
        AND (b.seeker_id = auth.uid() OR b.helper_id = auth.uid())
    )
  );

CREATE POLICY "Missing sighting photo delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'missing-pet-photos'
    AND EXISTS (
      SELECT 1 FROM public.missing_pet_sightings s
      WHERE s.id = split_part(name, '/', 1)::uuid
        AND s.reporter_id = auth.uid()
    )
  );
