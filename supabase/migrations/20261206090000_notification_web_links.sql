-- Ein Update auf den Code setzt `web_url` nur bei neuen Benachrichtigungen.
-- Bestehende Zeilen werden ebenfalls mit dem passenden Web-Ziel versehen.
update public.notifications
set data = data || jsonb_build_object('web_url', '/profile')
where data ->> 'url' in ('/(tabs)/profile', '/profile')
  and data ->> 'web_url' is null;

update public.notifications
set data = data || jsonb_build_object('web_url', '/')
where data ->> 'url' in ('/(tabs)/home', '/(tabs)/index', '/index', '/')
  and data ->> 'web_url' is null;

update public.notifications
set data = data || jsonb_build_object('web_url', '/notifications')
where data ->> 'url' in ('/(tabs)/tracking', '/notifications')
  and data ->> 'web_url' is null;

-- Restliche mobile Routen ohne Web-Ziel bleiben absichtlich ohne `web_url`:
-- der Web-Client verlinkt sie dann nicht, statt eine 404-Seite anzubieten.

select count(*) as mit_web_url
from public.notifications
where data ->> 'web_url' is not null;
