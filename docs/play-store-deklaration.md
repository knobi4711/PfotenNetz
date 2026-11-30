# Play-Store-Deklaration: Hintergrundstandort und Inhaltsbewertung

Diese Datei ist die verbindliche Vorlage für die Play-Console-Einreichung. Abweichungen
zwischen Deklaration, In-App-Hinweis, Datenschutzhinweisen und tatsächlichem App-Verhalten
sind der häufigste Ablehnungsgrund.

## 1. Genau eine Funktion deklarieren

**Funktionsname (EN):** Live location sharing during an active pet-sitting booking
**Funktionsname (DE):** Live-Standort während einer aktiven Betreuung

Google Play verlangt bei Hintergrundstandort **genau eine** Funktion. PfotenNetz darf deshalb
nur diese eine Funktion auswählen:

|                     |                                                                                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------- |
| Wer                 | Helfer:in (pet sitter) einer bestätigten Betreuung                                                    |
| Start               | ausdrücklich über „Live-Tracking starten“ in der aktiven Betreuung                                    |
| Erfassung           | GPS, ca. alle 10 Sekunden oder 10 Meter, auch im Hintergrund/bei geschlossener App                    |
| Empfänger           | ausschließlich die Tierhalter:in dieser einen Betreuung (Live-Karte)                                  |
| Ende                | „Tracking beenden“, Betreuungsstatus `completed`/`cancelled`/`disputed`, oder Entzug der Berechtigung |
| Nicht verwendet für | Werbung, Analyse, Profiling, Weitergabe an Dritte, andere Funktionen                                  |

Die Sicherheitszone (Geofence) ist **keine zweite Funktion**. Sie läuft in derselben
Tracking-Sitzung, mit demselben Start/Stopp und derselben Berechtigung. Im Formular also
**nicht** zusätzlich „Geofencing“, „Sicherheitszone“ oder „standortbasierte Benachrichtigungen“
auswählen. Wenn das Formular mehrere Optionen anbietet: nur die Option für Live-Standortfreigabe
wählen.

Warum Hintergrundzugriff zwingend ist: Das Telefon steckt während des Spaziergangs in der Tasche,
die App ist also nicht im Vordergrund. Ohne Hintergrundzugriff würde die Live-Karte der
Tierhalter:in einfrieren und der Sicherheitszonen-Alarm käme nicht an. Dieselbe Nutzererfahrung
ist mit reiner Vordergrund-Ortung nicht möglich – deshalb darf die Berechtigung **nicht** entfernt
werden.

## 2. Kurztext für „Feature description“ (EN, max. 500 Zeichen)

Das Feld akzeptiert höchstens **500 Zeichen**. Der folgende Text hat 499 Zeichen (inkl. Leerzeichen)
und ist die Fassung zum Einfügen:

```text
Live location sharing during an active pet-sitting booking. A sitter taps “Live-Tracking starten”; only then does the app show its disclosure, ask permission, collect GPS (every ~10 s/10 m), even when closed. Only the booking’s pet owner sees it on a live map; never used for ads or analytics. It also alerts both if the agreed radius is left. Tracking ends with “Tracking beenden”, at booking end, or on permission revocation. Background access is essential: the phone stays in the sitter’s pocket.
```

## 2b. „Was ist der Hauptzweck deiner App?“ (EN, max. 500 Zeichen)

Falls Play diesen Text im selben Formular abfragt (321 Zeichen):

```text
PfotenNetz is a neighborhood marketplace that connects pet owners with verified pet sitters for walks, feeding and care. Owners find helpers nearby, book a visit, chat in the app and follow an active booking on a live map. Background location is used only for that live map while a sitter has explicitly started tracking.
```

## 3. Langtext / zusätzliche Informationen (EN, nur falls ein separates Feld mehr Platz bietet)

