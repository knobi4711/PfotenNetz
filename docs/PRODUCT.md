# PfotenNetz — Produkt, Entscheidungen, offene Punkte

**Stand:** 30.11.2026
**Gültig:** diese Datei
**Historie:** `docs/archive/plattform-spec-v4.3.1.md` (Zielbild-Entwurf, nicht mehr bindend)

Diese Datei ist die einzige gültige Produktbeschreibung. Sie beschreibt, was PfotenNetz ist,
welche Entscheidungen gelten und was vor der Produktionsfreigabe noch fehlt. Release-Chroniken,
Versionsnummern und Testzahlen gehören in `git log` und in die Release Notes, nicht hierher.

---

## 1. Was PfotenNetz ist

Nachbarschaftsplattform für Haustierbetreuung in Deutschland, als Mobile-App (Expo, Android)
und Web-Dashboard (Next.js). Vier Bereiche:

1. **Betreuung** — Anfragen, Kontaktanfragen, privater Kennenlern-Chat, Betreuungs-Chat,
   Betreuungsvorlagen, Mehr-Tier-Anträge, Kalender.
2. **Sicherheit** — Gefahrenradar mit Meldungen und Moderation, Vermisst-Tier-Meldungen,
   Live-Tracking mit Sicherheitszone, digitale Notfallkarte.
3. **Nachbarschaft** — Community-Events, Tauschbörse für Tierbedarf, Helfer:innen-Suche.
4. **Vertrauen** — Verifizierung von Helfer:innen (ID + Haftpflichtnachweis, Admin-Freigabe),
   Meldungen von Profilen, Blockieren.

**Betreiber** ist eine Privatperson, kein Verein und kein Unternehmen. Es fließt kein Geld über
die Plattform: PfotenNetz vermittelt Kontakte, ist nicht Vertragspartei einer Betreuung und
führt keine Zahlungen aus.

---

## 2. Recht und Betreiber

- **Impressum:** Hagen Knoblauch, Richard-Wagner-Str. 38, 06258 Schkopau,
  `hallo@pfotennetz.app`. Keine Telefonnummer. Kein § 18 Abs. 2 MStV (keine redaktionellen
  Inhalte), kein VSBG-Hinweis (kein Unternehmer). Inhalt: Pflichtangaben plus die Klarstellung,
  dass PfotenNetz vermittelt, nicht Vertragspartei ist und keine Zahlungen ausführt.
- **Eine Quelle:** Name, Anschrift, E-Mail und Stand liegen in `packages/shared` und werden von
  Impressum, Datenschutz, Kinderschutz, Mobile-Rechtshinweisen und Store-Deklaration verwendet.
- **Mindestalter:** 18 Jahre, bestätigt per Pflicht-Checkbox bei der Registrierung (Web und
  Mobile), ohne harte Altersprüfung.
- **Rechtstexte** (AGB, Datenschutz, Kinderschutz) werden vom Betreiber selbst geschrieben und
  sind vor der Freigabe ohne Entwurfs-Hinweis und mit vollständigen Betreiberangaben.

---

## 3. Ist-Stand (belegt im Code)

- **Daten:** Supabase, Projekt `njkyujhbcolvtcnlahsk`, Region `eu-west-1`. Über 70 Migrationen;
  RLS auf allen nutzerbezogenen Tabellen.
- **Mobile:** Expo, Android. Authentifizierung inkl. Fingerabdruck, Push über Expo Push API,
  Hintergrundstandort mit Sicherheitszone, QR-Scanner für geteilte Notfallkarten-Links.
- **Web:** Next.js Standalone-Container auf dem NAS (`192.168.188.42`) hinter Caddy unter
  `pfotennetz.app`. Zustandslos — alle Daten kommen aus Supabase.
- **Notfallkarte:** In-App für Beteiligte einer Buchung (offline-fähig über SecureStore) sowie
  als öffentlicher Link `pfotennetz.app/emergency/<token>` mit 30 Tagen Gültigkeit und
  Widerruf. Kein QR-Code auf der Karte.
- **Vergütung:** Zwei gleichberechtigte Optionen — Kiez-Stunden (Zeitbank-Ledger, serverseitig
  abgerechnet) und Euro-Betrag (nur erfasst und angezeigt, Zahlung bilateral).
- **Kein** Analytics-, Crash- oder Werbe-SDK. **Keine** Payment-Integration.
- **Löschjobs:** `retention` räumt täglich auf (GPS 30 Tage, Sitzungen 12 Monate,
  Verifizierungsdokumente 90 Tage, Geräte 180 Tage). Aktiv, sobald das Vault-Secret gesetzt ist.

---

## 4. Entscheidungen

