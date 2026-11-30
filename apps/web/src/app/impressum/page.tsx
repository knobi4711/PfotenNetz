import Link from 'next/link';
import { LEGAL_ENTITY, PLATFORM_BROKER_NOTICE, legalEntityAddressLine } from '@pfotennetz/shared';

export const metadata = {
  title: 'Impressum · PfotenNetz',
};

/**
 * Impressum nach § 5 DDG. Betreiber ist eine Privatperson, daher keine
 * Register-, Umsatzsteuer- oder VSBG-Angaben und keine Angaben nach § 18
 * Abs. 2 MStV (keine journalistisch-redaktionellen Inhalte).
 */
export default function ImprintPage() {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-6 py-12 text-on-surface">
      <Link href="/" className="font-bold text-primary">
        ← PfotenNetz
      </Link>
      <h1 className="mt-8 text-4xl font-extrabold">Impressum</h1>
      <p className="mt-2 text-sm text-on-surface-variant">
        Angaben gemäß § 5 Digitale-Dienste-Gesetz (DDG)
      </p>

      <section className="mt-8 space-y-6 leading-7">
        <div>
          <h2 className="text-2xl font-extrabold">Anbieter</h2>
          <p className="mt-2">
            {LEGAL_ENTITY.operatorName}
            <br />
            {legalEntityAddressLine()}
            <br />
            {LEGAL_ENTITY.country}
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-extrabold">Kontakt</h2>
          <p className="mt-2">
            E-Mail:{' '}
            <a className="font-bold text-primary underline" href={`mailto:${LEGAL_ENTITY.email}`}>
              {LEGAL_ENTITY.email}
            </a>
            <br />
            Web: {LEGAL_ENTITY.website}
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-extrabold">Verantwortlich für den Inhalt</h2>
          <p className="mt-2">
            {LEGAL_ENTITY.operatorName}, Anschrift wie oben. PfotenNetz veröffentlicht keine
            journalistisch-redaktionellen Inhalte; eine Angabe nach § 18 Abs. 2 MStV ist daher nicht
            erforderlich.
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-extrabold">Rolle der Plattform</h2>
          <p className="mt-2">{PLATFORM_BROKER_NOTICE}</p>
        </div>

        <div>
          <h2 className="text-2xl font-extrabold">Haftung für Inhalte und Links</h2>
          <p className="mt-2">
            Für eigene Inhalte gelten die allgemeinen Gesetze. Für Inhalte, die Nutzer:innen
            einstellen, ist PfotenNetz nicht verantwortlich, solange keine Kenntnis von
            Rechtsverstößen besteht; gemeldete Inhalte werden geprüft und bei Verstößen entfernt.
            Für verlinkte fremde Inhalte ist der jeweilige Anbieter verantwortlich.
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-extrabold">Urheberrecht</h2>
          <p className="mt-2">
            Von Nutzer:innen eingestellte Inhalte bleiben deren Eigentum. Eine Verwendung von
            Inhalten der Plattform außerhalb der gesetzlichen Grenzen bedarf der Zustimmung.
          </p>
        </div>
      </section>

      <p className="mt-10 text-sm text-on-surface-variant">Stand: {LEGAL_ENTITY.updatedAt}</p>

      <p className="mt-6 text-sm">
        <Link href="/legal/privacy" className="font-bold text-primary underline">
          Datenschutzhinweise
        </Link>{' '}
        ·{' '}
        <Link href="/legal/terms" className="font-bold text-primary underline">
          Nutzungsbedingungen
        </Link>
      </p>
    </main>
  );
}