> PfotenNetz connects pet owners with pet sitters for booked visits and walks. Background location
> is used for one single feature: live location sharing during an active pet-sitting booking.
>
> **Start:** The sitter explicitly opens the active booking and taps “Live-Tracking starten”. The
> app first shows a prominent in-app disclosure that names the data, the purpose, the fact that
> collection continues while the app is closed, who can see the data, and how to stop it. The user
> must confirm with “Zustimmen” (Agree). Only afterwards does Android request the location
> permission.
>
> **Data:** Precise GPS position, approximately every 10 seconds or every 10 metres, plus the
> resulting distance travelled. Collection intentionally continues in the background and when the
> app is closed.
>
> **Recipients:** Only the pet owner of that specific booking, on a live map inside the app.
> The data is not used for advertising, analytics, profiling or any other purpose and is not
> shared with third parties.
>
> **Safety zone:** The same tracking session also raises a notification when the sitter leaves an
> agreed radius around the meeting point. This is part of the same live-tracking feature, with the
> same start/stop and the same permission; it is not a separate background location feature.
>
> **End:** “Tracking beenden” (Stop tracking), the booking reaching completed/cancelled/disputed,
> or revocation of the location permission in Android settings stops the background task and its
> foreground-service notification.
>
> **Why background access is essential:** During the walk the phone stays in the sitter’s pocket,
> so the app is not in the foreground. Without background access the owner would see a frozen map
> and would not receive the safety-zone alert. The same user experience cannot be provided with
> foreground-only location.

## 4. Prüfer-Anleitung (EN, Feld „Instructions for reviewers“)

**Die Zugangsdaten gehören ausschließlich in das Formular der Play Console, nie ins Repository.**
Ein Testkonto, das im Git steht, ist ein kompromittiertes Konto.

Vor dem Einreichen anlegen und prüfen:

- [ ] Zwei Konten mit erreichbaren Postfächern: eine Tierhalter:in, eine Helfer:in.
- [ ] Beide E-Mail-Adressen bestätigt, beide Konten vollständig (PLZ, Zuhause gesetzt).
- [ ] Helfer:in hat die Verifizierung durchlaufen (ID + Haftpflicht, Admin-Freigabe), sonst
      erscheint sie nicht in der Suche und kann keine Betreuung annehmen.
- [ ] Eine gemeinsame Betreuung mit Status „bestätigt" und eine aktive Anfrage.
- [ ] Beide Konten einmal angemeldet, damit die Startseite nicht leer wirkt.
- [ ] Zugangsdaten im Feld „Anmeldedaten für die Prüfung" eingetragen, nicht hier.

Vorlage für das Feld (Platzhalter erst beim Eintragen ersetzen):

> Test accounts:
> – Pet owner: `<owner-email>` / `<password>`
> – Pet sitter: `<sitter-email>` / `<password>`
> Both accounts share one active booking (status “confirmed”).
>
> Steps:
>
> 1. Sign in as the pet sitter.
> 2. Open the “Tracking” tab and open the active booking.
> 3. Tap “Live-Tracking starten”. The background-location disclosure appears; tap “Zustimmen”.
> 4. Grant location permission. On Android 11+ choose “While using the app”, then set
>    “Location → Allow all the time” in the app settings that open and return to the app.
> 5. Press Home / lock the screen for 1–2 minutes.
> 6. Sign in as the pet owner (second device or the web dashboard) and open the same booking:
>    the sitter’s position updates on the live map.
> 7. As the sitter, tap “Tracking beenden”. Updates stop and the foreground-service notification
>    disappears.

Wichtig: Ohne gültige Testkonten und eine dort vorhandene aktive Betreuung ist die Funktion für
Prüfer:innen nicht auffindbar – das allein kann als „unclear feature description“ gewertet werden.

## 5. Video (Pflichtnachweis)

30–90 Sekunden, Bildschirmaufnahme, keine Musik nötig. Reihenfolge:

1. App als Helfer:in öffnen, aktive Betreuung zeigen.
2. „Live-Tracking starten“ antippen.
3. In-App-Hinweis vollständig zeigen (Daten, Zweck, Hintergrund, Empfänger, Beenden).
4. „Zustimmen“ antippen, Systemabfrage zeigen, „Immer erlauben“ setzen.
5. App in den Hintergrund schicken / Bildschirm sperren.
6. Auf zweitem Gerät als Tierhalter:in die aktualisierte Live-Karte zeigen.
7. Zurück zum Helfer:innen-Gerät, „Tracking beenden“ antippen, Ende zeigen.

