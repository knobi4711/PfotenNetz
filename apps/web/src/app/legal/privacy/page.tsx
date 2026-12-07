import Link from 'next/link';
import { DATA_INVENTORY, LEGAL_ENTITY, legalEntityAddressLine } from '@pfotennetz/shared';

export const metadata = {
  title: 'Datenschutzhinweise · PfotenNetz',
};

export default function PrivacyPage() {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-6 py-12 text-on-surface">
      <Link href="/" className="font-bold text-primary">
        ← PfotenNetz
      </Link>
      <h1 className="mt-8 text-4xl font-extrabold">Datenschutzhinweise</h1>
      <p className="mt-2 text-sm text-on-surface-variant">Stand: {LEGAL_ENTITY.updatedAt}</p>

      <section className="mt-8 space-y-6 leading-7">
        <h2 className="text-2xl font-extrabold">Verantwortlicher</h2>
        <p>
          {LEGAL_ENTITY.operatorName}
          <br />
          {legalEntityAddressLine()}
          <br />
          E-Mail:{' '}
          <a className="font-bold text-primary underline" href={`mailto:${LEGAL_ENTITY.email}`}>
            {LEGAL_ENTITY.email}
          </a>
        </p>

        <h2 className="text-2xl font-extrabold">Verarbeitete Daten</h2>
        <p>
          Wir verarbeiten nur, was für Konto, Betreuung, Sicherheit und Nachbarschaft nötig ist.
          Exakte Wohnadressen werden nicht öffentlich angezeigt.
        </p>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full border-collapse text-sm">
            <thead>
              <tr className="text-left">
                <th className="border-b border-outline-variant/40 py-2 pr-4">Datenart</th>
                <th className="border-b border-outline-variant/40 py-2 pr-4">Zweck</th>
                <th className="border-b border-outline-variant/40 py-2 pr-4">Wer sieht sie</th>
                <th className="border-b border-outline-variant/40 py-2">Aufbewahrung</th>
              </tr>
            </thead>
            <tbody>
              {DATA_INVENTORY.map((entry) => (
                <tr key={entry.key}>
                  <td className="border-b border-outline-variant/20 py-2 pr-4 align-top">
                    {entry.label}
                  </td>
                  <td className="border-b border-outline-variant/20 py-2 pr-4 align-top">
                    {entry.purpose}
                  </td>
                  <td className="border-b border-outline-variant/20 py-2 pr-4 align-top">
                    {entry.recipients}
                  </td>
                  <td className="border-b border-outline-variant/20 py-2 align-top">
                    {entry.retention}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 className="text-2xl font-extrabold">Rechtsgrundlagen</h2>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full border-collapse text-sm">
            <thead>
              <tr className="text-left">
                <th className="border-b border-outline-variant/40 py-2 pr-4">Zweck</th>
                <th className="border-b border-outline-variant/40 py-2">Rechtsgrundlage</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border-b border-outline-variant/20 py-2 pr-4">
                  Konto, Profile, Betreuungsanfragen, Chats
                </td>
                <td className="border-b border-outline-variant/20 py-2">
                  Art. 6 Abs. 1 lit. b DSGVO (Vertragserfüllung)
                </td>
              </tr>
              <tr>
                <td className="border-b border-outline-variant/20 py-2 pr-4">
                  Umkreissuche, Gefahrenradar, Missbrauchsabwehr
                </td>
                <td className="border-b border-outline-variant/20 py-2">
                  Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an Sicherheit und
                  Nachbarschaftshilfe)
                </td>
              </tr>
              <tr>
                <td className="border-b border-outline-variant/20 py-2 pr-4">
                  Standort im Hintergrund, Push-Benachrichtigungen, öffentlicher Notfallkarten-Link
                </td>
                <td className="border-b border-outline-variant/20 py-2">
                  Art. 6 Abs. 1 lit. a DSGVO (Einwilligung, jederzeit widerruflich)
                </td>
              </tr>
              <tr>
                <td className="border-b border-outline-variant/20 py-2 pr-4">
                  Identitätsprüfung von Helfer:innen (Selfie mit Ausweis)
                </td>
                <td className="border-b border-outline-variant/20 py-2">
                  Art. 6 Abs. 1 lit. a DSGVO (ausdrückliche Einwilligung)
                </td>
              </tr>
              <tr>
                <td className="border-b border-outline-variant/20 py-2 pr-4">
                  Live-Prüfung des Ausweises beim ersten Treffen (Tierhalter:in)
                </td>
                <td className="border-b border-outline-variant/20 py-2">
                  Art. 6 Abs. 1 lit. b DSGVO und lit. f (Sicherheit der Vermittlung)
                </td>
              </tr>
              <tr>
                <td className="border-b border-outline-variant/20 py-2 pr-4">
                  Verifizierung von Helfer:innen
                </td>
                <td className="border-b border-outline-variant/20 py-2">
                  Art. 6 Abs. 1 lit. b DSGVO, Löschung nach Prüfungsabschluss
                </td>
              </tr>
              <tr>
                <td className="border-b border-outline-variant/20 py-2 pr-4">
                  Community-Bürgschaften (Web-of-Trust)
                </td>
                <td className="border-b border-outline-variant/20 py-2">
                  Art. 6 Abs. 1 lit. b DSGVO (Vertrauensfunktion der Vermittlung)
                </td>
              </tr>
              <tr>
                <td className="border-b border-outline-variant/20 py-2 pr-4">
                  Aufbewahrung und Rechtsverteidigung
                </td>
                <td className="border-b border-outline-variant/20 py-2">
                  Art. 6 Abs. 1 lit. c und lit. f DSGVO
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <h2 className="text-2xl font-extrabold">Identitätsprüfung von Helfer:innen</h2>
        <p>
          Wer als Helfer:in auftreten will, kann die eigene Identität prüfen lassen. Dazu lädtst du
          ein Selfie hoch, auf dem dein Gesicht und das Lichtbild deines Ausweises sichtbar sind –{' '}
          <strong>Ausweisnummer und Anschrift bitte abdecken</strong>. Das Bild wird im privaten
          Speicher von PfotenNetz abgelegt und ausschließlich von der Administration angesehen, um
          Lichtbild, Vorname und Geburtsjahr mit deinen Angaben abzugleichen. Eine automatisierte
          Gesichtserkennung oder ein biometrischer Abgleich findet nicht statt; das Bild wird nicht
          weitergegeben und nach Abschluss der Prüfung nach 90 Tagen gelöscht.
        </p>
        <p>
          Ist die Prüfung erfolgreich, zeigt dein Profil 90 Tage lang „Identität vorab geprüft“.
          Dauerhaft bestätigt wird die Identität erst beim ersten Treffen mit einer Tierhalter:in:
          Dort gleicht sie oder er Ausweis und Gesicht persönlich ab. Erst danach führt dein Profil
          „Identität beim Treffen bestätigt“. Bestätigt die Tierhalter:in die Identität nicht, wird
          die Betreuung abgebrochen und der Vorgang geht an die Administration.
        </p>
        <p>
          Rechtsgrundlage für das Selfie mit Ausweis ist deine ausdrückliche Einwilligung (Art. 6
          Abs. 1 lit. a DSGVO), die du jederzeit mit Wirkung für die Zukunft widerrufen kannst; für
          den Live-Check beim Treffen die Durchführung des Vermittlungsvertrags und das berechtigte
          Interesse an der Sicherheit der Vermittlung (Art. 6 Abs. 1 lit. b und f DSGVO). Ohne
          Einwilligung kannst du weiterhin helfen, dann bleibt dein Profil jedoch als „Identität
          nicht geprüft“ gekennzeichnet.
        </p>

        <h2 className="text-2xl font-extrabold">Standortdaten und Hintergrund-Tracking</h2>
        <p>
          Erst wenn die betreuende Person in einer aktiven Betreuung „Live-Tracking starten“ wählt,
          erfasst PfotenNetz den genauen Standort (GPS, etwa alle 10 Sekunden oder nach 10 Metern),
          um die Betreuung live auf einer Karte anzuzeigen und einen Alarm auszulösen, wenn die
          vereinbarte Sicherheitszone verlassen wird. Vorher wird kein Standort erfasst.
        </p>
        <p>
          Die Standortdaten werden ausschließlich für diese Live-Anzeige und den Sicherheitszonen-
          Alarm verwendet – nicht für Werbung, Analyse oder Profilbildung und nicht an Dritte
          weitergegeben.
        </p>
        <p>
          Die Erfassung läuft auch dann weiter, wenn die App geschlossen ist oder nicht im
          Vordergrund verwendet wird (Berechtigung „Standort immer erlauben“). Vor der Freigabe
          zeigt die App dafür einen eigenen Hinweis und fragt die Einwilligung ausdrücklich ab.
        </p>
        <p>
          Empfänger der Standortdaten ist ausschließlich die Tierhalter:in der jeweiligen Betreuung.
          Die Erfassung endet mit „Tracking beenden“ oder mit dem Ende der Betreuung; die
          Berechtigung lässt sich jederzeit in den Android-Einstellungen unter „Apps → PfotenNetz →
          Berechtigungen → Standort“ widerrufen.
        </p>

        <h2 className="text-2xl font-extrabold">Öffentliche Notfallkarte</h2>
        <p>
          Wer eine Notfallkarte über den Teilen-Knopf freigibt, erzeugt einen Link, der 30 Tage
          gültig ist und jederzeit widerrufen werden kann. Wer diesen Link kennt, kann die Karte
          ohne Anmeldung aufrufen – das ist der Zweck der Funktion. Der Link enthält keine
          Kontodaten, sondern nur die freigegebenen Tierangaben.
        </p>

        <h2 className="text-2xl font-extrabold">Geschützter Erstkontakt</h2>
        <p>
          Der Erstkontakt soll über den integrierten Chat erfolgen. Telefonnummern und private
          Adressen werden nicht automatisch im öffentlichen Profil veröffentlicht.
        </p>

        <h2 className="text-2xl font-extrabold">Empfänger und Dienstleister</h2>
        <p>
          PfotenNetz nutzt technische Dienstleister, die Daten in unserem Auftrag verarbeiten:
          Supabase (Datenbank, Anmeldung und Dateispeicher, EU-Region Irland), Brevo (Versand von
          System-E-Mails), Expo (Zustellung von Push-Benachrichtigungen) sowie OpenStreetMap-Dienste
          (Ortssuche, Kartenkacheln, Routenberechnung). Eine Weitergabe zu Werbe- oder
          Analysezwecken findet nicht statt. Es werden keine Analyse-, Crash- oder Werbe-SDKs
          eingesetzt.
        </p>

        <h2 className="text-2xl font-extrabold">Speicherdauer</h2>
        <p>
          Standortpunkte einer Betreuung werden nach 30 Tagen gelöscht, Tracking-Sitzungen nach 12
          Monaten, Vermisstmeldungen nach 12 Monaten, hochgeladene Verifizierungsdokumente
          (einschließlich des Selfies mit sichtbarem Ausweis) nach Abschluss der Prüfung nach 90
          Tagen und Geräte-Tokens nach 180 Tagen ohne Aktivität. Notfallkarten-Links verfallen nach
          30 Tagen. Community-Bürgschaften bestehen, bis sie widerrufen werden oder das Konto
          gelöscht ist; widerrufene Bürgschaften bleiben zum Schutz vor erneutem Missbrauch
          dokumentiert. Fotos und Profilinhalte bestehen bis zur Löschung des Kontos oder bis sie
          selbst entfernt werden.
        </p>

        <h2 className="text-2xl font-extrabold">Deine Rechte</h2>
        <p>
          Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung,
          Datenübertragbarkeit und Widerspruch. Erteilte Einwilligungen kannst du jederzeit mit
          Wirkung für die Zukunft widerrufen. Außerdem kannst du dich bei einer
          Datenschutz-Aufsichtsbehörde beschweren.
        </p>

        <h2 className="text-2xl font-extrabold">Löschung</h2>
        <p>
          Du kannst dein Konto und die zugehörigen Daten jederzeit selbst löschen. Nutze dafür die{' '}
          <Link href="/account/delete" className="font-bold text-primary underline">
            Kontoverwaltung
          </Link>
          . Wenn du keinen Zugang mehr zu deinem Konto hast, fordere die Löschung per E-Mail an{' '}
          <a
            className="font-bold text-primary underline"
            href={`mailto:${LEGAL_ENTITY.email}?subject=L%C3%B6schung%20meines%20PfotenNetz-Kontos`}
          >
            {LEGAL_ENTITY.email}
          </a>{' '}
          an.
        </p>
        <p>
          Gelöscht werden Profil, Tiere, Nachrichten und Betreuungsdaten. Gesetzliche
          Aufbewahrungspflichten bleiben unberührt.
        </p>

        <h2 className="text-2xl font-extrabold">Kontakt</h2>
        <p>
          Fragen zum Datenschutz beantwortet {LEGAL_ENTITY.operatorName} unter{' '}
          <a className="font-bold text-primary underline" href={`mailto:${LEGAL_ENTITY.email}`}>
            {LEGAL_ENTITY.email}
          </a>
          .
        </p>
      </section>

      <p className="mt-10 text-sm">
        <Link href="/impressum" className="font-bold text-primary underline">
          Impressum
        </Link>{' '}
        ·{' '}
        <Link href="/legal/terms" className="font-bold text-primary underline">
          Nutzungsbedingungen
        </Link>
      </p>
    </main>
  );
}
