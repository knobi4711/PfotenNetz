# Vergütung und Abrechnung (Arbeitsstand)

Status: umgesetzt und veröffentlicht. Migration
`20261124140000_timebank_duration_settlement.sql` ist auf dem Remote-Projekt
angewendet; App 0.5.3 (versionCode 53) und der passende Web-Build sind live.
Die Hinweistexte im Formular und in den Detailansichten sind gesetzt, und
`helper_complete_booking()` rechnet Nachbarschafts-Stunden aus der getrackten
Betreuungsdauer in 5-Minuten-Schritten ab.

Entschieden:

- Das Zeitbank-Ledger bleibt bei zwei Nachkommastellen. 5 Minuten werden als
  0,08 h gespeichert; die genauen Minuten stehen in `metadata.billed_minutes`
  und werden in der Detailansicht als `1h 25min` angezeigt.
- Live-in-Betreuungen (`care_location = 'at_owner_home_live_in'`) rechnen
  weiterhin mit dem Richtwert.

## 1. Ausgangslage

- `bookings.currency` kennt drei Varianten: `EUR`, `PER_VISIT` (ebenfalls Euro)
  und `KIEZ_HOURS` (Nachbarschafts-Stunden).
- Bei `KIEZ_HOURS` buchte `helper_complete_booking()` bisher exakt den
  eingetragenen `price_kiez_hours`-Wert auf das Zeitbank-Konto von Helfer:in
  (`earned`) und Suchende:r (`spent`). Bei Mehrtier-Anträgen wurde nur die
  Ankerposition (`booking_group_position = 0`) gebucht.
- Für `EUR` und `PER_VISIT` bewegt die App kein Geld und kein Ledger.
- Live-Tracking existiert bereits: `tracking_sessions` mit `started_at`,
  `ended_at` und `total_duration_seconds`; beim Abschluss werden offene
  Sessions serverseitig geschlossen und die Dauer fortgeschrieben.
- Das Zeitbank-Ledger speichert Stunden aktuell mit zwei Nachkommastellen
  (`NUMERIC(6,2)` bzw. `NUMERIC(8,2)`), Anzeige mit einer Nachkommastelle.

## 2. Zielbild

- **EUR / Pro Besuch:** Die Zahlung wird individuell und bilateral zwischen
  Sucher:in und Helfer:in geklärt. Die App führt keine Zahlung aus, zeigt aber
  den Hinweis in Anfrage, Detailansicht und Formular.
- **Nachbarschafts-Stunden:** Der im Formular eingetragene Wert ist ein
  **Richtwert** für die Anfrage. Abgerechnet wird beim Abschluss der Betreuung
  automatisch aus der tatsächlichen Betreuungsdauer, gerundet auf
  **5-Minuten-Schritte**. Beide Seiten sehen vorher den Richtwert und danach
  den tatsächlich gebuchten Betrag.

## 3. Abrechnungsregel für Nachbarschafts-Stunden

1. **Dauerermittlung:**
   1. Summe der `tracking_sessions`-Dauer aller Buchungen des Antrags.
   2. Ohne Tracking oder bei Live-in: Richtwert `price_kiez_hours`.
2. **Rundung:** `minutes = round(seconds / 300) * 5`, mindestens 5 Minuten.
   Buchungen mit Richtwert `0` bleiben „Gefallen ohne Abrechnung“ (kein
   Ledger-Eintrag).
3. **Mehrtier-Anträge:** Dauer wird einmal für den gesamten Antrag ermittelt
   (längste Buchung, damit parallele Sessions nicht doppelt zählen) und einmal
   gebucht (Ankerposition).
4. **Ledger:** Helfer:in erhält `+hours`, Suchende:r `-hours`.
   `bookings.timebank_credits_earned/spent` spiegeln den gebuchten Wert.
5. **Nachvollziehbarkeit:** `timebank_transactions.metadata` erhält zusätzlich
   `billed_minutes`, `duration_source` (`tracked` | `guideline`) und
   `guideline_hours` (Richtwert). Die Detailansicht zeigt die abgerechnete Dauer
   als `1h 25min`.

## 4. Entscheidungen

| Thema                | Entscheidung                                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------- |
| Live-in-Betreuung    | Richtwert (`duration_source = 'guideline'`); Dauer in Tagen wird nicht abgerechnet.          |
| Flexible Zeitfenster | Mit Tracking zählt die getrackte Dauer, sonst der Richtwert.                                 |
| Ledger-Präzision     | Zwei Nachkommastellen bleiben (5 min = 0,08 h); genaue Minuten in `metadata.billed_minutes`. |
| Fehlendes Tracking   | Richtwert gilt.                                                                              |
| Korrekturen          | Nachträgliche Anpassung nur über Admin-/Service-Rolle als `adjustment`.                      |
| Bestandsdaten        | Nicht rückwirkend ändern; nur neue Abschlüsse nach der Migration.                            |

## 5. Umsetzung

1. Migration `20261124140000_timebank_duration_settlement.sql`:
   - neue Hilfsfunktion `booking_billable_minutes(p_booking_id)` mit
     `REVOKE` für `PUBLIC`, `anon` und `authenticated`,
   - `helper_complete_booking()` bucht die ermittelte Dauer statt des
     Richtwerts und schreibt die Metadaten.
2. `packages/shared`: `compensationHint()` / `compensationGuidelineSuffix()` für
   die Hinweistexte, `timebankBilledMinutes()` /
   `formatTimebankBilledDuration()` für die Anzeige, jeweils mit Tests.
3. `apps/mobile` / `apps/web`: Hinweise in Formular und Detailansicht,
   `Richtwert`-Marker in den Listen, abgerechnete Dauer in der Detailansicht.
4. Offen: SQL-Integrationstests für „mit Tracking“, „ohne Tracking“, „Mehrtier“,
   „Live-in“ und „Richtwert 0“ (lokal ist aktuell kein Supabase-Stack
   verfügbar).

## 6. Bekannte Grenzen

- Gerundet wird auf den **nächsten** 5-Minuten-Schritt (nicht immer auf).
  Soll Helfer:innen nichts verloren gehen, ist `CEIL` statt `ROUND` eine
  Einzeiler-Änderung in `booking_billable_minutes()`.
- Eine vergessene, offene Tracking-Session kann die Dauer über den geplanten
  Zeitraum hinaus verlängern. Eine Plausibilitätsgrenze (z. B. maximal das
  Doppelte des geplanten Zeitraums bei festen Buchungen) ist nicht umgesetzt.
- Die Dauer stammt aus `tracking_sessions`; ohne Tracking gilt der Richtwert,
  ein Hinweis auf der Detailseite fehlt dafür noch.

## 7. Nicht Teil dieses Konzepts

- Echte Euro-Zahlungsabwicklung (Stripe o. ä.) – bleibt ausdrücklich bilateral.
- Änderung der Richtwert-Eingabe im Formular (bleibt Pflichtfeld, `0` =
  Gefallen ohne Abrechnung).