Das Video muss dieselbe Funktion zeigen, die im Text deklariert ist. Keine zweite Funktion
(Sicherheitszone als eigenes Feature) bewerben.

## 6. Inhaltsbewertung (IARC) korrigieren

Die Ablehnung „Violation of Content Ratings policy“ bedeutet: Fragebogen, Zielgruppe und
tatsächlicher App-Inhalt passen nicht zusammen. PfotenNetz hat Chat, nutzergenerierte Inhalte,
Standortfreigabe und reale Treffen. Wird im Fragebogen „keine Nutzerinteraktion“, „kein
Standortteilen“ oder eine Kinder-Zielgruppe angegeben, ist die Ablehnung zwingend.

**Reihenfolge:**

1. Play Console → „App-Inhalte“ → „Zielgruppe und Inhalte“: Zielgruppe auf **18+** setzen,
   „Designed for Families“ nicht aktivieren (siehe 6a).
2. Play Console → „App-Inhalte“ → „Inhaltsbewertung“ → Fragebogen erneut ausfüllen. Nach einer
   Ablehnung führt der Link in der IARC-Zertifikatsmail ebenfalls in den Fragebogen.
3. Erst wenn das neue IARC-Zertifikat vorliegt, den Release erneut einreichen.

| Frage im Fragebogen                                    | Antwort                                                                                                                                  | Beleg                                                                                                                      |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Können Nutzer:innen online miteinander interagieren?   | **Ja**                                                                                                                                   | 1:1-Chat, Kontaktanfragen, Community                                                                                       |
| Können Nutzer:innen eigene Inhalte erstellen/teilen?   | **Ja**                                                                                                                                   | Chat (Text, Bild, Sprachnachricht), Tierfotos, Bewertungen, Tauschbörse, Community-Events, Vermisst- und Gefahrenmeldungen |
| Können Nutzer:innen ihren Standort mit anderen teilen? | **Ja**                                                                                                                                   | Live-Tracking während einer Betreuung, ungefähre Position im Helferprofil                                                  |
| Können Nutzer:innen persönliche Informationen teilen?  | **Ja**                                                                                                                                   | Profile, Chat, Bilder                                                                                                      |
| Gibt es direkte Kommunikation zwischen Nutzer:innen?   | **Ja**                                                                                                                                   | Chat je Betreuung und je Kennenlernanfrage                                                                                 |
| Können Nutzer:innen sich zu realen Treffen verabreden? | **Ja**                                                                                                                                   | Betreuungsanfragen und Übergaben vor Ort                                                                                   |
| Öffentlich sichtbare nutzergenerierte Inhalte?         | **Ja**                                                                                                                                   | Tauschbörse, Community-Events, Vermisst- und Gefahrenmeldungen                                                             |
| Digitale Käufe / In-App-Käufe?                         | **Nein**                                                                                                                                 | keine IAP; Vergütung erfolgt außerhalb der App                                                                             |
| Werbung?                                               | **Nein**                                                                                                                                 | kein Ads-SDK                                                                                                               |
| Glücksspiel, Sex, Drogen?                              | **Nein**                                                                                                                                 | keine entsprechenden Inhalte                                                                                               |
| Gewalt / realistische Gewaltdarstellung?               | **Nein**, außer Gefahren-/Vermisstmeldungen können verletzte Tiere zeigen – dann „realistische Darstellung von Gewalt an Tieren“ angeben | `hazard/report`, `missing`                                                                                                 |

Nach dem Absenden erzeugt IARC ein neues Zertifikat. Prüfen, dass im Store-Eintrag anschließend
die Hinweise **„Nutzer interagieren“** und **„Standort wird geteilt“** erscheinen. Diese
Deskriptoren sind kein Makel, sondern müssen nur zur App passen.

### 6a. Zielgruppe: 18+, nicht „Designed for Families“

Die App vermittelt reale Betreuungen zwischen fremden Personen, bietet 1:1-Chat und teilt
Standorte. Sie ist damit **kein Kinder- oder Familienangebot**. In der Play Console:

- „Zielgruppe und Inhalte“ → Altersgruppen: **nur 18+** auswählen.
- „Designed for Families“ / „Für Familien geeignet“: **aus**.
- Store-Eintrag nicht mit „Für Kinder“, „Familienfreundlich“ oder Kinder-Illustrationen bewerben.
- Die Datenschutzhinweise und die In-App-Hinweise müssen zu dieser Zielgruppe passen.

