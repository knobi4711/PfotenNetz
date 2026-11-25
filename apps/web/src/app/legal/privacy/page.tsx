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
          Während einer aktiven Betreuung erfasst PfotenNetz den genauen Standort der betreuenden
          Person (GPS, etwa alle 10 Sekunden oder nach 10 Metern), um die Betreuung live auf einer
          Karte anzuzeigen und einen Alarm auszulösen, wenn die vereinbarte Sicherheitszone
          verlassen wird.
        </p>
        <p>
          Die Erfassung läuft auch dann weiter, wenn die App geschlossen ist oder nicht im
          Vordergrund verwendet wird (Berechtigung „Standort immer erlauben“). Vor der Freigabe
          zeigt die App dafür einen eigenen Hinweis und fragt die Einwilligung ausdrücklich ab.
        </p>
        <p>
          Empfänger der Standortdaten ist ausschließlich die Tierhalter:in der jeweiligen
          Betreuung. Die Erfassung endet mit „Tracking beenden“ oder mit dem Ende der Betreuung;
          die Berechtigung lässt sich jederzeit in den Android-Einstellungen unter „Apps →
          PfotenNetz → Berechtigungen → Standort“ widerrufen.
        </p>
        <h2 className="text-2xl font-extrabold">Geschützter Erstkontakt</h2>
        <p>
          Der Erstkontakt soll über den integrierten Chat erfolgen. Telefonnummern und private
          Adressen werden nicht automatisch im öffentlichen Profil veröffentlicht.
        </p>
        <h2 className="text-2xl font-extrabold">Löschung</h2>
        <p>
          Daten werden nach dem dokumentierten Aufbewahrungskonzept gelöscht oder anonymisiert. Die
          produktiven Löschjobs und die abschließende rechtliche Prüfung sind vor dem Livebetrieb
          einzurichten.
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
