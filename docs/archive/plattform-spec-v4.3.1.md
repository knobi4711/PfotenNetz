# PfotenNetz — Gesamte Plattform-Architektur & Screen-Spezifikation

**Projekt:** PfotenNetz — Mobile-First & Desktop Nachbarschafts-Plattform für Haustierbetreuung, P2P-Solidarität & hyperlokale Gefahrenwarnung  
**Version:** 4.3.1 (QR-Code-Beschriftung Web auf App-Version 0.0.9 aktualisiert, lokaler Play-Store-Upload, 19.10.2026)
**Design-System:** Warm Community Pet Care (`#e26d46` Terracotta, `#2e7d32` Salbeigrün/Waldgrün, `#fff8f5` Warm Linen)  
**Status:** Mobile-Betreuungsplattform und zentrale Web-Flows produktiv auf `pfotennetz.app` veröffentlicht; Passwort-Reset, robuster Android-Build, privater Kennenlern-Chat, aktualisierte Web-QR-Code-Beschriftung, Android-Biometrie, native/Web-Plattformtrennung, Nutzer:innen-Meldungen und Google-Play-konforme Account-Löschung ergänzt, rechtliche Freigabe und einzelne native Abnahmen sind noch offen

---

## 0. Aktueller Implementierungsstand (12.10.2026)

Diese Spezifikation beschreibt weiterhin das vollständige Zielbild. Der tatsächlich implementierte Stand ist:

### Umgesetzt – Mobile-App

- Authentifizierung, Registrierung, Session-Handling, Passwort-zurücksetzen und Android-Fingerabdruck-Anmeldung
- Android-Fingerprint-Login mit Timeout, verständlicher Fehlerbehandlung und Bereinigung veralteter lokaler Zugangsdaten
- Dashboard, Haustierverwaltung, Tierbilder, Geburtsdatum/Alter sowie Aktiv-/Pausiert-/Verstorben-Status
- Dashboard ohne den separaten Abschnitt „Meine Haustiere“; Haustiere bleiben über den eigenen Tab verwaltbar
- Digitale Tier-Notfallkarte mit Chipnummer, Medikamenten, Allergien, Tierarzt- und Versicherungsdaten, inklusive Teilen-Funktion
- Helfer:innen-Suche mit Standortfreigabe, Radius und schematischer Karte
- Deutschlandweite Nutzung mit standortbasierter Suche und Radiusfiltern
- Suchfilter nach Tierart, Betreuungsart und Wochentag auf Mobile und Web
- OpenStreetMap/Nominatim-Ortssuche im Web-Gefahrenmelder mit Übernahme der gefundenen Koordinaten
- Öffentliche Notfallkarten mit zeitlich validiertem Browser-Offline-Cache und Mobile-SecureStore-Fallback
- OpenStreetMap-/Leaflet-Karten für Helfer:innen-Suche, Gefahrenradar und Tracking-Flows
- Betreuungsworkflow inklusive Statuswechseln, Zeitbank und Benachrichtigungen
- Mehrtier-Betreuungsanträge: Im Web-Dropdown und in Mobile-Checkboxen lassen sich mehrere aktive Tiere oder „Alle Tiere“ auswählen; sie werden als ein gemeinsamer Antrag gruppiert, während separat gestartete Anträge unabhängig bleiben
- Wiederverwendbare Betreuungsvorlagen: Am Ende des Betreuungsformulars lassen sich Tiere, Leistung, Vergütung, Treffpunkt und Hinweise unter einem Namen speichern und bei der nächsten Anfrage mit einem Klick übernehmen; der Zeitraum bleibt pro Betreuung individuell
- Betreuungs-Chat mit Nachrichtenliste und Realtime-Grundlage
- Privater Kennenlern-Chat für offene und angenommene Kontaktanfragen; separate `contact_messages`-Tabelle, ursprüngliche Anfrage automatisch als erste Nachricht, Zugriff ausschließlich für die beiden Beteiligten
- Gefahrenmeldung, Gefahrenradar, Foto-Upload, Zeit-/Dringlichkeitsfilter, Realtime-Aktualisierung und Moderationsansicht
- Rich-Push-Kategorien mit internen Deep-Links für Gefahren- und Vermisst-Tier-Warnungen
- Admin-Zugangspunkt „Administration“ im Profil/Header; sichere Gefahrenmoderation für Admins
- Helfer:innen-Verfügbarkeiten mit Mehrfachauswahl beliebiger Wochentage und Zeit-Dropdowns in 30-Minuten-Schritten
- Helfer:innen-Verfügbarkeiten mit Auswahl einzelner Tage oder „Alle Tage“; mehrere ausgewählte Tage werden als eigene Zeitfenster gespeichert
- Helfer:innen-Verfügbarkeiten mit unterstützten Tierarten (Hund, Katze, Kleintiere, Vogel und andere)
- Profilfoto-Upload, Kurzvorstellung und frei editierbare Profil-/Standortangabe
- PLZ als Pflichtfeld im Profil; gespeichert werden ausschließlich fünfstellige deutsche Postleitzahlen
- Deutschlandweite Nutzung ohne Pilotregion- oder PLZ-Beschränkung; Web-Standortwahl per hochgenauer Browser-Geolokalisierung und manueller Ort-/PLZ-Suche
- Dringende Betreuungsanfragen mit Betreuungsnotizen und serverseitiger Kennzeichnung
- Unverbindliche Kontaktanfragen an verifizierte Helfer:innen vor einer Betreuung
- Nach Annahme einer Kontaktanfrage direkter Übergang von Mobile und Web zu „Betreuung anfragen“
- Meldung von Fake-Profilen, Spam, Belästigung und sonstigen Verstößen direkt aus Helferprofilen
- Serverseitig geschützte Nutzer:innen-Meldungen mit Duplikatschutz und Admin-Moderationsstatus
- Sicherheitsbestätigung vor der ersten Betreuung mit Empfehlung eines persönlichen Probetreffens
- Hinweise zu Haftung, Versicherungsschutz, ehrenamtlicher Gegenseitigkeit und möglichen Folgen von Geldzahlungen
- Technische Entwürfe für Nutzungsbedingungen und Datenschutzhinweise in Web und Mobile
- Community-Events mit Erstellung, Teilnahme vormerken/zurücknehmen, Teilnehmerübersicht und Moderation
- Vermisste-Tiere-Meldung, eigene Suchmeldungen, Status „gefunden“ und Vermissten-Radar
- Hintergrund-/Foreground-Tracking-Service mit Expo-Background-Location-Task, Geofence-Sicherheitszone,
  serverseitiger Positions-/Telemetrie-Synchronisierung und Web-Live-Tracking
- Persistente lokale Tracking-Queue für Offline-Positionen mit Wiederholung nach Netzrückkehr und Bereinigung nach erfolgreicher Synchronisierung
- Geofence-Zustandsautomat für genau eine Exit-Benachrichtigung pro Verlassen; erneutes Betreten aktiviert den nächsten Alarm
- Native QR-Scanner-Route `/scan` für freigegebene PfotenNetz-Notfallkarten mit strikter URL-Prüfung, Kamera-Berechtigungsfluss und nativer öffentlicher Kartenansicht mit SecureStore-Offline-Fallback
- Plattformgetrennte Native-/Web-Implementierungen für Geofence, Hintergrund-Tracking, Provider und Theme; native APIs werden im Browser nicht mehr geladen
- Expo-Web-Konfiguration mit Metro-Bundler, statischer Ausgabe, deutscher Sprache und Deep-Link-Schema `pfotennetz`
- EAS-Profile für Development-Builds, interne Preview-Verteilung und Production-Builds mit automatischer Versionsnummer
- Lokales Expo-Prebuild mit nativer Android-Projektstruktur und Gradle-Build ohne EAS-Warteschlange
- Lokale Android-Release-Signierung mit separatem PfotenNetz-Upload-Key für Google-Play-AABs
- Verbindlicher Release-Standard: Android-APK/AAB lokal über die vorhandene Expo-/Android-/Gradle-Toolchain bauen und das AAB direkt per Google-Play-API hochladen; EAS Cloud wird für den Release nicht verwendet