Eine falsche Zielgruppe (z. B. „Alle Altersgruppen“ oder „6+“) ist neben dem Fragebogen der
häufigste Grund für diese Ablehnung.

### IARC kontaktieren (Link aus der Zertifikatsmail)

Die Ablehnung verlangt ausdrücklich den Kontakt zur Bewertungsstelle. Nutze den Link in der
IARC-Zertifikatsmail (bzw. „Kontakt“ im IARC-Portal) und füge eine kurze englische Erklärung bei.
Vorlage:

```text
Subject: Correction of content rating – PfotenNetz (app.pfotennetz)

Hello,

our app PfotenNetz (package name: app.pfotennetz) was rejected for a content ratings
policy violation because the rating does not reflect the app's features. We have corrected
the questionnaire and the target audience. For clarity, the app:

- lets users create accounts, profiles and upload photos;
- offers 1:1 chat with text, images and voice messages;
- publishes user-generated content (marketplace listings, community events,
  missing-pet reports, hazard reports and ratings/reviews);
- lets users share their location during an active, user-started pet-sitting booking;
- lets users arrange real-world pet-sitting meetings;
- contains no ads, no in-app purchases, no gambling and no sexual content.

The app is intended for adults aged 18+ and is not part of Designed for Families.
Please re-rate the app based on these answers or tell us which certificate data still
needs correction.

Thank you.
```

### UGC-Policy: Melden und Blockieren

Chat und nutzergenerierte Inhalte verlangen laut Play-Richtlinie sowohl Melden **als auch**
Blockieren von Nutzer:innen. Beides ist umgesetzt:

- **Melden:** „Profil melden“ im Helferprofil plus Admin-Moderation.
- **Blockieren:** Button im Helferprofil und in beiden Chats, Verwaltung unter
  „Profil → Blockierte Nutzer:innen“. Die Datenbank setzt die Blockierung in beide Richtungen
  durch (Chat, Kennenlernanfragen, neue Betreuungen, Helfersuche und Favoriten).

Beim Prüfen der Einreichung im Testkonto einmal blockieren und wieder aufheben, damit der
Ablauf im Video oder in der Prüfer-Anleitung gezeigt werden kann.

## 6b. Datensicherheit: Verschlüsselung bei der Übertragung

**Frage:** „Werden alle Nutzerdaten, die in deiner App erhoben werden, bei der Übertragung
verschlüsselt?“ → **Ja**.

Begründung für die Einreichung:

- Alle App-Endpunkte laufen über HTTPS: Supabase Auth, REST, Storage und Realtime (WSS).
- Push-Nachrichten gehen über die Expo-API per HTTPS.
- Kartenkacheln, Leaflet-CDN und der Google-Maps-Link werden ausschließlich per HTTPS geladen.
- Im Android-Manifest ist kein Klartextverkehr (`usesCleartextTraffic`) freigegeben; die
  konfigurierten Supabase-URLs in `.env`/`app.json` beginnen mit `https://`.
- Die Übertragung ist mit TLS verschlüsselt (Standardzertifikate, kein Pinning). Das ist keine
  Aussage über Verschlüsselung **at rest** – die wird an dieser Stelle nicht abgefragt.

Sobald ein neuer Dienst oder eine HTTP-URL hinzukommt, muss die Antwort erneut geprüft werden.
Die externe Google-Maps-Navigation ist ebenfalls HTTPS; die Weitergabe des Ziels an Google ist
bei Bedarf separat unter „Datenweitergabe“ anzugeben.

## 6d. Datensicherheit: „Welche Daten erhebt und teilt deine App?“

Die Tabelle ist die Einreichungsvorlage. Sie ist Zeile für Zeile aus derselben Daten-Inventur
abgeleitet wie die Datenschutzhinweise
(`packages/shared/src/constants/dataInventory.ts`). Wer dort eine Zeile ändert, ändert hier und
in der Erklärung mit.