| # | Entscheidung | Begründung |
| --- | --- | --- |
| D1 | Privatperson als Betreiber, kein Verein, kein Gewerbe | Trägt Verantwortung klar, vermeidet unbegründete Rechtsform |
| D2 | Keine Geldversprechen: „2.500 € Schutzgarantie", „SmartLock-Treuhand", „Versicherungsschutz" entfallen | Als Privatperson nicht absicherbar |
| D3 | EUR-Vergütung bleibt wie gebaut, ohne Zahlungsverkehr | Feature funktioniert, Zahlung ist Sache der Beteiligten |
| D4 | Profilfotos bleiben public und werden in der Datenschutzerklärung benannt | Aufwand/Nutzen; Pflicht zur Ehrlichkeit bleibt |
| D5 | Push: Gefahr- und Vermisst-Warnungen an, alle übrigen Kategorien aus | Zweck der App, Rest ist Opt-in |
| D6 | Einwilligungen werden in einer Tabelle mit Typ, Version und Zeitpunkt gespeichert | Nachweispflicht nach Art. 7 Abs. 1 DSGVO |
| D7 | Rechtsgrundlagen pro Zweck (tabellarisch), Einwilligungsfälle als lit. a | Pauschale Grundlage deckt Standort/Push/Notfall-Link nicht |
| D8 | Push-Worker wird Supabase Edge Function mit `pg_cron`; GitHub-Workflow entfällt | Kein Drittland-Transfer, ein Geheimnis weniger, zuverlässiger Cron |
| D9 | NAS bleibt Web-Host, kein Backup, dafür Restart-Policy und Uptime-Check | Container ist zustandslos; Ausfall kostet Verfügbarkeit, keine Daten |
| D10 | Notfallkarte: App ist Hauptweg, öffentlicher Link bleibt Nebenkanal ohne Ausfallschutz | Link ist gebaut und hilft Dritten; keine zweite Infrastruktur |
| D11 | Kein QR-Code auf der Notfallkarte | Geteilter Link erfüllt denselben Zweck; Scanner bleibt |
| D12 | Aufbewahrungsfristen werden technisch durchgesetzt, dann deklariert | Nicht versprechen, was die Datenbank nicht tut |
| D13 | `trust_level`: `bronze→basic`, `gold→silver`, engerer CHECK, UI zeigt „verifiziert/nicht verifiziert" | Daten ehrlich machen, ohne alle RPCs umzugraben |
| D14 | Marktplatz bekommt einen Posteingang für Interessenanfragen | Anfragen dürfen nicht ins Leere laufen |
| D15 | Blockieren wird im Web ergänzt | Parität; serverseitig greift es bereits |
| D16 | Android ist der Release-Kanal; iOS ist ein eigenes späteres Projekt | Kein iOS-Build vorhanden |
| D17 | Data-Safety und Datenschutzerklärung stammen aus derselben Daten-Inventur | Widersprüche werden unmöglich |
| D18 | Diese Datei ersetzt die alte Spezifikation; jene wird archiviert | Zwei gültige Specs verrotten |

---

## 5. Vor der Produktionsfreigabe

Reihenfolge ist bindend — Recht zuerst, weil es am längsten blockiert.

1. **Recht** — `/impressum` mit gemeinsamer Quelle, Footer-Link, Mobile-Eintrag; AGB,
   Datenschutz und Kinderschutz mit Betreiberangaben; Entwurfs-Hinweise entfernen.
2. **Einwilligungen** — Consent-Tabelle, 18+-Checkbox bei Registrierung (Web und Mobile),
   Push-Kategorien mit neuem Default.
3. **Betrieb** — Push-Worker als Edge Function mit `pg_cron`, GitHub-Workflow löschen,
   Restart-Policy und Uptime-Check, Löschjobs für GPS (30 Tage), Sessions (12 Monate),
   Verifizierung (90 Tage), Geräte (180 Tage).
4. **Store** — Data-Safety-Tabelle, echte Prüfer-Testkonten statt Platzhalter, Listing-Texte.
5. **Lücken** — Marktplatz-Posteingang, Blockieren im Web, `trust_level`-Migration,
   „Abrechnung" → „Vergütung"/„Zeitbank" in den Oberflächen.
6. **Freigabe** — Produktions-AAB, Push auf echtem Gerät nachgewiesen, Web mit derselben
   Version deployt, diese Datei auf dem Stand der Auslieferung.

**Fertig** heißt: alle sechs Punkte erledigt, keine Ausnahme, kein „kommt später".

---

## 6. Nach der Freigabe

iOS-Build und App-Store-Review · QR-Code auf der Notfallkarte · Tasso-Anbindung ·
WhatsApp-Bridge für lokale Gruppen · Passkey-Abnahme auf Geräten · Voice/Video und
Ende-zu-Ende-Verschlüsselung im Chat · SmartLock · Marktplatz-Detailseite und Bilder ·
manuelle Barrierefreiheitsprüfungen (Tastatur, Screenreader, Kontrast, Textvergrößerung).

---

## 7. Betrieb

- **Web:** Docker-Container auf dem NAS mit `restart: unless-stopped`, Caddy-Reverse-Proxy,
  Deploy per SSH. Nach jeder Mobilversion wird auch das Web neu gebaut und deployt, weil es die
  App-Version aus `apps/mobile/app.json` einbettet.
- **Verfügbarkeit:** GitHub-Workflow `uptime.yml` prüft alle 15 Minuten `/`, `/impressum`,
  `/legal/privacy` und `/account/delete` und meldet Ausfälle per Fehlschlag.
- **Hintergrundaufgaben:** `send-push` (alle 5 Minuten) und `retention` (täglich 03:15 UTC)
  laufen als Edge Functions im EU-Projekt, angestoßen per `pg_cron`/`pg_net`. Der Service-Role-Key
  liegt als Vault-Secret `cron_function_key`; Details in `docs/push-worker.md`.
- **Android:** Builds lokal über Gradle, Upload per Play-API. Kein EAS-Cloud-Build.
- **Datenbank:** ausschließlich das verlinkte Remote-Supabase-Projekt. Kein lokaler Stack.

---

## 8. Offene Fakten (keine Entscheidungen)

- Ob der aktuelle Supabase-Plan automatische Backups oder Point-in-Time-Recovery umfasst, ist
  im Dashboard zu prüfen — das ist die einzige Stelle mit echtem Datenverlustrisiko.
- Ob Push auf einem echten Gerät zuverlässig zugestellt wird, ist das Abnahme-Gate, das am
  ehesten überrascht.
