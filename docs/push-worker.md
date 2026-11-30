# Push-Versand und Aufbewahrung

Beides läuft als Edge Function im selben Supabase-Projekt (`eu-west-1`) und wird
von `pg_cron` angestoßen. Der frühere GitHub-Actions-Worker ist entfallen: dort
lagen Service-Role-Key und Nutzerdaten auf US-Runnern.

| Aufgabe | Function | Zeitplan |
| --- | --- | --- |
| Push-Versand | `send-push` | alle 5 Minuten |
| Aufbewahrungsfristen | `retention` | täglich 03:15 UTC |

Quellcode: `supabase/functions/send-push`, `supabase/functions/retention`, reine
Helfer in `supabase/functions/_shared/push.ts`. Migration:
`supabase/migrations/20261130140000_cron_jobs.sql`.

## Einmalige Einrichtung

Die Cron-Aufrufe autorisieren sich mit dem Service-Role-Key aus dem Vault. Den
Eintrag einmal im SQL-Editor des Projekts anlegen (niemals ins Repository):

```sql
select vault.create_secret(
  '<SERVICE_ROLE_KEY>',
  'cron_function_key',
  'Autorisierung für die Cron-Aufrufe der Edge Functions'
);
```

Ohne dieses Secret antworten beide Functions mit `401` und es passiert nichts —
kein Versand, keine Löschung. Die Jobs laufen dann sichtbar ins Leere
(`select * from cron.job_run_details order by start_time desc limit 20;`).

## Deployen

```powershell
supabase functions deploy send-push retention --use-api
supabase db push          # nur nötig, wenn sich die Migration ändert
```

`--use-api` bündelt serverseitig; Docker ist lokal nicht erforderlich.

## Prüfen

```sql
-- Zeitpläne
select jobname, schedule, active from cron.job;

-- letzte Läufe inklusive HTTP-Status der Functions
select status_code, content, start_time
from net._http_response
order by created desc
limit 10;
```

Ein `200` mit `{"pending":…}` ist ein erfolgreicher Push-Lauf. `401` bedeutet:
Vault-Secret fehlt.

## Regeln im Versand

- Gefahren- und Vermisst-Warnungen sind standardmäßig aktiv, alles andere ist
  opt-in (`packages/shared/src/constants/notifications.ts`).
- `push_enabled: false` stoppt jeden Versand.
- Ohne Expo-Token wird eine Benachrichtigung als `push_skipped` markiert, statt
  ewig liegen zu bleiben.
- `DeviceNotRegistered` deaktiviert das Gerät.
- Netzwerkfehler lassen die Zeile offen; der nächste Lauf versucht es erneut.

## Tests

```powershell
pnpm --filter @pfotennetz/supabase test send-push.test.mjs
```