**Grundfragen:** Erhebt oder teilt die App die unten genannten Datentypen? **Ja.**
Werden Daten verkauft? **Nein.** Werden Daten zu Werbe- oder Analysezwecken genutzt? **Nein.**
Sind die Daten bei der Übertragung verschlüsselt? **Ja** (siehe 6b).
Können Nutzer:innen die Löschung verlangen? **Ja**, `https://pfotennetz.app/account/delete`.

| Play-Kategorie | Erhoben | Erforderlich | Zweck im Formular | Aufbewahrung |
| --- | --- | --- | --- | --- |
| Personal info → Name | Ja | Erforderlich | App-Funktionalität, Kontoverwaltung | bis Kontolöschung |
| Personal info → Email address | Ja | Erforderlich | App-Funktionalität, Kontoverwaltung | bis Kontolöschung |
| Personal info → Phone number | Ja | Optional | App-Funktionalität | bis Kontolöschung oder Entfernung |
| Personal info → Address | Ja | Erforderlich | App-Funktionalität | bis Kontolöschung |
| Personal info → Other info (Ausweis-/Haftpflichtnachweis) | Ja | Optional | App-Funktionalität, Betrugsprävention | 90 Tage nach Prüfung |
| Location → Approximate location | Ja | Erforderlich | App-Funktionalität | bis Kontolöschung |
| Location → Precise location | Ja | Optional | App-Funktionalität (Live-Tracking) | 30 Tage (Punkte), 12 Monate (Sitzungen) |
| Photos and videos → Photos | Ja | Optional | App-Funktionalität | bis Löschung |
| Messages → Other in-app messages | Ja | Erforderlich | App-Funktionalität | bis Kontolöschung |
| App activity → Other user-generated content | Ja | Optional | App-Funktionalität | je nach Inhalt, siehe Inventur |
| Device or other IDs (Push-Token) | Ja | Erforderlich | App-Funktionalität (Zustellung von Warnungen) | 180 Tage ohne Aktivität |

**Zur Spalte „Geteilt“:** Im Formular bleibt jede Zeile auf „nicht geteilt“, weil Supabase, Brevo
und Expo Auftragsverarbeiter sind und keine eigenen Zwecke verfolgen. Die Datenschutzhinweise
nennen sie trotzdem namentlich. Wenn Google im Review die Push-Zustellung über Expo als Weitergabe
wertet, ist nur die Zeile „Device or other IDs“ auf „geteilt“ zu setzen – mit dem Zweck
„App-Funktionalität“.

Was **nicht** angegeben werden darf, weil es nicht existiert: Werbe-ID, Absturzberichte,
Analyse, Käufe, Kontakte, Kalender, Gesundheitsdaten von Menschen.

## 6c. Konto- und Datenlöschung

Play verlangt eine öffentlich erreichbare URL, über die Nutzer:innen die Löschung ihres Kontos
und der zugehörigen Daten anfordern können – ohne die App installieren zu müssen.

**Delete account URL:** `https://pfotennetz.app/account/delete`

- Öffentlich erreichbar, auch ohne Anmeldung.
- Angemeldet: sofortige Selbstlöschung mit Bestätigung „LÖSCHEN“.
- Ohne Zugang: E-Mail-Anfrage an `hallo@pfotennetz.app` (Link auf der Seite).
- In der App: Profil → „Konto löschen“ → „Löschung anfordern“.
- Die Datenschutzhinweise verlinken dieselbe Seite.

Gelöscht werden Profil, Tiere, Nachrichten, Betreuungen, eigene Gefahren-, Vermisst- und
Community-Inhalte sowie die zugehörigen Storage-Dateien (Avatar, Tierfotos, Chat-Medien,
Verifizierungsunterlagen, Gefahren- und Sichtungsfotos). Gesetzliche Aufbewahrungspflichten
bleiben unberührt.

- `deleteOwnAccount()` entfernt zuerst die Dateien über die Storage-API und ruft danach
  `delete_own_account()` auf. Schlägt die Dateibereinigung fehl, wird der Account nicht gelöscht
  und die Seite zeigt einen Hinweis auf den E-Mail-Weg.
- `delete_own_account()` löst vor der Kaskade die RESTRICT-Fremdschlüssel auf
  (Migration `20261128120000_fix_account_deletion.sql`).
