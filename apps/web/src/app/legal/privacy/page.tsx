import Link from 'next/link';

export default function PrivacyPage() {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-6 py-12 text-on-surface">
      <Link href="/" className="font-bold text-primary">
        ← PfotenNetz
      </Link>
      <h1 className="mt-8 text-4xl font-extrabold">Datenschutzhinweise</h1>
      <p className="mt-4 rounded-xl bg-warning-container p-4 text-sm">
        Technischer Entwurf – Verantwortliche Stelle, Rechtsgrundlagen, Aufbewahrungsfristen und
        Betroffenenrechte müssen vor Veröffentlichung ergänzt und rechtlich geprüft werden.
      </p>
      <section className="mt-8 space-y-6 leading-7">
        <h2 className="text-2xl font-extrabold">Verarbeitete Daten</h2>
        <p>
          Wir verarbeiten Kontodaten, Tierprofile, Betreuungsanfragen, Nachrichten,
          Verifizierungsstatus und – nur mit Freigabe – gerundete Standortdaten. Exakte Wohnadressen
          werden nicht öffentlich angezeigt.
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
        <h2 className="text-2xl font-extrabold">Geschützter Erstkontakt</h2>
        <p>
          Der Erstkontakt soll über den integrierten Chat erfolgen. Telefonnummern und private
          Adressen werden nicht automatisch im öffentlichen Profil veröffentlicht.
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
            href="mailto:hallo@pfotennetz.app?subject=L%C3%B6schung%20meines%20PfotenNetz-Kontos"
          >
            hallo@pfotennetz.app
          </a>{' '}
          an.
        </p>
        <p>
          Gelöscht werden Profil, Tiere, Nachrichten und Betreuungsdaten. Gesetzliche
          Aufbewahrungspflichten bleiben unberührt. Weitere Daten werden nach dem dokumentierten
          Aufbewahrungskonzept gelöscht oder anonymisiert.
        </p>
        <h2 className="text-2xl font-extrabold">Kontakt</h2>
        <p>
          Die Kontaktdaten der verantwortlichen Stelle werden vor Veröffentlichung im Impressum
          ergänzt.
        </p>
      </section>
    </main>
  );
}
