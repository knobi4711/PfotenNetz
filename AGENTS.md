# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

## Database

There is no local Supabase stack. All database work targets the linked remote project:
use `supabase migration list` as preflight, then `supabase db push`, `supabase db lint
--linked`, and `supabase gen types typescript --linked --schema public`. Never run
`supabase start`, `supabase db reset`, or expect Docker/Postgres locally. Migrations and
SQL checks are verified against the remote project.

## Release rule

After every mobile app release (version bump in `apps/mobile/app.json`), always rebuild and
redeploy the web app too. `apps/web` injects the app version from `apps/mobile/app.json` at
build time, so the dashboard only shows the new version after a fresh web deploy. The full
workflow is in `deployment/README.md` ("App-Release mit Web-Abgleich").

## Web und App werden immer gemeinsam geändert

Jede Seite, jede Funktion und jedes Bedienelement muss in **Web (`apps/web`) und App
(`apps/mobile`) gleichzeitig** existieren. Eine Änderung oder eine neue Seite in nur einer
Oberfläche ist ein Fehler, kein Zwischenstand.

- **Neue Seite:** in beiden Oberflächen anlegen. Gibt es sie nur mobil (z. B. `app/helper/[id].tsx`),
  fehlt sie im Web und Nutzer:innen haben keine Möglichkeit, die Funktion zu erreichen.
- **Änderung an einer Seite:** in beiden Oberflächen nachziehen — Text, Felder, Aktionen,
  Rechtshinweise, Fehlermeldungen und Leerzustände.
- **Datenzugriff:** ausschließlich über `packages/supabase` (Queries, Hooks). Keine Oberfläche
  erfindet eigene Abfragen; damit funktioniert dieselbe Logik in beiden Clients.
- **Rollen, Vertrauen, Verifizierung:** serverseitig setzen, nie im Client. Beide Oberflächen
  zeigen denselben ehrlichen Zustand.
- **Abweichungen erlauben nur plattformbedingte Details** (z. B. Dateiauswahl: `expo-document-picker`
  in der App, `<input type="file">` im Web). Fähigkeit, Text und Regeln müssen identisch sein.
- **Vor dem Abschluss prüfen:** Bin ich in beiden Oberflächen? Sieht man dasselbe? Kann man
  dieselbe Aktion ausführen? Wenn nicht, ist die Aufgabe nicht fertig.

Diese Regel hat konkrete Ursachen: Die Web-Helfersuche hatte kein Helper-Profil und keine
Bürgschaft, obwohl die App beides hatte; Benachrichtigungen verlinkten im Web auf eine
404-Seite. Beides wäre mit dieser Prüfung aufgefallen.
