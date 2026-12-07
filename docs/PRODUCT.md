# PfotenNetz — Produkt, Entscheidungen, offene Punkte

**Stand:** 06.12.2026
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
4. **Vertrauen** — Verifizierung von Helfer:innen (`verified_via`: Identität per Ausweis +
   Haftpflichtnachweis mit Admin-Freigabe, oder Community-Bestätigung durch zwei Bürgschaften),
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

- **Daten:** Supabase, Projekt `njkyujhbcolvtcnlahsk`, Region `eu-west-1`. Über 80 Migrationen;
  RLS auf allen nutzerbezogenen Tabellen.
- **Helfersuche:** zeigt alle Helfenden (`role IN ('helper','admin')`), verifizierte zuerst.
  Verifikation per `verified_via` (`identity` oder `community`) ist ein Badge, kein Tor.
- **Verifizierungsnachweise:** Neue Helfer:innen laden ein **Selfie mit sichtbarem Lichtbild auf
  dem Ausweis** (Ausweisnummer und Anschrift abgedeckt) in den privaten Bucket
  `verification-docs`. Ein Administrator prüft das Bild; danach gilt die Person 90 Tage als
  `identity_selfie` („Identität vorab geprüft"). Den Abschluss bildet der **Live-Check bei der
  ersten Betreuung**: Der Tierhalter gleicht Ausweis und Gesicht persönlich ab
  (`record_booking_identity_check`), erst dann ist die Person dauerhaft `identity_live`
  („Identität beim Treffen bestätigt"). Wird der Check verweigert, bricht die Betreuung ab und der
  Fall geht an die Administration. Der tägliche Job `expire-identity-prechecks` lässt die
  Vorprüfung nach 90 Tagen ehrlich verfallen.
- **Schutz der Serverfelder:** `role`, `trust_level` und `verified_via` sind nur über
  SECURITY-DEFINER-Funktionen setzbar. Direkte `PATCH`-Versuche antworten mit Fehler
  (`403`/`400`), nicht mit stillem Ignorieren. Der eigene Rollenwechsel `user ↔ helper` läuft
  ausschließlich über `enable_helper_mode` / `disable_helper_mode`.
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

| #   | Entscheidung                                                                                                                                        | Begründung                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| D1  | Privatperson als Betreiber, kein Verein, kein Gewerbe                                                                                               | Trägt Verantwortung klar, vermeidet unbegründete Rechtsform                                                                 |
| D2  | Keine Geldversprechen: „2.500 € Schutzgarantie", „SmartLock-Treuhand", „Versicherungsschutz" entfallen                                              | Als Privatperson nicht absicherbar                                                                                          |
| D3  | EUR-Vergütung bleibt wie gebaut, ohne Zahlungsverkehr                                                                                               | Feature funktioniert, Zahlung ist Sache der Beteiligten                                                                     |
| D4  | Profilfotos bleiben public und werden in der Datenschutzerklärung benannt                                                                           | Aufwand/Nutzen; Pflicht zur Ehrlichkeit bleibt                                                                              |
| D5  | Push: Gefahr- und Vermisst-Warnungen an, alle übrigen Kategorien aus                                                                                | Zweck der App, Rest ist Opt-in                                                                                              |
| D6  | Einwilligungen werden in einer Tabelle mit Typ, Version und Zeitpunkt gespeichert                                                                   | Nachweispflicht nach Art. 7 Abs. 1 DSGVO                                                                                    |
| D7  | Rechtsgrundlagen pro Zweck (tabellarisch), Einwilligungsfälle als lit. a                                                                            | Pauschale Grundlage deckt Standort/Push/Notfall-Link nicht                                                                  |
| D8  | Push-Worker wird Supabase Edge Function mit `pg_cron`; GitHub-Workflow entfällt                                                                     | Kein Drittland-Transfer, ein Geheimnis weniger, zuverlässiger Cron                                                          |
| D9  | NAS bleibt Web-Host, kein Backup, dafür Restart-Policy und Uptime-Check                                                                             | Container ist zustandslos; Ausfall kostet Verfügbarkeit, keine Daten                                                        |
| D10 | Notfallkarte: App ist Hauptweg, öffentlicher Link bleibt Nebenkanal ohne Ausfallschutz                                                              | Link ist gebaut und hilft Dritten; keine zweite Infrastruktur                                                               |
| D11 | Kein QR-Code auf der Notfallkarte                                                                                                                   | Geteilter Link erfüllt denselben Zweck; Scanner bleibt                                                                      |
| D12 | Aufbewahrungsfristen werden technisch durchgesetzt, dann deklariert                                                                                 | Nicht versprechen, was die Datenbank nicht tut                                                                              |
| D13 | `trust_level`: `bronze→basic`, `gold→silver`, engerer CHECK, UI zeigt „verifiziert/nicht verifiziert"                                               | Daten ehrlich machen, ohne alle RPCs umzugraben                                                                             |
| D14 | Marktplatz bekommt einen Posteingang für Interessenanfragen                                                                                         | Anfragen dürfen nicht ins Leere laufen                                                                                      |
| D15 | Blockieren wird im Web ergänzt                                                                                                                      | Parität; serverseitig greift es bereits                                                                                     |
| D16 | Android ist der Release-Kanal; iOS ist ein eigenes späteres Projekt                                                                                 | Kein iOS-Build vorhanden                                                                                                    |
| D17 | Data-Safety und Datenschutzerklärung stammen aus derselben Daten-Inventur                                                                           | Widersprüche werden unmöglich                                                                                               |
| D18 | Diese Datei ersetzt die alte Spezifikation; jene wird archiviert                                                                                    | Zwei gültige Specs verrotten                                                                                                |
| D19 | Helfen erfordert keine Prüfung mehr: `role = 'helper'` genügt, die Suche öffnet für alle Helfenden                                                  | Eine Person kann deutschlandweit nicht vorab jeden prüfen; erzwungene Prüfung hieße faktisch „nur dein Umkreis darf helfen“ |
| D20 | `trust_level` ist nur noch ein Badge; `profiles.verified_via` nennt die Herkunft (`identity` = Ausweis/Haftpflicht, `community` = Bürgschaft)       | Ein einziger Wert war gleichzeitig Rolle und Badge – das war die Ursache des Gates                                          |
| D21 | Verifizierung per Community-Bürgschaft (Web-of-Trust): max. 2 aktive Bürgschaften je Bürge, 30 Tage Abstand, 2 Bürgschaften = „Community-bestätigt“ | Skaliert ohne eigene Zeit; Stichprobe und Widerruf halten es ehrlich                                                        |
| D22 | Eine Bürgschaft ist nie „Identität geprüft“; exakte Adresse und Namen bleiben der ID-Prüfung vorbehalten                                            | Wer nur durch Freunde bestätigt ist, soll nicht in dieselbe Schublade fallen                                                |
| D23 | Anzeigename ist serverseitig gebunden: max. 2 Änderungen pro Jahr, keine im ersten Monat                                                            | Wer ungeprüft erscheint, darf sich nicht als beliebige Person ausgeben                                                      |
| D24 | `verifications`-RLS erlaubt kein Selbst-Freigeben mehr; Status und Prüferdaten sind server-managed                                                  | Der Admin-Flow zählte `approved`-Zeilen, nicht wer sie gesetzt hat                                                          |
| D25 | Ein Antrag = eine Entscheidung: Admin sieht alle Nachweise und nimmt den **ganzen** Antrag an oder ab (`admin_decide_helper_application`, atomar)   | Einzelklicks je Dokument widersprechen dem echten Prüfablauf und erzeugen halb entschiedene Anträge                         |
| D26 | Verifizierungsnachweise werden in App und Web hochgeladen; Admin öffnet sie über kurzlebige signierte Links                                         | Ohne Upload war eine Prüfung unmöglich; ein Download-Link im HTML würde fremden Zugriff erlauben                            |
| D27 | Direkte Schreibversuche auf `role`, `trust_level`, `verified_via` antworten mit Fehler, nicht mit stillem Nullen                                    | Ein `200 OK`, das nichts tut, verdeckt Fehler und täuscht Entwickler und Angreifer im selben Maß                            |
| D28 | Sicherheitsaussagen werden über echte REST-Aufrufe mit Nutzer-Token geprüft, nie über SQL-Rollen-Simulation                                         | `set_config`-Claims sind transaktionslokal; Simulation ergab falsche „durchgegangen"-Befunde                                |
| D29 | Identität läuft zweistufig: Selfie mit Ausweis → Admin-Vorprüfung (90 Tage) → Live-Check beim ersten Treffen durch den Tierhalter (dauerhaft)       | Ein Selfie beweist keine Anwesenheit; nur ein Mensch vor Ort kann Ausweis und Gesicht abgleichen                            |
| D30 | Ohne bestätigten Live-Check keine dauerhafte Verifizierung; Verweigerung bricht die Betreuung ab und meldet an die Admins                           | Ein Ersatzweg über das schwächere Selfie würde genau von denen gewählt, die etwas zu verbergen haben                        |
| D31 | Ausweisnummer und Anschrift werden beim Selfie abgedeckt; das Bild verfällt nach 90 Tagen                                                           | § 20 PAuswG verbietet Ausweiskopien; minimale Datenhaltung und Ablauf sind ehrlicher als „geprüft für immer"                |

---

## 5. Vor der Produktionsfreigabe

Reihenfolge war bindend — Recht zuerst, weil es am längsten blockiert. Stand 30.11.2026:

1. ✅ **Recht** — `/impressum`, gemeinsame Betreiberquelle in `packages/shared`, AGB, Datenschutz
   (mit Daten-Inventur-Tabelle) und Kinderschutz ohne Entwurfs-Hinweise.
2. ✅ **Einwilligungen** — `consents`-Tabelle, 18+-Checkbox in Web und Mobile, Push-Kategorien mit
   neuen Defaults, Einwilligung zum Hintergrundstandort wird gespeichert.
3. ✅ **Betrieb** — Push und Aufbewahrung als Edge Functions mit `pg_cron`, GitHub-Workflow
   entfernt, Uptime-Check, Löschjobs für GPS, Sitzungen, Verifizierung und Geräte.
4. ✅ **Store** — Data-Safety-Vorlage aus derselben Inventur, Testkonto-Checkliste, Store-Texte.
5. ✅ **Lücken** — Marktplatz-Posteingang mit Antworten, Blockieren im Web, Trust-Stufen auf
   `basic|silver` reduziert, „Abrechnung" → „Vergütung".
6. ⏳ **Freigabe** — Web ist deployt, App 0.7.2 im Produktionstrack. **Offen:** Nachweis, dass
   Push auf einem echten Gerät ankommt; Play-Einreichung zur Prüfung bestätigen.

**Fertig** heißt: alle sechs Punkte erledigt, keine Ausnahme, kein „kommt später".

### Offene Aktionen außerhalb des Repositories

- Vault-Secret `cron_function_key` mit dem Service-Role-Key anlegen, sonst antworten die
  Cron-Aufrufe mit `401` (Anleitung in `docs/push-worker.md`).
- Play Console: Data-Safety-Formular, Store-Eintrag, Prüfer-Zugangsdaten, Screenshots.
- Push auf einem echten Android-Gerät nachweisen (Tracking starten, App schließen, Warnung
  empfangen).
- **Bekannte offene Baustellen aus dem Vertrauens-Umbau (06.12.2026):**
  - Verwaiste Dateien im Bucket `verification-docs`: `uploadVerificationFile` lädt zuerst und
    verknüpft danach. Fällt die Prüfzeile zwischen diesen Schritten weg, bleibt die Datei ohne
    Bezug liegen. `retention` räumt nur über `storage_paths` auf und findet sie nicht. Ein
    Aufräumjob für unreferenzierte Objekte fehlt.
  - Web-Deploy und Storage-Ort sind getrennt; die Admin-Vorschau signiert Links im Browser.
    Bei abgelaufenem Storage-Token wirkt sie wie ein Fehler. Kein Sicherheitsproblem, aber ein
    Stolperstein.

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

## 8. Bekannte Play-Warnungen

### Randlose Anzeige: veraltete APIs (Stand 0.6.0)

Play meldet beim Release: „Deine App verwendet nicht mehr unterstützte APIs oder Parameter für die
randlose Anzeige" mit `Window.getStatusBarColor`, `Window.setStatusBarColor`,
`Window.setNavigationBarColor`. Das ist eine **Warnung, kein Ablehnungsgrund**.

Seit Android 15 sind diese Aufrufe wirkungslos. Play findet sie per statischer Analyse im Bundle.
Alle drei Fundstellen liegen in Bibliotheken, keine im App-Code:

| Fundstelle                                                                | Herkunft                                                          |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `StatusBarModule.runGuarded`, `StatusBarModule.getTypedExportedConstants` | React Native 0.86.3, wird beim Start initialisiert                |
| `WindowUtilKt.enableEdgeToEdge`                                           | React Native, aktiv durch `edgeToEdgeEnabled=true`                |
| `com.google.android.material.bottomsheet.a.onCreate`                      | Material Components 1.13.0 (per `gradlew dependencies` bestätigt) |

Der eigene Code ist sauber: `expo-status-bar` wird nur mit `style` benutzt (kein
`backgroundColor`), `expo-navigation-bar` ist nicht installiert, und
`plugins/with-edge-to-edge-theme.js` entfernt `android:statusBarColor` sowie
`android:navigationBarColor` aus dem Theme.

**Entscheidung:** nicht reparieren. Ein Fork von React Native oder ein erzwungenes
Material-Upgrade über eine `resolutionStrategy` würde die von Expo getestete Versionskombination
verlassen und müsste bei jedem SDK-Update gepflegt werden. `edgeToEdgeEnabled=false` wäre der
falsche Weg, weil Android 15 die randlose Anzeige ohnehin erzwingt und dann die Inset-Behandlung
bricht (genau der Fehler, der in 0.5.2 behoben wurde).

Die beiden React-Native-Fundstellen verschwinden mit einem RN-Update, das die veralteten Setter
entfernt (RN 0.87+, Expo SDK 58). Bis dahin bleibt die Warnung bestehen und ist erwartet.

## 9. Offene Fakten (keine Entscheidungen)

- Ob der aktuelle Supabase-Plan automatische Backups oder Point-in-Time-Recovery umfasst, ist
  im Dashboard zu prüfen — das ist die einzige Stelle mit echtem Datenverlustrisiko.
- Ob Push auf einem echten Gerät zuverlässig zugestellt wird, ist das Abnahme-Gate, das am
  ehesten überrascht.