### Umgesetzt – Web-App

- Authentifizierte Desktop-Dashboard-Shell
- `/explore`: Helfer:innen-Karte und Radius-Suche
- `/explore`: Helfer:innen-Karte, Radius-, Tierart-, Betreuungsart- und Wochentagsfilter
- `/legal/terms` und `/legal/privacy`: technische Entwürfe für Nutzungsbedingungen und Datenschutz
- `/hazard/radar`: Desktop-Gefahrenradar mit Standort, Pins und Filtern
- `/hazard/report` und `/hazard/[id]`: Gefahrenmeldung und Details
- `/bookings`: Betreuungsübersicht
- `/booking/[id]`: Betreuungsdetail mit Statusaktionen und Chat-Einstieg
- `/chat/[bookingId]`: Web-Chat mit Text-, Foto- und Medienanzeige
- `/chat/contact/[contactRequestId]`: privater Kennenlern-Chat zwischen Suchenden und Helfer:innen
- Dashboard-QR-Code zur mobilen App mit der Beschriftung „PfotenNetz App · Version 0.0.9“; der QR-Code und der direkte Play-Store-Link verwenden dasselbe Ziel (Download-Link Web: https://play.google.com/store/apps/details?id=app.pfotennetz&pli=1, führt zum geschlossenen Test)
- `/profile`: Profil und Zeitbank-Verlauf
- `/profile`: vollständige Bearbeitung von Anzeigename, Telefon, PLZ, Kurzvorstellung, Suchradius und Benachrichtigungen
- `/profile`: PLZ ist auf Web und Mobile ein Pflichtfeld und wird vor dem Speichern serverseitig validiert
- Web und Mobile verwenden für den Erstellungsfluss einheitlich die Bezeichnung „Neue Betreuung buchen"
- Web und Mobile erlauben in den Helfer:innen-Verfügbarkeiten einzelne Wochentage sowie die Sammelauswahl „Alle Tage"
- `/account/delete`: nicht in der Hauptnavigation aufgeführte Seite zur dauerhaften Selbstlöschung des Accounts; Bestätigung per Checkbox und Eingabe `LÖSCHEN`
- `/explore`: „Profil melden“ mit Meldegrund und optionaler vertraulicher Beschreibung
- `/admin/reports`: Admin-Queue zur Prüfung, Verwerfung und Bearbeitung von Nutzer:innen-Meldungen
- Anmeldung mit „Passwort vergessen?“, Reset-E-Mail und sicherer Passwortvergabe unter `/reset-password`
- `/pets`: Tierprofile mit Anlegen/Bearbeiten, Tierfoto-Upload, Aktiv-/Pausiert-/Verstorben-Status, strukturierten Gesundheitsdaten und Notfallkarten-Aktionen
- `/pets/[petId]/emergency`: Web-Notfallkarte mit sicherem 30-Tage-Link, Teilen/Kopieren und sofortigem Widerruf
- `/missing` und `/missing/[id]`: Vermisst-Tier-Meldung per Browserstandort, Übersicht, Statuswechsel, Sichtungsverlauf und Foto-Upload
- `/tracking`: Betreuung-/Tracking-Übersicht mit direktem Web-Chat-Einstieg
- `/community`: kommende Community-Events, Event-Erstellung und Teilnahme
- `/home`: authentifizierte Web-Startseite als zentraler Einstieg in Dashboard, Gefahren, Vermisstmeldungen und Community
- `/`: öffentliche Web-Einstiegsseite mit Weiterleitung in den authentifizierten Bereich
- `/community/moderation`: Admin-Queue für Community-Events mit Freigabe und Ausblenden
- `/hazard/moderation`: Admin-Moderation aktiver Gefahrenmeldungen
- Root-`.env`-Laden für den Web-Build im Monorepo
- Next.js-Produktionsbuild als Standalone-Ausgabe mit vorbereitetem Docker-Container hinter Caddy auf `pfotennetz.app`
- Deployment-Dokumentation, Docker-Compose-Datei und Caddy-Konfiguration unter `deployment/`; der read-only Standalone-Container erhält einen beschreibbaren Next.js-Cache für Bildoptimierung, Paperless bleibt auf Port 8000 unverändert
- Direkter Produktionsdeploy per SSH auf den Mini-PC `192.168.188.42` (hier `hagen@192.168.188.42`); Web-Container `pfotennetz-web` hinter Caddy auf `https://pfotennetz.app`

### Qualitätsstand

- Repository-Typecheck: erfolgreich
- Mobile-Lint: erfolgreich
- Web-Typecheck und Web-Lint: erfolgreich
- Mobile-Typecheck und Mobile-Lint: erfolgreich
- Supabase-Tests: 90 erfolgreich
- Mobile-Tests: 67 erfolgreich
- Repository-Lint: erfolgreich
- Web-E2E: **18/18 erfolgreich**, inklusive Passwort-Reset-Route, authentifizierten Tier-, Betreuungs-, Chat-, Medien- und Kontaktanfrage-Flüssen, Offline-Notfallkarten-Smoke-Test sowie Community-Moderation und Web-Notfallkartenroute
- Web-Build: erfolgreich
- Web-QR-Code-Beschriftung: auf „PfotenNetz App · Version 0.0.9“ aktualisiert; Web-Typecheck, Lint und Tests erfolgreich
- Web-Produktivdeploy: neuer Stand per SSH auf `192.168.188.42` übertragen, Container/Caddy validiert und `https://pfotennetz.app` anschließend mit HTTP 200 geprüft
- Web-Asset-Checks: Next.js-CSS mit HTTP 200 und Logo mit HTTP 200 ausgeliefert; der anfängliche ungestylte Fallback durch den fehlenden beschreibbaren Cache ist behoben
- Lokale Android-Toolchain: Android Studio/SDK, Java 21, Expo-Prebuild und Gradle-Wrapper eingerichtet; lokale APK-/AAB-Erzeugung ist der verbindliche Standard
- Lokaler Android-Release-Build am 12.10.2026 verifiziert: `app:assembleRelease` erfolgreich (`BUILD SUCCESSFUL in 4m 48s`), signierte APK unter `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`
- Expo-Android-Bundle: erfolgreich erzeugt
- Web-Deployment-Vorbereitung: Next.js-Standalone-Build, interner Container-Port 3000 sowie Caddy-Reverse-Proxy-Konfiguration dokumentiert
- Android-Development-Build: erfolgreich erzeugt, installiert und mit einem nativen Login-/Dashboard-Smoke-Test auf dem verbundenen Gerät geprüft; EAS Cloud bleibt wegen des ausgeschöpften Free-Tier-Kontingents optional
- Android-Login-Smoke: leerer lokaler Zustand ohne Fingerprint-Angebot und ohne blockierenden Ladezustand geprüft
- Remote-Migrationen bis `072_fix_contact_notification_delivery.sql` sowie `20261012120000_contact_request_private_chat.sql` und `20261012121500_seed_contact_chat_message.sql` produktiv angewendet; der private Kontaktchat besitzt eine eigene Tabelle und RLS-Zugriffskontrolle

### Verbindlicher Android-Build-Ablauf

Der Android-Build wird dauerhaft **lokal** erzeugt. EAS Cloud wird nicht automatisch
verwendet und darf nur bewusst als optionale Ausnahme gestartet werden. Grund ist das
begrenzte kostenlose EAS-Monatskontingent; ein fehlgeschlagener oder nicht verfügbarer
EAS-Build ist daher kein Grund, den Release-Prozess zu ändern.

Voraussetzungen sind Android SDK/ADB, Java 21 und der native Expo-Prebuild unter
`apps/mobile/android`. Die verbindlichen PowerShell-Befehle für Release-Artefakte sind:

```powershell
Set-Location apps/mobile/android
./gradlew.bat app:assembleRelease   # installierbare APK
./gradlew.bat app:bundleRelease     # Google-Play-AAB
```

Nach Änderungen an Expo-Konfiguration oder nativen Abhängigkeiten wird vorher aus
`apps/mobile` der native Stand aktualisiert:

```powershell
Set-Location apps/mobile
pnpm exec expo prebuild --platform android
```

Der Prebuild setzt `build.gradle` auf Expos Vorlage zurück, die das Release mit dem
Debug-Key signiert – Google Play lehnt ein so signiertes AAB ab. Deshalb hängt der
Config-Plugin `apps/mobile/plugins/with-release-signing.js` den Release-Signing-Block
wieder an und liest die Zugangsdaten aus `~/.gradle/gradle.properties`:

```properties
PFOTENNETZ_UPLOAD_STORE_FILE=C:/Users/<user>/.android/pfotennetz-eas-upload.jks
PFOTENNETZ_UPLOAD_STORE_PASSWORD=…
PFOTENNETZ_UPLOAD_KEY_ALIAS=…
PFOTENNETZ_UPLOAD_KEY_PASSWORD=…
```

Fehlt eine dieser Zeilen, bricht der Build mit einer `GradleException` ab. Nach dem Build
lässt sich die Signatur prüfen (erwartet: `SHA1: 47:48:9A:…`):

```powershell
& "$env:JAVA_HOME\bin\keytool.exe" -printcert -jarfile apps/mobile/android/app/build/outputs/bundle/release/app-release.aab
```

Die lokale APK liegt anschließend unter
`apps/mobile/android/app/build/outputs/apk/release/app-release.apk` und kann mit
`adb install -r` auf einem Testgerät installiert werden. `build:android:dev` und
`build:android:preview` bleiben für ältere Development-/Fallback-Abläufe vorhanden;
für den Release wird kein EAS-Server verwendet.

Das lokale AAB wird direkt zur Google-Play-Android-Publisher-API hochgeladen:

```powershell
Set-Location apps/mobile
pnpm upload:android:local
```

Der lokale Service-Account `pfotennetz-play-upload@pfotennetz.iam.gserviceaccount.com`
mit seinem passenden JSON-Schlüssel muss in der Play Console für `app.pfotennetz`
freigeschaltet sein. Die frühere Seite „Einrichten → API-Zugriff“ existiert nicht mehr,
und ein Google-Cloud-Projekt wird auch nicht mehr mit dem Entwicklerkonto verknüpft.
Stattdessen wird der Service-Account unter **Nutzer und Berechtigungen → Neue Nutzer
einladen** wie ein Teammitglied eingetragen: E-Mail aus `client_email` des JSON-Schlüssels,
App-Berechtigungen „App-Informationen ansehen“ und „Release auf Test-Tracks verwalten“.
Eine Bestätigung ist nicht nötig, Service-Accounts haben kein Postfach; die Freigabe greift
nach wenigen Minuten. Fehlt sie, antwortet die API trotz gültigem Token mit HTTP 403
(`The caller does not have permission`).

Der `versionCode` muss bei jedem Upload höher sein als jeder jemals veröffentlichte Wert –
Google führt die Versionshistorie mit der App weiter, auch nach einem Wechsel des
Play-Console-Kontos. Version 0.4.1 nutzt deshalb `versionCode` 47, weil 46 noch im
übertragenen Konto veröffentlicht wurde. Falls der Schlüssel an einem anderen Ort liegt,
wird der Pfad über `GOOGLE_PLAY_SERVICE_ACCOUNT_KEY_PATH` gesetzt. Der AAB-Upload erfolgt über den Google Play Store (https://play.google.com/store/apps/details?id=app.pfotennetz, geschlossener Test, Track `alpha`) und überträgt weder das AAB noch Zugangsdaten an Expo.

Der Build wurde erfolgreich verifiziert. Dabei wurden lediglich CMake-Warnungen zu
langen Windows-Pfaden sowie Gradle-Hinweise zu künftig entfernten Features ausgegeben;
beide haben den Release-Build nicht verhindert.

### Noch nicht vollständig umgesetzt

- Vollständige Geocoding-Abdeckung sowie flächendeckende Straßenkartenfunktionen
- Vollständige native Hintergrund-/Geofence- und Broadcast-Abnahme auf echten Geräten; Offline-Queue und Exit-Deduplizierung sind implementiert, Basis-Smokes und Offline-Smoke sind erfolgt, GPS-/Geofence-Simulation und Push-Zustellung stehen noch aus
- QR-/Offline-Notfallkarten-Tests auf realen Android-/iOS-Geräten; der QR-Scanner ist implementiert, die Geräteabnahme steht noch aus
- Tasso-Anbindung und automatische Vermisst-Tier-Synchronisierung (vorerst zurückgestellt)
- Lokale WhatsApp-Gruppen-Bridge für Vermisstmeldungen (vorerst zurückgestellt)
- Rich-Push-Lockscreen mit Ausweichroute und Entwarnungsaktion
- Native Voice-Notes, Anruf-/Video-Funktionen und Ende-zu-Ende-Verschlüsselung im Chat
- SmartLock, Haftpflicht-/Schutzgarantie- und Tierarzt-/Polizei-Integrationen
- Erweiterte Community-Moderation und produktive Event-Moderationsrichtlinien
- Native Passkeys bleiben ein PoC; der Development Build ist vorhanden, eine vollständige Geräteabnahme steht noch aus
- Rechtstexte sind technische Entwürfe und benötigen Betreiberangaben sowie Rechtsprüfung
- Web-Parität ist noch nicht vollständig: einige native Sonderfunktionen fehlen noch im Web
- Kontaktanfragen können auf Mobile und Web erstellt, angenommen, abgelehnt oder storniert werden; der private Kennenlern-Chat ist auf Mobile und Web umgesetzt, Backend- und Web-Flows sind getestet, die produktive Push-/Antwort-/Chat-Abnahme auf echten Geräten bleibt noch offen
- Urlaubspflege mit expliziten Betreuungsoptionen „bei der Halterin/dem Halter zu Hause“ (Besuche oder temporärer Helper-Einzug) oder „beim Helper zu Hause“ (zeitweiser Tieraufenthalt) auf Web und Mobile; der gewählte Ort wird in der Betreuung gespeichert und nur den Beteiligten angezeigt
- Nachbarschafts-Tauschbörse auf Web und Mobile: Tierfutter, Zubehör und Utensilien zu verschenken, zu tauschen, zu verkaufen oder zu suchen; Suche nach Freitext, Kategorie und Angebotsart, sichere Interessenanfrage ohne Veröffentlichung privater Kontaktdaten

---

## 1. Executive Summary & Plattform-Konzept

**PfotenNetz** verbindet Tierhalter, ehrenamtliche Nachbarschaftshelfer und tiermedizinische Notdienste in einem dezentralen, vertrauensbasierten Netzwerk.

### Kern-Säulen der Plattform:

1. **Hyperlokale Sicherheit & Gefahrenwarnung (Broadcast < 60s):** Echtzeit-Meldung von Gefahren (z. B. Giftköder, Glasscherben, aggressive Tiere) mit Geofencing, Fotovalidierung und Push-Alarmierung im 1,5 km Nachbarschafts-Radius.
2. **Ehrenamtliches Zeitbank-System (Solidaritäts-Zyklus):** Tausch von Betreuungszeiten („1 Nachbarschaftsstunde pro Walk“) ohne kommerziellen Druck, ergänzt durch Treuhand-Schlüsselboxen und eine 2.500 € Nachbarschafts-Schutzgarantie.
3. **Live-Tracking & P2P-Transparenz:** GPS-basiertes Gassi-Tracking mit Telemetrie (Distanz, Pausen, Geschäfte, Trinkzeiten) und integriertem 1:1 Foto-Chat.
4. **Digitale Notfall-Infrastruktur:** 24/7 Notfallakte mit Offline-Sync, Chip-ID, Tierarzt-Direktwahl und behördlicher Tasso-Kopplung bei vermissten Tieren.
5. **Barrierefreiheit (WCAG 2.1 AA):** Strikte Kontrastverhältnisse (> 5.2:1), Tastaturbedienbarkeit mit Fokus-Ringen, ARIA-Live-Regionen für Tracking & Chat und min. 44x44 px Touch-Targets.

---

## 2. Globale Navigations- & Shell-Architektur

### A. Mobile App (Navigation Shells)

- **Mobile Tab Shell (Hauptnavigation):**
  - `Nachbarschafts-Feed` (Home / Dashboard)
  - `Entdecken` (Nachbarschaftskarte, Helfer- & Tiersuche)
  - `Anfragen` (Laufende Betreuungen, GPS-Tracking & Historie)
  - `Profil` (Zeitbank-Konto, Einstellungen, Radius-Filter & Notfallakten)
- **Mobile Stack Shell (Modal / Sub-Flows):**
  - Schlanke Header-Leiste mit Zurück-/Schließen-Aktion (`<button aria-label="Zurück">`) ohne störende Bottom-Tab-Bar für maximale Fokus-Fläche (z. B. im 3-Schritt-Gefahrenmelder oder 1:1 Chat).
- **Mobile Blank Shell:**
  - Vollbild-Darstellung für native System-Events (Lockscreen Rich Push Notification).

### B. Desktop Web-Portal (Widescreen Shell — 1440px)

- **Top Navigation Bar:**
  - Logo & Brandmark (`PfotenNetz`)
  - Hauptreiter: `Dashboard`, `Nachbarschaftskarte & Helfer`, `Gefahren- & Notfall-Leitstelle`, `Betreuung & Live-Tracking`, `Community & Treff`
  - Community-Untermenü: `Community & Treffen`, `Tauschbörse für Tierbedarf`
  - Profil-Untermenü: `Profileinstellungen`, `Meine Tiere`
  - Standort-Badge mit hinterlegtem Tier-Zuhause
  - Zeitbank-Guthaben Pill (`14,5 Std. Zeitbank`)
  - Profil-Avatar & Schnelleinstieg
- **Globaler Footer:**
  - Statusanzeige: `Nachbarschafts-Netzwerk aktiv (18 Notfall-Helfer bereit)`
  - Vertrauenssiegel: `Verifiziertes Nachbarschafts-Netzwerk mit Nachbarschafts-Garantie & Tierhaftpflichtschutz`
  - Rechtliches: `Impressum & Datenschutz`, `Nachbarschafts-Statuten`, `© 2024 PfotenNetz e. V.`

---

## 3. Detaillierte Seitenbeschreibung aller Screens

### Flow 00: System-Architektur & Leitstand

#### Screen 00: PfotenNetz — Visuelle User-Flow- & System-Architektur (Desktop)

- **Route:** `/architecture/overview`
- **Zielgruppe:** Produktmanagement, Entwickler, Rettungskräfte & Auditoren.
- **Beschreibung:** Ganzheitliche System- und Flow-Matrix aller nativen Mobile- und Web-Screens. Enthält SLA-Metriken (Broadcast < 60s, Key-Exchange via AES-256), interaktive Journey-Ketten, Trigger-Schleifen von Bürgerfund bis Entwarnung sowie die zentrale Design-Token-Matrix.

---

### Flow 01: Gefahren-, Melde- & Notfall-Kette

#### Screen 01: Gefahr melden: Schritt 1 (Art & Ort) (Mobile)

- **Route:** `/hazard/report/step-1`
- **Shell:** Mobile Stack
- **Beschreibung:** Erster Schritt des strukturierten Notfall-Meldeworkflows.
- **Komponenten & Features:**
  - Semantische Typ-Auswahl im `<fieldset>`: Giftköderverdacht, Glasscherben/Müll, Ausreißer/Freiläufer, aggressive Artgenossen, Wespen-/Eichenprozessionsspinner.
  - Hyperlokale GPS-Standortortung mit interaktivem Karten-Picker und Adress-Suchfeld (`Mauerpark Hauptweg`).
  - Barrierefreie Schrittanzeige (`Schritt 1 von 3: Art & Ort`).

#### Screen 02: Gefahr melden: Schritt 2 (Details & Foto) (Mobile)

- **Route:** `/hazard/report/step-2`
- **Shell:** Mobile Stack
- **Beschreibung:** Validierungs- und Dokumentations-Screen zur Vermeidung von Falschmeldungen.
- **Komponenten & Features:**
  - Kamera-Trigger & Drag-and-Drop Foto-Upload mit visueller Bildvorschau.
  - Automatische EXIF-Geodaten-Prüfung zur Verifikation der Vor-Ort-Anwesenheit.
  - Dringlichkeits-Stufen (Niedrig, Mittel, Akute Lebensgefahr).
  - Freitextfeld für Verhaltens- und Funddetails mit Screenreader-Label.

#### Screen 03: Gefahr melden: Schritt 3 (Vorschau & Veröffentlichen) (Mobile)

- **Route:** `/hazard/report/step-3`
- **Shell:** Mobile Stack
- **Beschreibung:** Letzte Freigabe- und Radius-Konfiguration vor dem P2P-Broadcast.
- **Komponenten & Features:**
  - Interaktive Radius-Simulation (500m, 1,0 km, 1,5 km Pufferzone).
  - Prognose-Badge: _„Erreicht ca. 248 Tierhalter in Echtzeit“_.
  - Verbindliche Bestätigungs-Checkbox für Richtigkeit nach Nachbarschafts-Statuten.
  - Primärer Notfall-CTA: `Gefahr jetzt veröffentlichen & Nachbarschaft warnen (Broadcast auslösen)`.

#### Screen 04: Gefahr gemeldet: Nachbarschafts-Dankeschön & Status (Mobile)

- **Route:** `/hazard/report/success`
- **Shell:** Mobile Stack
- **Beschreibung:** Bestätigungs- und Feedback-Screen nach erfolgreicher Meldung.
- **Komponenten & Features:**
  - Erfolgs-Hero mit animiertem Checkmark und Dank an den Melder.
  - Impact-KPIs: `248 Halter gewarnt`, `+15 Nachbarschafts-Karma gutgeschrieben`.
  - Status-Pill: _„An Prüf-Paten und Tierärztliche Notdienste weitergeleitet“_.
  - Schnell-Aktionen: _„Auf Nachbarschafts-Gefahrenradar ansehen“_ & _„Warnung via Messenger/QR teilen“_.

#### Screen 05: Sperrbildschirm: Nachbarschafts-Alarm Push-Notification (Mobile)

- **Route:** `/system/push-notification`
- **Shell:** Mobile Blank (OS-Lockscreen)
- **Beschreibung:** Systemweite Notfall-Push-Benachrichtigung mit höchster Prioritätsstufe.
- **Komponenten & Features:**
  - Rich-Push-Card mit Terracotta-Signalfarbe und Warn-Symbol.
  - Schlagzeile: _„NACHBARSCHAFTS-WARNUNG • Vor 2 Min.“_
  - Teaser-Text: _„Giftköderverdacht am Mauerpark (Spielplatz-Nähe). Bitte Ausweichroute nutzen!“_
  - Direkte Schnellaktion-Buttons: `Ausweichroute öffnen` und `Entwarnung melden`.

#### Screen 06: Nachbarschafts-Alarm Detail: Giftköderverdacht Mauerpark (Mobile)

- **Route:** `/hazard/detail/mauerpark-alert`
- **Shell:** Mobile Stack
- **Beschreibung:** Vollständige Krisen- und Detailansicht nach Klick auf die Warnmeldung.
- **Komponenten & Features:**
  - Hochauflösende Gefahrenkarte mit 150m roter Pufferzone und alternativer grüner Ausweichroute.
  - Peer-Verifikations-Leiste: 14 Stimmen (85% Entwarnungs-Konsens vs. 2 Restfunde).
  - Interaktives Community-Voting: Buttons `Bereich gesäubert` vs. `Gefahr besteht weiterhin`.
  - Direktwahl-Buttons: Tierarzt-Notruf Berlin (24/7) und Polizei-Abschnitt 15.

#### Screen 17: Nachbarschafts-Gefahrenradar (Mobile)

- **Route:** `/radar/overview`
- **Shell:** Mobile Tab / Stack
- **Beschreibung:** Interaktive Gesamtkarten-Übersicht aller gemeldeten Vorkommnisse.
- **Komponenten & Features:**
  - Vollflächige Vektorkarte mit differenzierten Pins (Rot: Akut, Gelb: In Prüfung, Grün: Entwarnt).
  - Filter-Chips nach Vorkommnis-Art und Zeitfenster (letzte 2h, 24h, 7 Tage).
  - Schwebende Schnellmelde-Taste für Spaziergänger vor Ort.

---

### Flow 02: Haustierbetreuung, Live-Tracking & Solidaritäts-Zyklus

#### Screen 07: Übersicht & Haustier-Dashboard (Mobile)

- **Route:** `/home/dashboard`
- **Shell:** Mobile Tab (Tab „Nachbarschafts-Feed“ aktiv)
- **Beschreibung:** Tägliche Schaltzentrale für den Tierhalter.
- **Komponenten & Features:**
  - Begrüßungs-Header mit Ort (`Kollwitz-Nachbarschaft`) und aktiven Online-Paten (24 Pfoten online).
  - Tier-Karte (Golden Retriever „Balu“) mit aktuellem Status (_„Entspannt zu Hause nach Mittagsrunde“_) und Medikamenten-Timer (Apoquel 16mg in 4h).
  - Schnellzugriff auf den digitalen Nachbarschafts-Notfallausweis mit QR-Code.
  - Nachbarschafts-Feed mit Posts von abgeschlossenen Spaziergängen, Nachbarschafts-Hilfegesuchen und Rudelrunden.
  - Pfotenschutz-Wetter-Widget: Anzeige der Asphalt-Temperatur (`21°C — Pfoten sicher`).

#### Screen 08: Karten-Feed & Tiersuche (Mobile)

- **Route:** `/explore/map-feed`
- **Shell:** Mobile Tab (Tab „Entdecken“ aktiv)
- **Beschreibung:** Geo-basierte Suche nach Helfern, Spielpartnern und Notapotheken.
- **Komponenten & Features:**
  - Kartenausschnitt mit Standort-Radius (1,0 km) und Helfer-Pins.
  - Filter-Pills: `Hundeerfahren`, `Sachkundenachweis`, `Heute verfügbar`, `Schlüsselübergabe SmartLock`.
  - Horizontales Karussell mit geprüften Helfer-Karten inkl. Trust-Badges und Bewertungssternen.

#### Screen 09: Helfer-Detail & Betreuung: Jonas K. (Mobile)

- **Route:** `/sitter/jonas-k`
- **Shell:** Mobile Tab / Stack
- **Beschreibung:** Vertrauensprofil und verbindlicher Betreuungs-Handschlag.
- **Komponenten & Features:**
  - Verifizierter Helfer-Header: 4.9 Sterne, 42 Walks, Sachkundenachweis & Tiernothelfer-Zertifikat.
  - Betreuungsdetails: Abrechnung über das faire Zeitbank-System (1 Zeitbankstunde für 45–60 Min. Walk).
  - SmartLock-Treuhand-Depot: Schlüsselabholung kontaktlos und versichert freigegeben.
  - Betreuungs-CTA: `Betreuung verbindlich anfragen (1 Std.)` abgesichert durch 2.500 € Nachbarschafts-Schutzgarantie.

#### Screen 10: Anfragen & Status-Tracking (Gassi-GPS & Chat) (Mobile)

- **Route:** `/tracking/live-walk`
- **Shell:** Mobile Tab (Tab „Anfragen“ aktiv)
- **Beschreibung:** Echtzeit-Telemetrie und Statusüberwachung während eines aktiven Spaziergangs.
- **Komponenten & Features:**
  - Live-GPS-Karte mit gelaufener Route im Mauerpark und Positions-Pin von Helfer & Hund.
  - Telemetrie-Bar: Gelaufene Distanz (`1,8 km`), Geschäftszähler (`2x Häufchen`), Tempo (`Schnüffeln`).
  - Dynamische Fortschrittsleiste der gebuchten Zeit (`22 / 45 Min`).
  - Barrierefreie ARIA-Live-Region für automatische Sprachausgabe neuer Meilensteine.
  - Notfall-Split-Buttons: `Live-Standort teilen` & `Tiernotruf kontaktieren`.

#### Screen 11: Interner Chat: Sarah & Jonas (Balu) (Mobile)

- **Route:** `/chat/booking-8429`
- **Shell:** Mobile Stack
- **Beschreibung:** Ende-zu-Ende verschlüsselte 1:1 Kommunikation zwischen Besitzer und Betreuer.
- **Komponenten & Features:**
  - Chat-Header mit Anruf- und Video-Option sowie Walk-Kurzstatus.
  - Strukturierter Nachrichtenverlauf mit Zeitstempeln und Foto-Vorschau von unterwegs.
  - Quick-Reply-Vorschläge (_„Danke Jonas! ❤️“_, _„Gibt es Probleme?“_, _„Wasser gegeben?“_).
  - Barrierefreie Eingabezeile mit Bild-Upload, Audio-Voice-Note und Senden-Taste (> 44 px).

---

### Flow 03: Community, Vertrauen & Schwarm-Sicherheit

#### Screen 12: Notfall: Kater Felix vermisst (Mobile)

- **Route:** `/missing/felix-sos`
- **Shell:** Mobile Stack
- **Beschreibung:** Hyperlokales Such-Radar für entlaufene Haustiere.
- **Komponenten & Features:**
  - SOS-Signalfarbe mit Steckbrief-Foto, Rasse, Chip-Nummer und Merkmalen.
  - 3 km Nachbarschafts-Suchpolygon mit Markierung des Entlauf-Ortes und bestätigten Sichtungen.
  - Sichtungs-Melde-CTA mit Direkt-Upload für Nachbarn vor Ort.
  - Automatische Synchronisation mit der Tasso-Zentraldatenbank.

#### Screen 13: Tier-Notfallakte: Balu (Mobile)

- **Route:** `/pet/balu/emergency-card`
- **Shell:** Mobile Stack
- **Beschreibung:** Digitale Patienten- und Notfallkarte für Fremdbetreuer und Kliniken.
- **Komponenten & Features:**
  - QR-Code für den sekundenschnellen Scan durch Tierrettung oder Tierarzt ohne Login.
  - Kritische Gesundheitsdaten: Vorerkrankungen, Medikamente (Dosierung), Futterallergien.
  - Tierarzt-Direktkontakt mit Adress-Navigation und hinterlegter Versicherungsnummer.
  - Offline-Verfügbarkeit auf dem Gerät für den Funkloch-Einsatz.

#### Screen 14: Nachbarschafts-Treff & Playdates (Mobile)

- **Route:** `/community/playdates-and-meet`
- **Shell:** Mobile Stack
- **Beschreibung:** Soziale Vernetzung, Gruppenaktivitäten und Nachbarschaftshilfe.
- **Komponenten & Features:**
  - Event-Kalender: Regelmäßige Termine wie die _„Sonntags-Rudelrunde im Mauerpark“_.
  - Teilnehmer-Avatare mit Angabe der verträglichen Hunderassen.
  - Nachbarschafts-Tauschbörse für Zubehör (z. B. Transportboxen, Hundemäntel, Futterspenden).
  - Forum für saisonale Nachbarschafts-Themen (z. B. Schattenrouten bei Sommerhitze).

#### Screen 15: Nachbarschafts-Sicherheit & Verifizierung (Mobile)

- **Route:** `/trust/verification`
- **Shell:** Mobile Stack
- **Beschreibung:** 4-Stufen Vertrauens- und Sicherheitsnachweis für alle Mitglieder.
- **Komponenten & Features:**
  - Status-Dashboard: Aktuell erreichtes Level (z. B. _„Stufe 4 von 4: Gold Trust Level“_).
  - Verifikations-Kriterien: Personalausweis (eID), Tierhalterhaftpflicht-Nachweis, polizeiliches Führungszeugnis.
  - Peer-Bürgschaften: Bestätigung der Zuverlässigkeit durch mindestens 3 bestehende Nachbarn.

#### Screen 16: Profil & Nachbarschafts-Einstellungen (Mobile)

- **Route:** `/user/settings`
- **Shell:** Mobile Tab (Tab „Profil“ aktiv)
- **Beschreibung:** Verwaltung des Benutzerkontos, Zeitbank-Salden und Schutzeinstellungen.
- **Komponenten & Features:**
  - Zeitbank-Kontoübersicht mit Historie der geleisteten und empfangenen Stunden.
  - Schieberegler für den persönlichen Nachbarschafts-Radius (500m bis 5 km).
  - Push-Notification-Präferenzen (Akute Gefahren, Gassi-Anfragen, Community-Events).
  - Theme-Umschaltung: Hell, Dunkel (Hoher Kontrast) und System-Automatik.

#### Screen 22: Urlaubspflege — Betreuungsort wählen (Mobile & Web)

- **Route:** `/booking/new`
- **Shell:** Mobile Stack / Desktop Portal
- **Beschreibung:** Erweiterung der Urlaubs- und Tagesbetreuung für längere Abwesenheiten. Vor dem Absenden wird eindeutig festgelegt, ob der Helper zum Tier nach Hause kommt oder das Tier während der Abwesenheit beim Helper wohnt.
- **Komponenten & Features:**
  - Auswahl `Bei mir zu Hause (Besuche)`, `Bei mir zu Hause – Helper zieht vorübergehend ein` oder `Beim Helper zu Hause` für Urlaubs- und Tagesbetreuung.
  - Zeitraum, Betreuungsnotizen, Vergütung und Sicherheitsbestätigung bleiben Teil derselben Betreuungsanfrage.
  - Der Betreuungsort wird als serverseitig geprüfte Eigenschaft (`care_location`) gespeichert und in Web-/Mobile-Betreuungsdetails angezeigt; der temporäre Einzug ist dabei eine ausdrückliche Opt-in-Auswahl.
  - Persönliches Kennenlernen, geschützter Chat sowie Hinweise zu Haftung und Versicherung vor der ersten Betreuung.

#### Betreuungsvorlagen — wiederkehrende Anfragen beschleunigen (Mobile & Web)

- **Route:** `/booking/new`
- **Beschreibung:** Wer regelmäßig dieselbe Betreuung anfragt, kann die aktuellen Formularwerte am Seitenende unter einem Namen als private Vorlage speichern.
- **Komponenten & Features:**
  - „Als Vorlage speichern“ übernimmt Tiere, Betreuungsart, Betreuungsort, Vergütung, Treffpunkt, Hinweise, Dringlichkeit und Sicherheitszone; Start und Ende werden bewusst nicht gespeichert.
  - Vorhandene Vorlagen erscheinen oben im Formular als Auswahlliste mit Kurzusammenfassung und lassen sich mit einem Klick übernehmen; nicht mehr aktive Tiere werden dabei übersprungen.
  - Ein erneutes Speichern unter demselben Namen aktualisiert die Vorlage. Löschen ist direkt in der Auswahlliste möglich.
  - Vorlagen sind privat (`booking_templates`, RLS nur für den/die Eigentümer:in) und nur beim Anlegen neuer Anfragen sichtbar, nicht beim Bearbeiten bestehender Anträge.

#### Individueller Zeitraum — Datumsbereich bleibt, Uhrzeit ist variabel (Mobile & Web)

- **Route:** `/booking/new`
- **Beschreibung:** Statt fester Uhrzeiten lässt sich beim Anlegen und Bearbeiten einer Anfrage der Zeitmodus `Individuell/variabel` wählen. Der Datumsbereich (von/bis) bleibt in beiden Modi Pflicht.
- **Komponenten & Features:**
  - Optionsfeld `Genaue Zeiten` / `Individuell/variabel` oberhalb der Zeitfelder; bei `Genaue Zeiten` erscheinen Beginn und Ende mit Uhrzeit, bei `Individuell/variabel` nur `Von (Datum)` und `Bis (Datum)`.
  - Variable Anfragen speichern den Datumsbereich als Tagesgrenzen (`time_mode = 'flexible'`, `start_at`/`end_at` von 00:00 bis 23:59 Ortszeit). Sichtbarkeit, Ablauf und Sortierung bleiben dadurch unverändert; die Anfrage läuft mit dem Bis-Datum aus.
  - Die genaue Uhrzeit wird nach der Zusage im Chat abgestimmt. Detail- und Listenansichten zeigen den Datumsbereich und den Hinweis `Uhrzeit individuell` bzw. `Abstimmung im Chat`.
  - Die Verfügbarkeitsprüfung (Uhrzeiten) entfällt für variable Anfragen, Umkreis- und Sicherheitsprüfungen bleiben bestehen. Bestehende Anfragen behalten `time_mode = 'fixed'`.

#### Betreuungsanfragen — regionale Freigabe und Adressschutz (Mobile & Web)

- Anbieter:innen und Helfer:innen müssen ihre konkrete Adresse als Pflichtangabe erfassen, um Anfragen zu veröffentlichen bzw. als Helfer:in freigeschaltet und gefunden zu werden. Sie dient der internen Standort- und Umkreisberechnung.
- Offene Anfragen werden verifizierten Helfer:innen freigegeben, die für das Gebiet des Anbieters registriert sind oder deren gespeicherter Standort innerhalb des für die Anfrage geltenden Radius liegt.
- Vor der Bestätigung sehen Helfer:innen nur eine räumlich vergröberte Lage und – sofern verfügbar – die Entfernung; weder die konkrete Adresse noch exakte Kartenkoordinaten werden offengelegt.
- Der Anbieter sieht vor der Bestätigung ebenfalls keine exakte Helferadresse. Nach Annahme durch einen Helfer chatten beide Beteiligten; der Anbieter kann den Helfer anschließend bestätigen oder ablehnen.
- Konkrete Adressen werden nur den Beteiligten einer bestätigten Betreuung zugänglich. Zugriff auf Adressen und genaue Koordinaten ist serverseitig zu beschränken; öffentliche Profil- und Suchdaten dürfen sie nicht enthalten.
- Die genaue Adresse und der genaue Standort sind personenbezogene Daten und unterliegen Zweckbindung, Zugriffsschutz und den festgelegten Aufbewahrungsfristen.

#### Screen 23: Nachbarschafts-Tauschbörse (Mobile & Web)

- **Route:** `/marketplace`
- **Shell:** Mobile Stack / Desktop Portal
- **Beschreibung:** Hyperlokaler Marktplatz für nicht mehr benötigtes Futter, Zubehör, Transport- und Pflegeutensilien.
- **Komponenten & Features:**
  - Angebotsarten `Zu verschenken`, `Tauschen`, `Verkaufen` und `Gesucht`.
  - Filter nach Angebotsart, Kategorie und Freitext; Kategorien umfassen Futter, Spielzeug, Zubehör, Transport, Pflege und Sonstiges.
  - Angebotserstellung mit Titel, Beschreibung, Zustand, optionalem Preis, Tauschwunsch und grobem Stadtteil/PLZ-Bereich.
  - Besitzer:innen können Einträge als erledigt markieren oder zurückziehen.
  - Geschützte Interessenanfrage innerhalb der Plattform; genaue Wohnadressen, Telefonnummern und E-Mail-Adressen werden nicht veröffentlicht.

#### Screen 24: Mehrtier-Betreuungsantrag (Mobile & Web)

- **Route:** `/booking/new`
- **Shell:** Mobile Stack / Desktop Portal
- **Beschreibung:** Ein Seeker kann mehrere aktive Tiere auswählen und sie mit identischem Zeitraum, Helper, Leistungsart, Betreuungsort, Vergütung und Hinweisen als einen gemeinsamen Antrag senden.
- **Komponenten & Features:**
  - Web-Auswahl als zugängliches Mehrfach-Dropdown mit Einzel-Checkboxen und Aktion `Alle Tiere auswählen`.
  - Mobile-Auswahl als Checkbox-Liste mit derselben `Alle`-Aktion.
  - Ein gemeinsamer `booking_group_id` verbindet die zugehörigen Tierzeilen; der Helper sieht sie in Übersicht und Detail als einen Antrag mit allen Tiernamen.
  - Annehmen, Ablehnen, Stornieren, Starten und Abschließen gelten atomar für die gesamte Gruppe; die eingegebene Vergütung wird bei einem Mehrtier-Antrag nur einmal als Gesamtpreis abgerechnet.
  - Separat abgesendete Suchanfragen erhalten keine gemeinsame Gruppe und erscheinen weiterhin als einzelne Anträge, auch wenn derselbe Seeker mehrere Tiere nacheinander verschiedenen Helpern zuweist.

---

### Flow 04: Desktop Web-Portale (1440px Widescreen)

#### Screen 18: PfotenNetz Web — Zentrales Nachbarschafts-Dashboard (Desktop)

- **Route:** `/web/dashboard`
- **Shell:** Widescreen Portal Shell
- **Beschreibung:** Großformatiges All-in-One Dashboard für Heimrechner und Tablets.
- **Komponenten & Features:**
  - **Linke Spalte:** Tierprofile („Meine Schutzlinge“), Medikamenten-Timer, digitaler Notfallausweis-Schnellaufruf und Pfotenschutz-Wetter.
  - **Mittlere Spalte:** Live-Feed mit Fotoberichten von Spaziergängen, Nachbarschafts-Gesuchen und Community-Events.
  - **Rechte Spalte:** Zeitbank-Konto (`14,5 Std.`), Trust-Level-Audit, 24/7 Notfallkontakt zur Tierklinik und SmartLock-Schlüsselbox-Verwaltung.

#### Screen 19: PfotenNetz Web — Nachbarschaftskarte & Helfer-Finder (Desktop)

- **Route:** `/web/map-explore`
- **Shell:** Widescreen Portal Shell
- **Beschreibung:** Großflächige Desktop-Kartenanwendung zur Helfer-Recherche und Tourenplanung.
- **Komponenten & Features:**
  - **Große interaktive Karte:** Filterbare Marker für Helfer, Gefahrenstellen, Playdates und Notfall-Apotheken.
  - **Radius-Stepper:** entfällt – sichtbar sind Helfer:innen, deren eigene Reisebereitschaft das Tier-Zuhause der suchenden Person erreicht.
  - **Rechtes Betreuungs-Panel:** Detaillierte Helfer-Biografie von Jonas K. mit Sachkundenachweis, Terminwahl und verbindlichem Betreuungsabschluss.

#### Screen 20: PfotenNetz Web — Gefahren- & Notfall-Leitstelle (Desktop)

- **Route:** `/web/emergency-hub`
- **Shell:** Widescreen Portal Shell
- **Beschreibung:** Professionelle Leitstellen- und Meldeansicht für Nachbarschafts-Paten und Tierhalter.
- **Komponenten & Features:**
  - **KPI-Header:** Sicherheitsstatus (_„Normal & Überwacht“_), Broadcast-Reichweite (_„< 60s Push-Garantie“_), 48 aktive Wächter online.
  - **Links — Melde-Panel:** Semantisches Erfassungsformular mit Fundort-Geocoding, EXIF-Beweisfoto-Upload und Auslöse-CTA.
  - **Rechts — Live-Audit & Notruf:** Laufende Entwarnungs-Prüfung im Mauerpark mit Community-Konsens (85%), alternativer Ausweichroute und 24/7 Direktwahlnummern.

#### Screen 21: PfotenNetz Web — Betreuungs-Manager, Live-Tracking & Chat (Desktop)

- **Route:** `/web/tracking-chat`
- **Shell:** Widescreen Portal Shell
- **Beschreibung:** Duale Schaltzentrale für paralleles GPS-Echtzeit-Tracking und Betreuer-Chat.
- **Komponenten & Features:**
  - **Links:** Vollwertiges Karten-Tracking mit Live-Pfad, Meilensteinen, Telemetrie und Geofence-Überwachung.
  - **Rechts:** Integrierter 1:1 Kommunikations-Stream mit Medien-Galerie, Schnellantworten und Zeitbank-Betreuungsfreigabe.

---

## 4. MCP-Manifest & Metadaten-Mapping

Jeder HTML-Screen ist im DOM für externe LLM-Agenten, Screenreader und MCP-Clients mit einheitlichen Daten-Attributen annotiert:

```html
<div
  class="screen-container"
  data-screen-id="SCREEN_XX"
  data-flow-id="flow-0X"
  data-flow-name="Name des Flows"
  data-label="Menschlich lesbarer Screen-Name"
  data-step="X/Y (falls Flow-Schritt)"
  data-role="Funktionale Aufgabe des Screens"
  data-device-type="mobile | desktop"
>
  <!-- Screen Content -->
</div>
```

---

## 5. Konformitäts- & Barrierefreiheits-Zertifizierung

| WCAG 2.1 Kriterium                     | Stufe  | Implementierung in PfotenNetz                                                                                                              | Status                |
| :------------------------------------- | :----- | :----------------------------------------------------------------------------------------------------------------------------------------- | :-------------------- |
| **1.4.3 Kontrast (Minimum)**           | AA     | Design-Tokens und zentrale UI-Komponenten berücksichtigen die definierten Kontrastwerte. Eine vollständige externe Prüfung steht noch aus. | Teilweise verifiziert |
| **1.1.1 Nicht-Text-Inhalt**            | A      | Bilder und Tierbilder erhalten im Web Alt-Texte; eine vollständige Mobile-/Web-Inventur steht noch aus.                                    | Teilweise verifiziert |
| **2.1.1 Tastaturbedienung**            | A      | Web-Buttons sind grundsätzlich tastaturbedienbar; eine vollständige Tastatur-Journey für alle Desktop-Flows fehlt.                         | Teilweise verifiziert |
| **2.4.7 Fokus sichtbar**               | AA     | Fokus-Styling ist in zentralen Web-Komponenten vorhanden; kein formaler WCAG-Abnahmetest durchgeführt.                                     | Teilweise verifiziert |
| **2.5.5 / 2.5.8 Touch Target**         | AA/AAA | Mobile-Komponenten verwenden große Touchflächen; formale Messung aller Screens steht noch aus.                                             | Teilweise verifiziert |
| **3.3.2 Beschriftungen & Anweisungen** | A      | Formulare besitzen Beschriftungen und Hinweise; die vollständige Screen-Matrix ist noch nicht abgedeckt.                                   | Teilweise verifiziert |
| **4.1.3 Statusmeldungen**              | AA     | Lade-, Fehler- und Mutationszustände sind vorhanden; `aria-live`-Abdeckung für Tracking/Chat ist noch offen.                               | Teilweise verifiziert |

> **Hinweis:** Die Tabelle ist keine formale WCAG-Zertifizierung. Für eine echte Konformitätserklärung sind ein manueller Screenreader-, Tastatur-, Kontrast- und Gerätetest erforderlich.

---

## 6. Offene Punkte und nächste Schritte

### Priorität 1 – Produktreife

1. OSRM-Routenberechnung ist im Web-Live-Tracking integriert; die mobile App bietet jetzt eine
   provider-neutrale Routenführung zum hinterlegten Treffpunkt über die installierte Karten-App bzw. den Browser.
2. Native Live-Tracking-Funktionen mit Geofence und Realtime-Broadcast sind technisch vorbereitet; der Development-Build ist vorhanden und Basis-Smokes sind erfolgt. Vollständige
   Android-Tests mit GPS-/Geofence-Simulation benötigen noch reproduzierbare Testpositionen. Development-Build-Profil und Ablauf stehen in
   `docs/android-device-testing.md`; die fachliche Abnahmematrix steht in `docs/phase-3-acceptance-plan.md`.
3. QR-/Offline-Notfallkarten-Cache ist jetzt gegen beschädigte Snapshots abgesichert und automatisiert getestet;
   Tests auf realen Android-/iOS-Geräten stehen noch aus.
4. Tasso-Anbindung und automatische Vermisst-Tier-Synchronisierung bleiben vorerst
   zurückgestellt; API-, Datenschutz- und Vertragsfreigabe sind im Abnahmeplan als
   Voraussetzung dokumentiert.
5. Rich-Push-Flows unterstützen jetzt auch die Safety-Aktionen „Ausweichroute öffnen“ und
   „Entwarnung melden“; Notification-Deep-Links und diese Aktionen müssen noch auf realen
   Android-/iOS-Geräten getestet werden.

### Priorität 2 – Plattformfunktionen

1. Native Geräte-/Development-Build-Tests für Push, Tracking, Geofence und QR mit reproduzierbaren GPS-Positionen durchführen; App-Start, Offline-Modus und Basis-Berechtigungen sind bereits geprüft, die Testmatrix ist dokumentiert.
2. Authentifizierte Web-Betreuungs-, Chat- und Medienflüsse sind mit isolierten Testkonten als E2E-Test abgedeckt; echte Staging-Testkonten ergänzen. Rollen und Reset-Regeln sind dokumentiert.
3. Native Passkeys in einem Expo-Development-Build validieren; die Abnahmeschritte sind dokumentiert.
4. Authentifizierte Playwright-/Detox- und native Gerätetests sowie CI-Checks für die Hauptjourneys ausbauen; die Web-Playwright-Suite läuft jetzt verpflichtend nach dem Build in CI.
5. Kontaktanfragen mit Push-Benachrichtigungen, Antwortstatus und anschließendem Chat auf echten Geräten abnehmen; Web-Antwortstatus ist im E2E-Flow abgedeckt, Datenbanktrigger und kontrollierte RPCs sind implementiert.

### Priorität 3 – Integrationen und Betrieb

1. SmartLock, Tierarzt-/Polizei-Direktwahl und Versicherungsprozesse fachlich spezifizieren;
   Tasso bleibt bis zu einer späteren Produktentscheidung zurückgestellt.
   Eine mögliche WhatsApp-Share-/Moderations-Bridge für lokale Gruppen bleibt
   ebenfalls bis zu einer späteren Produktentscheidung zurückgestellt.
2. Apple-Team-ID und Android-SHA256-Fingerprints für die `.well-known`-Endpoints konfigurieren.
   Die Apple-Association- und Android-Assetlinks-Endpunkte validieren die Werte bereits und
   antworten bis zur Konfiguration mit `503` statt unvollständige Verknüpfungen auszuliefern.
3. Supabase-Typen regelmäßig aus dem Remote-Schema generieren und in CI validieren.
   Dafür ist jetzt ein wöchentlicher bzw. manueller `Supabase type drift`-Workflow vorhanden;
   es fehlen nur noch die Repository-Secrets `SUPABASE_ACCESS_TOKEN` und `SUPABASE_PROJECT_REF`.
4. Datenschutz-, Standort- und Aufbewahrungskonzept für GPS, Fotos, Notfall- und Verifizierungsdaten finalisieren.
   Ein technischer Arbeitsstand mit Fristen und Löschleitplanken liegt jetzt unter
   `docs/data-retention.md`; Rechtsprüfung und produktive Löschjobs stehen noch aus.

### Aktueller technischer Referenzstand

- Gefahrenmeldungen werden aktuell sofort als `active` veröffentlicht und nach Ablauf ausgeblendet.
- „Bereich gesäubert“ und „Gefahr besteht weiterhin“ werden über den authentifizierten RPC
  `record_hazard_sighting` gespeichert.
- Öffentliche Notfallkarten verwenden widerrufbare SHA-256-Tokens; private Medien werden über kurzlebige
  Signed URLs ausgeliefert.
- Push-Präferenzen, Tracking-Positionen, Distanz und Dauer werden serverseitig berücksichtigt bzw. berechnet.
- Letzte angewendete Remote-Migration: `068_owner_home_helper_live_in.sql`
- Remote angewendet: `050_original-requirements.sql` bis `068_owner_home_helper_live_in.sql`
- Letzter Remote-Commit: nicht Bestandteil dieses lokalen Standabgleichs
- Bewusst nicht überschreiben: `packages/supabase/src/auth/index.ts`, `supabase/config.toml`

### Supabase Data API Grants für Tabellen

- Supabase ändert ab dem 30.10.2026 das Verhalten für neu angelegte Tabellen im Schema `public`: Data-API-Zugriff wird nicht mehr automatisch gewährt. Betroffen sind insbesondere neue Tabellen, Preview-Branches und lokale Neuaufbauten mit `supabase db reset`; bereits bestehende Tabellen im laufenden Projekt behalten ihre aktuellen Grants.
- Die Migrationen enthalten bereits explizite Grants für einige Tabellen, aber nicht für alle angelegten Tabellen. Vor neuen Tabellenmigrationen und vor Neuaufbauten daher prüfen, dass jede über die Data API benötigte Tabelle explizite Tabellenrechte erhält.
- Grants jeweils in derselben Migration wie das zugehörige `CREATE TABLE` eintragen. Rechte nach tatsächlichem Zugriff und den RLS-Policies vergeben; `anon` nur dann freigeben, wenn anonymer Zugriff vorgesehen ist. Das allgemeine Supabase-Beispiel (`anon`: `SELECT`; `authenticated`/`service_role`: CRUD) nicht ungeprüft pauschal auf alle Tabellen anwenden.
- Für die bestehenden Tabellen des laufenden Produktivprojekts ist aufgrund dieser Änderung keine sofortige nachträgliche Grant-Migration nötig. Die Data-API-Exposition zusätzlich in den Supabase-Projekteinstellungen prüfen.
