# PfotenNetz Web-Deployment

Die öffentliche Website verwendet die Stitch-Weboberfläche aus `apps/web` (Next.js). Der Expo-Mobile-Export aus `apps/mobile/dist` wird nicht über die Domain ausgeliefert.

## Produktionsbuild auf Windows

```powershell
pnpm --filter @pfotennetz/web build
```

Der Build erzeugt `apps/web/.next/standalone`, `apps/web/.next/static` und `apps/web/public`.
Die beiden letztgenannten Verzeichnisse müssen ebenfalls übertragen werden: Der
Standalone-Server enthält CSS/JS und öffentliche Assets nicht automatisch.

## Dateien übertragen

Ziel ist das NAS unter `hagen@192.168.188.42`. Im Shell-Zugang liegt der Upload-Ordner
unter `/home/hagen/pfotennetz-upload`; der SFTP-Zugang zeigt dasselbe Verzeichnis als
`/home/pfotennetz-upload`. Beim `scp` deshalb den SFTP-Pfad verwenden. Übertragen werden
gepackte Tarballs, damit die bestehende Installation erst nach vollständigem Upload
und Backup ersetzt wird:

```powershell
$tag = 'a11y-0.3.6'
$tmp = "$env:TEMP\pfdeploy"
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
tar -czf "$tmp\pf-web-standalone-$tag.tar.gz" -C apps\web\.next\standalone .
tar -czf "$tmp\pf-web-static-$tag.tar.gz"     -C apps\web\.next\static .
tar -czf "$tmp\pf-web-public-$tag.tar.gz"     -C apps\web\public .
scp -i C:\Users\knobl\.ssh\id_ed25519 "$tmp\pf-web-*-$tag.tar.gz" hagen@192.168.188.42:/home/pfotennetz-upload/
scp -i C:\Users\knobl\.ssh\id_ed25519 .\deployment\pfotennetz-deploy.sh hagen@192.168.188.42:/home/pfotennetz-upload/
```

Ein `scp` direkt nach `/home/hagen/pfotennetz-upload/` scheitert, weil der SFTP-Zugang
in einer anderen Wurzel startet.

## Container aktualisieren

Das Skript `deployment/pfotennetz-deploy.sh` liegt nach dem Upload neben den Tarballs.
Es prüft die drei Archive, sichert den laufenden Stand als
`pfotennetz-before-<Zeitstempel>.tar.gz`, tauscht die drei Verzeichnisse und startet den
Container neu:

```powershell
ssh -i C:\Users\knobl\.ssh\id_ed25519 hagen@192.168.188.42 `
  "sh /home/hagen/pfotennetz-upload/pfotennetz-deploy.sh a11y-0.3.6"
```

Die Verzeichnisse werden bewusst umbenannt statt geleert: Die ausgelieferten Builds sind
schreibgeschützt, und `/volume2/docker-projects/pfotennetz` gehört root. `docker-compose.yml`
und `Caddyfile.pfotennetz` liegen im Upload-Verzeichnis und müssen nur bei Änderungen erneut
übertragen werden.

Der Container hört intern auf Port 3000 und veröffentlicht keinen Host-Port. Paperless auf Port 8000 bleibt unverändert.
`docker-compose.yml` bindet `next-static` und `web-public` unter den von Next.js erwarteten
Pfaden ein, damit Stylesheets, JavaScript und das Logo ausgeliefert werden. Der benannte
Docker-Volume `next-cache` bleibt für Next.js-Bildoptimierung und Laufzeit-Cache beschreibbar,
obwohl der übrige Standalone-Container read-only eingebunden ist.

## Caddy aktualisieren

Den bisherigen Block mit `respond "PfotenNetz läuft"` ersetzen durch:

```caddy
pfotennetz.app {
    reverse_proxy pfotennetz-web:3000
}