- Die fehlenden DELETE-Policies für Chat-Medien und Sichtungsfotos ergänzt
  `20261128130000_storage_delete_policies.sql`.

## 6e. Store-Eintrag

Texte für „Hauptstore-Eintrag" in der Play Console. Deutsch, weil die App deutsch ist.

**App-Name (max. 30 Zeichen):**

```text
PfotenNetz – Tierbetreuung
```

**Kurzbeschreibung (max. 80 Zeichen):**

```text
Betreuung in der Nachbarschaft: Gassi, Füttern, Urlaub – mit Warnungen und Notfallkarte.
```

**Vollständige Beschreibung (max. 4000 Zeichen):**

```text
PfotenNetz verbindet Tierhalter:innen mit Helfer:innen in der Nachbarschaft. Du brauchst jemanden
für die Mittagsrunde, eine Vertretung im Urlaub oder Unterstützung bei der Fütterung – und findest
Menschen in deiner Umgebung, die genau das übernehmen.

BETREUUNG ORGANISIEREN
• Helfer:innen in deiner Umgebung finden, gefiltert nach Tierart, Betreuungsart und Wochentag
• Anfragen mit Zeitraum, Betreuungsort und Hinweisen stellen – auch für mehrere Tiere auf einmal
• Wiederkehrende Anfragen als Vorlage speichern
• Privater Chat vor und während der Betreuung
• Abrechnung über Nachbarschaftsstunden oder eine freiwillige Vergütung; die App führt selbst
  keine Zahlungen aus

SICHERHEIT IM BLICK
• Gefahrenradar: Giftköder, Scherben und andere Gefahren in deiner Umgebung
• Vermisstmeldungen mit Sichtungshinweisen aus der Nachbarschaft
• Live-Karte während einer laufenden Betreuung – nur für die Tierhalter:in dieser Buchung sichtbar
• Sicherheitszone mit Hinweis, wenn der vereinbarte Radius verlassen wird
• Digitale Notfallkarte mit Chipnummer, Medikamenten, Allergien und Tierarztkontakt, offline
  verfügbar und als zeitlich begrenzter Link teilbar

NACHBARSCHAFT
• Community-Treffen und gemeinsame Runden
• Tauschbörse für Futter, Zubehör und Transportboxen

VERTRAUEN
• Helfer:innen weisen Identität und Tierhalterhaftpflicht nach und werden vor der Freigabe geprüft
• Profile melden, Nutzer:innen blockieren, Moderation durch die Administration

Wichtig zu wissen:
• Die Nutzung ist Personen ab 18 Jahren vorbehalten.
• PfotenNetz vermittelt Kontakte und ist nicht Vertragspartei einer Betreuung.
• Für den Live-Standort ist eine Berechtigung „Standort immer erlauben" erforderlich; sie wird nur
  während einer ausdrücklich gestarteten Betreuung genutzt.
• Keine Werbung, keine Analyse, kein Verkauf von Daten.
```

**Weitere Angaben**

- Kategorie: Lifestyle
- Kontakt-E-Mail: `hallo@pfotennetz.app`
- Website: `https://pfotennetz.app`
- Datenschutz: `https://pfotennetz.app/legal/privacy`
- Konto-Löschung: `https://pfotennetz.app/account/delete`
- Zielgruppe: 18+
- Keine In-App-Käufe, keine Werbung

## 7. Ablauf nach einer Ablehnung

1. Deklaration, Prüfer-Anleitung und Video anhand dieser Datei korrigieren.
2. Zielgruppe auf 18+ prüfen, Inhaltsbewertung neu ausfüllen und neues IARC-Zertifikat
   abwarten.
3. Datenschutzhinweise deployen, falls sie geändert wurden – die Play-Prüfung ruft den Link auf.
4. Release erneut einreichen. Bei reiner Deklarationsänderung genügt oft derselbe Build; verlangt
   Play einen neuen Build, `version`/`versionCode` in `apps/mobile/app.json` erhöhen und neu
   bauen (siehe `deployment/README.md`).
5. Lehnt die Play-API das automatische Einreichen ab, Upload mit
   `GOOGLE_PLAY_CHANGES_NOT_SENT_FOR_REVIEW=1` wiederholen und in der Play Console
   „Änderungen zur Prüfung senden“.
