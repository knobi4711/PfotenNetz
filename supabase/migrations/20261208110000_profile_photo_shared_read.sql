-- Profilbilder sind fuer andere sichtbar, sobald sie geteilt werden.
--
-- Das Bucket `profile-photos` ist privat; gelesen werden nur signierte URLs.
-- Bisher durfte nur die Eigentuemerin/der Eigentuemer signieren. Wer aber in
-- der Helfersuche, in gemeinsamen Community-Veranstaltungen oder in der offenen
-- Tauschboerse erscheint, wird dort bereits mit Namen und Zeiten angezeigt –
-- das Profilfoto gehoert zu dieser Anzeige.
--
-- Die Regeln spiegeln exakt die bestehenden Freigaben:
--   1. Eigene Datei: Pfad ist {user_id}/...
--   2. Admin.
--   3. Person erscheint in `find_nearby_helpers`: gleiche Rolle, Standort,
--      Blockfilter und Distanz zum Aufrufer wie in der Funktion selbst.
--   4. Gemeinsame Veranstaltung mit Status `going` (Organisator:innen sehen die
--      Teilnehmenden bereits in Community).
--   5. Aktives Angebot/Gesuch in der Tauschboerse.
--
-- Die Policy wertet `auth.uid()` im Aufruferkontext aus (nicht in einer
-- Security-Definer-Funktion); die Subqueries laufen unter RLS der aufrufenden
-- Person, so dass nur ohnehin sichtbare Zeilen zaehlen.

DROP POLICY IF EXISTS "Profile photo read by owner" ON storage.objects;
DROP POLICY IF EXISTS "Profile photo read when shared" ON storage.objects;

CREATE POLICY "Profile photo read when shared" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'profile-photos'
    AND (
      -- 1. Eigene Datei.
      ((storage.foldername(storage.objects.name))[1]::uuid) = auth.uid()
      -- 2. Admin.
      OR is_admin()
      -- 3.-5. Die Person taucht in einer geteilten Ansicht auf.
      OR EXISTS (
        SELECT 1
        FROM public.profiles AS p
        WHERE p.id = ((storage.foldername(storage.objects.name))[1]::uuid)
          AND p.avatar_url = storage.objects.name
          AND (
            -- 3. Helfersuche, gleiche Distanzregel wie find_nearby_helpers.
            (
              p.role IN ('helper', 'admin')
              AND p.location IS NOT NULL
              AND p.id <> auth.uid()
              AND NOT public.is_blocked_between(auth.uid(), p.id)
              AND EXISTS (
                SELECT 1
                FROM public.profiles AS me
                WHERE me.id = auth.uid()
                  AND me.location IS NOT NULL
                  AND ST_DWithin(
                    p.location,
                    me.location,
                    LEAST(me.kiez_radius_km, 50) * 1000
                  )
              )
            )
            -- 4. Gemeinsame Veranstaltung.
            OR EXISTS (
              SELECT 1
              FROM public.event_participants AS mine
              JOIN public.event_participants AS theirs
                ON theirs.event_id = mine.event_id
              WHERE mine.user_id = auth.uid()
                AND mine.status = 'going'
                AND theirs.user_id = p.id
                AND theirs.status = 'going'
            )
            -- 5. Aktives Angebot/Gesuch in der Tauschboerse.
            OR EXISTS (
              SELECT 1
              FROM public.marketplace_listings AS listing
              WHERE listing.owner_id = p.id
                AND listing.status = 'active'
            )
          )
    )
  );