www.pfotennetz.app {
    redir https://pfotennetz.app{uri} permanent
}
```

Danach:

```bash
docker exec caddy caddy validate --config /etc/caddy/Caddyfile
docker exec caddy caddy reload --config /etc/caddy/Caddyfile
```

## Tests

```bash
docker run --rm --network caddy_proxy curlimages/curl:8.10.1 -fsSI http://pfotennetz-web:3000/
curl -I https://pfotennetz.app
```

## App-Release mit Web-Abgleich

`apps/web/next.config.js` liest die App-Version beim Build aus `apps/mobile/app.json` und
zeigt sie im Dashboard an. Deshalb gehört zu **jedem** Mobile-Release auch ein neuer
Web-Build und ein Deployment – sonst bleibt im Dashboard die alte Version stehen.

Ablauf bei jedem App-Release:

1. In `apps/mobile/app.json` `version` und `versionCode` erhöhen (und den lokalen
   `apps/mobile/android/app/build.gradle`-Stand angleichen). Der `versionCode` muss
   höher sein als jeder zuvor hochgeladene Wert; die Historie bleibt auch nach einem
   Wechsel des Play-Console-Kontos erhalten.
2. AAB bauen (`apps/mobile/android`: `./gradlew.bat app:bundleRelease`) und mit
   `pnpm --filter @pfotennetz/mobile upload:android:local` zu Google Play hochladen.
   Ohne weitere Angabe landet der Build auf dem geschlossenen Testtrack `alpha`; für die
   Produktionsspur `GOOGLE_PLAY_TRACK=production` voranstellen (PowerShell:
   `$env:GOOGLE_PLAY_TRACK='production'`).
   Das Skript committet einen Play-Edit, und ein Commit veröffentlicht **alle** Änderungen
   in diesem Edit. Liegt in einem anderen Track noch ein offener Draft-Release (z. B. in
   „Geschlossener Test – Ceta“), bricht der Upload deshalb ab – der Draft muss vorher in
   der Play Console entfernt werden. Nur mit `GOOGLE_PLAY_ALLOW_STRAY_DRAFTS=1` wird
   trotzdem committet.
   Der Track `alpha` behält bewusst seinen letzten Release (`0.5.0`): Play löscht Tracks
   nicht, und das Leeren einer Spur erzeugt nur einen weiteren Eintrag in der
   Einreichungs-Aktivität. Solange dort kein neuer Draft entsteht, taucht `alpha` in
   künftigen Einreichungen nicht auf.
   Der Service-Account aus `apps/mobile/.secrets/google-play-service-account.json` muss
   im jeweiligen Play-Console-Konto unter „Nutzer und Berechtigungen“ eingeladen sein
   (App-Berechtigungen „App-Informationen ansehen“ und „Release auf Test-Tracks
   verwalten“). Die frühere Seite „API-Zugriff“ gibt es nicht mehr; ohne die Freigabe
   antwortet die API trotz gültigem Token mit HTTP 403.
3. `pnpm --filter @pfotennetz/web build` ausführen und den Web-Deploy wie oben beschrieben.
4. Live prüfen, dass die neue Version im ausgelieferten Dashboard-Chunk enthalten ist.

### Hintergrundstandort: Deklaration in der Play Console

`ACCESS_BACKGROUND_LOCATION` ist eine sensible Berechtigung. Google Play prüft sie bei jeder
Einreichung; 0.5.3 wurde wegen fehlender deutlicher Offenlegung abgelehnt, 0.5.4 wegen einer
„Unclear feature description“. Die verbindliche Vorlage für Deklaration, Prüfer-Anleitung,
Video und Inhaltsbewertung steht in [`docs/play-store-deklaration.md`](../docs/play-store-deklaration.md).
Drei Dinge müssen zusammenpassen:

1. **Genau eine Funktion:** Deklariert wird ausschließlich „Live location sharing during an active
   pet-sitting booking“. Die Sicherheitszone ist Teil derselben Tracking-Sitzung und wird nicht
   als zweite Funktion ausgewählt.
2. **In-App-Hinweis:** `apps/mobile/components/background-location-disclosure.tsx` wird vom
   `TrackingRecorder` angezeigt, bevor Android die Hintergrund-Berechtigung abfragt. Der Hinweis
   nennt die erfassten Daten, den Zweck, die Erfassung bei geschlossener App und die Möglichkeit,
   sie zu beenden – und verlangt eine ausdrückliche Bestätigung. Diesen Dialog nicht entfernen
   und nicht hinter einen Link oder die Datenschutzerklärung verstecken.
3. **Play-Console-Deklaration:** Unter „App-Inhalte → Standortberechtigungen“ den
   Hintergrundstandort-Zugriff angeben, nur die Live-Tracking-Option wählen, den Text aus der
   Vorlage einfügen und ein Video verlinken, das Hinweis, Systemabfrage, Hintergrundbetrieb und
   Stopp zeigt. Testkonten für Tierhalter:in und Helfer:in mit aktiver Betreuung sind Pflicht.
   Die Datenschutzhinweise (`apps/web/src/app/legal/privacy/page.tsx`, Abschnitt „Standortdaten
   und Hintergrund-Tracking“) müssen den Hintergrundzugriff ausdrücklich nennen.

Die Inhaltsbewertung wird im selben Durchgang neu ausgefüllt (Fragebogen zu Chat, nutzer-
generierten Inhalten und Standortfreigabe, siehe Vorlage). Nach einer Ablehnung ist ein neuer
Upload mit höherem `versionCode` nötig, sobald sich App-Code oder Manifest ändern; bei reiner
Deklarationskorrektur kann der vorhandene Build erneut eingereicht werden. Die Datenschutzseite
muss vorher deployt sein, weil die Play-Prüfung den Link aufruft.

Verweigert die Play-API nach einer Ablehnung das automatische Einreichen („Changes cannot be
sent for review automatically“), den Upload mit `GOOGLE_PLAY_CHANGES_NOT_SENT_FOR_REVIEW=1`
wiederholen. Der Edit wird dann nur committet und erscheint in der Play Console als offene
Änderung; dort nach der Deklaration „Änderungen zur Prüfung senden“ anstoßen, sonst bleibt der
Release unsichtbar.

## Release-Build-Optimierung (R8)

`expo-build-properties` aktiviert R8 (`enableMinifyInReleaseBuilds`) und das
Ressourcen-Shrinking (`enableShrinkResourcesInReleaseBuilds`). Beides gehört zur
DEX-Optimierung, die Google Play im Release-Dashboard einfordert. Die
Konfiguration liegt in `apps/mobile/app.json`; direkte Änderungen in
`apps/mobile/android` überleben einen `expo prebuild` nicht.

Zu jedem Release-Build gehört die Mapping-Datei
`apps/mobile/android/app/build/outputs/mapping/release/mapping.txt`. Das
Upload-Skript lädt sie als Deobfuskationsdatei (`deobfuscationFileType=proguard`)
hoch, bevor der Edit committet wird – nach dem Commit lehnt Play den Upload für
diese Version ab. Schlägt der Mapping-Upload fehl, ist der Release trotzdem
gültig; dann bleibt nur, die Datei für den nächsten Build aufzubewahren.

## Randlose Anzeige (Edge-to-Edge)

Das Config-Plugin `apps/mobile/plugins/with-edge-to-edge-theme.js` entfernt die
deprecated Theme-Parameter `android:statusBarColor` und
`android:navigationBarColor`. React Native setzt die transparenten Systemleisten
bei `edgeToEdgeEnabled=true` selbst. Ohne das Plugin meldet Google Play im
Release-Dashboard „nicht mehr unterstützte Parameter für die randlose Anzeige“.

### Bekannte Upstream-Warnung (Stand 0.5.2)

Trotz entferntem Theme-Parameter bleibt im Release-Dashboard der Hinweis
„nicht mehr unterstützte APIs … für die randlose Anzeige“ mit diesen Fundstellen:

- `com.facebook.react.modules.statusbar.StatusBarModule` (`getStatusBarColor`, `setStatusBarColor`)
- `com.facebook.react.views.view.WindowUtilKt.enableEdgeToEdge` (`setStatusBarColor`, `setNavigationBarColor`)
- `com.google.android.material.bottomsheet.BottomSheetDialog.onCreate` (`setStatusBarColor`)

Alle drei liegen in Bibliotheken, nicht im App-Code. React Native schreibt die
Farben auch auf `main` (0.88/0.89) noch in `WindowUtilKt.enableEdgeToEdge` und im
`StatusBarModule`; die Aufrufe sind unter Android 15+ wirkungslos. Das Material-
Modul kommt über `expo-router` und `react-native-screens` und lässt sich nicht
entfernen. Der Hinweis ist als „Aktion empfohlen“ eingestuft und blockiert keine
Veröffentlichung – er verschwindet erst mit einem entsprechenden RN-Update.
