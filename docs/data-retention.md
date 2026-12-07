# Datenschutz- und Aufbewahrungskonzept (Arbeitsstand)

Dieses Konzept beschreibt die Standard-Aufbewahrung. Eine kürzere Löschung durch
Nutzer:innen oder eine gesetzliche Pflicht hat Vorrang. Automatische Löschjobs
werden erst aktiviert, wenn die Fristen fachlich und rechtlich freigegeben sind.

| Datenkategorie                                     | Zweck                       |                         Standardfrist | Löschung / Anonymisierung                                                                                                                                                                                             |
| -------------------------------------------------- | --------------------------- | ------------------------------------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GPS-Trackingpunkte                                 | Nachweis und Live-Betreuung |                30 Tage nach Abschluss | Punkte löschen; aggregierte Distanz/Dauer in der Betreuung behalten                                                                                                                                                   |
| Tracking-Sitzungen                                 | Abrechnung und Support      |              12 Monate nach Abschluss | Sessiondaten löschen oder anonymisieren                                                                                                                                                                               |
| Vermisst-Tier-Meldungen und Sichtungen             | Tiersuche                   |           12 Monate nach Fund/Abbruch | Standort und Fotos löschen; anonymisierte Statistik optional                                                                                                                                                          |
| Notfallkarten-Links                                | Öffentliche Notfallhilfe    |  Ablauf des Links, spätestens 30 Tage | Token widerrufen und Datensatz löschen                                                                                                                                                                                |
| Pet- und Profilfotos                               | Profil und Notfallkarte     | Bis Löschung/Änderung durch Halter:in | Storage-Objekte mit Datensatz löschen                                                                                                                                                                                 |
| Verifizierungsdokumente                            | Vertrauensprüfung           |  90 Tage nach abgeschlossener Prüfung | Dokument und Signed-URL-Zugriff löschen. **Lücke:** Objekte, die nie mit einer Prüfanfrage verknüpft wurden (`storage_paths` leer), erfasst der `retention`-Job nicht — Aufräumjob für unreferenzierte Objekte fehlt. |
| Selfie mit Ausweis (`selfie_id`)                   | Identitäts-Vorprüfung       |  90 Tage nach abgeschlossener Prüfung | Bild und Signed-URL-Zugriff löschen; das Prüfergebnis bleibt als Status. Gleiche Aufräum-Lücke wie oben.                                                                                                              |
| Identitäts-Badge `identity_selfie`                 | Vorprüfung vor Live-Check   |                90 Tage ab Bestätigung | `identity_precheck_expires_at`; täglicher Job `expire-identity-prechecks` setzt die Person auf „nicht verifiziert" zurück.                                                                                            |
| Live-Check (`booking_identity_checks`)             | Identitätsnachweis vor Ort  |                     Bis Kontolöschung | Ergebnis, prüfende Person, Zeitpunkt, Bemerkung — kein Bild.                                                                                                                                                          |
| Verifizierungsdokumente (Altbestand `id_document`) | Alt-Freigabe vor 07.12.     |                  90 Tage nach Prüfung | Dokument und Signed-URL-Zugriff löschen                                                                                                                                                                               |
| Community-Bürgschaften (`helper_vouches`)          | Vertrauensfunktion          |       Bis Widerruf oder Kontolöschung | Widerrufene Bürgschaften bleiben als Dokumentation bestehen, bis das Konto gelöscht wird                                                                                                                              |
| Push-Geräte                                        | Benachrichtigungszustellung |   Bis Abmeldung oder 180 Tage inaktiv | Token und Gerätezeile löschen                                                                                                                                                                                         |

## Technische Leitplanken

- GPS- und Fotozugriff bleibt durch RLS auf die jeweils erforderlichen Rollen begrenzt.
- Öffentliche Notfallkarten enthalten ausschließlich explizit freigegebene Felder.
- Löschjobs müssen idempotent, protokolliert und als Service-Role-Job außerhalb der
  Client-Anwendung ausgeführt werden.
- Vor jeder Aktivierung sind Backup-/Restore-Verhalten, gesetzliche Aufbewahrung,
  Betroffenenrechte und die finale Datenschutzerklärung zu prüfen.

## Offene Freigaben

Die Fristen sind ein technischer Vorschlag und noch keine rechtliche Beratung.
Rechtsprüfung, Löschjob/Monitoring und eine Nutzerfunktion für Export/Löschung
bleiben vor dem Produktionsbetrieb erforderlich.
