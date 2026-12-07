import Link from 'next/link';
import { LEGAL_ENTITY, PLATFORM_BROKER_NOTICE, legalEntityAddressLine } from '@pfotennetz/shared';

export const metadata = {
  title: 'Nutzungsbedingungen · PfotenNetz',
};

export default function TermsPage() {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-6 py-12 text-on-surface">
      <Link href="/" className="font-bold text-primary">
        ← PfotenNetz
      </Link>
      <h1 className="mt-8 text-4xl font-extrabold">Nutzungsbedingungen</h1>
      <p className="mt-2 text-sm text-on-surface-variant">Stand: {LEGAL_ENTITY.updatedAt}</p>
      <section className="mt-8 space-y-6 leading-7">
        <h2 className="text-2xl font-extrabold">1. Anbieter und Geltungsbereich</h2>
        <p>
          PfotenNetz wird betrieben von {LEGAL_ENTITY.operatorName}, {legalEntityAddressLine()},
          erreichbar unter{' '}
          <a className="font-bold text-primary underline" href={`mailto:${LEGAL_ENTITY.email}`}>
            {LEGAL_ENTITY.email}
          </a>
          . Diese Bedingungen gelten für die Nutzung der App und der Webseite.
        </p>

        <h2 className="text-2xl font-extrabold">2. Vermittlungsplattform</h2>
        <p>{PLATFORM_BROKER_NOTICE}</p>
        <p>
          PfotenNetz ist deutschlandweit nutzbar. Betreuungsvereinbarungen kommen ausschließlich
          zwischen den beteiligten Personen zustande.
        </p>

        <h2 className="text-2xl font-extrabold">3. Mindestalter</h2>
        <p>
          Die Nutzung ist Personen ab 18 Jahren vorbehalten. Das Mindestalter ist bei der
          Registrierung zu bestätigen. Bei begründetem Verdacht auf ein geringeres Alter wird das
          Konto gesperrt.
        </p>

        <h2 className="text-2xl font-extrabold">4. Eigenverantwortung und Kennenlernen</h2>
        <p>
          Vor jeder ersten Betreuung müssen sich die Beteiligten persönlich kennenlernen und ein
          Probetreffen vereinbaren. Angaben, Verfügbarkeit, Preise und Eignung sind eigenständig zu
          prüfen.
        </p>

        <h2 className="text-2xl font-extrabold">5. Identitätsnachweis und Verifizierung</h2>
        <p>
          Helfer:innen können ihre Identität freiwillig prüfen lassen: zunächst durch ein Selfie mit
          sichtbarem Lichtbild auf dem Ausweis, das die Administration prüft, danach beim ersten
          Treffen durch Abgleich des Ausweises mit der Person seitens der Tierhalter:in. Der
          Live-Check ist Voraussetzung für eine dauerhafte Verifizierung; ohne ihn wird die
          Betreuung nicht fortgesetzt. Eine Verifizierung ist eine Momentaufnahme und keine Garantie
          für spätere Zuverlässigkeit. Ein Anspruch auf Verifizierung besteht nicht.
        </p>

        <h2 className="text-2xl font-extrabold">6. Haftung und Versicherung</h2>
        <p>
          Die Plattform kann die Richtigkeit von Profilen, die Eignung einer Betreuungsperson oder
          den Betreuungserfolg nicht garantieren. Nutzer:innen müssen ihren eigenen Haftpflicht- und
          Tierhalterhaftpflichtschutz einschließlich Fremdhütung prüfen.
        </p>
        <p>
          Die Plattform kann die Richtigkeit von Profilen, die Eignung einer Betreuungsperson oder
          den Betreuungserfolg nicht garantieren. Nutzer:innen müssen ihren eigenen Haftpflicht- und
          Tierhalterhaftpflichtschutz einschließlich Fremdhütung prüfen.
        </p>

        <h2 className="text-2xl font-extrabold">7. Vergütung</h2>
        <p>
          Vorrangig ist unentgeltliche Gegenseitigkeit über die Nachbarschafts-Stunden vorgesehen.
          Geldzahlungen dürfen nur im Rahmen der geltenden steuer-, sozial- und gewerberechtlichen
          Vorschriften vereinbart werden. PfotenNetz führt keine Zahlungen aus und ist an der
          Abwicklung einer Zahlung nicht beteiligt; Nutzer:innen sind selbst für Meldungen und
          Abgaben verantwortlich.
        </p>

        <h2 className="text-2xl font-extrabold">8. Meldungen und Moderation</h2>
        <p>
          Gefahren, Missbrauch und falsche Angaben können gemeldet werden. PfotenNetz darf Inhalte
          bei Verstößen sperren oder entfernen; eine dauerhafte Verfügbarkeit wird nicht
          zugesichert. Nutzer:innen können andere Nutzer:innen blockieren.
        </p>

        <h2 className="text-2xl font-extrabold">9. Konto und Beendigung</h2>
        <p>
          Das eigene Konto kann jederzeit selbst gelöscht werden. PfotenNetz kann Konten bei
          Verstößen gegen diese Bedingungen sperren oder löschen.
        </p>

        <h2 className="text-2xl font-extrabold">10. Änderungen</h2>
        <p>
          Änderungen dieser Bedingungen werden in der App oder auf der Webseite angekündigt. Es gilt
          die jeweils veröffentlichte Fassung.
        </p>
      </section>
      <p className="mt-10 text-sm">
        <Link href="/legal/privacy" className="font-bold text-primary underline">
          Datenschutzhinweise
        </Link>{' '}
        ·{' '}
        <Link href="/impressum" className="font-bold text-primary underline">
          Impressum
        </Link>
      </p>
    </main>
  );
}
