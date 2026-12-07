'use client';

import { LEGAL_VERSION } from '@pfotennetz/shared';
import { needsLegalReacceptance, useOwnConsents, useRecordConsent } from '@pfotennetz/supabase';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

/**
 * AGB und Datenschutz haben sich geändert: Wer die aktuelle Fassung noch nicht
 * akzeptiert hat, bestätigt sie hier einmalig. Ohne Bestätigung blockiert das
 * Overlay die App nicht hart — Helfen und Chat laufen weiter —, aber die
 * Zustimmung wird ehrlich eingesammelt und mit Fassung und Zeitpunkt gespeichert.
 *
 * Nicht auf Rechtsseiten und im Login: dort wird ohnehin nichts Verpflichtendes
 * getan, und ein Overlay über dem Impressum wäre sinnlos.
 */
export function LegalReacceptanceNotice() {
  const pathname = usePathname();
  const consents = useOwnConsents();
  const record = useRecordConsent();
  const [dismissed, setDismissed] = useState(false);

  const hidden =
    pathname?.startsWith('/legal') ||
    pathname?.startsWith('/impressum') ||
    pathname?.startsWith('/kinderschutz') ||
    pathname?.startsWith('/reset-password') ||
    pathname?.startsWith('/account');

  if (hidden || dismissed || consents.isPending || consents.isError) return null;
  if (consents.data === undefined) return null;
  if (consents.data.length === 0) return null; // nicht eingeloggt oder ganz frisch
  if (!needsLegalReacceptance(consents.data, LEGAL_VERSION)) return null;

  const confirm = async () => {
    await record.mutateAsync({
      kind: 'terms',
      documentVersion: LEGAL_VERSION,
      source: 'web',
    });
    await record.mutateAsync({
      kind: 'privacy',
      documentVersion: LEGAL_VERSION,
      source: 'web',
    });
    setDismissed(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="legal-reaccept-title"
      className="fixed bottom-4 left-1/2 z-50 w-[min(92vw,44rem)] -translate-x-1/2 rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 shadow-[var(--shadow-level-2)]"
    >
      <h2 id="legal-reaccept-title" className="text-lg font-extrabold text-on-surface">
        Nutzungsbedingungen und Datenschutz angepasst
      </h2>
      <p className="mt-1 text-sm text-on-surface-variant">
        Wir haben die Texte zum Identitätsnachweis ergänzt: Selfie mit Ausweis, Admin-Vorprüfung und
        die Bestätigung beim ersten Treffen. Bitte lies die aktualisierte Fassung und bestätige sie
        einmalig.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn-primary"
          disabled={record.isPending}
          onClick={() => void confirm()}
        >
          {record.isPending ? 'Wird gespeichert …' : 'Ich stimme zu'}
        </button>
        <a
          href="/legal/terms"
          target="_blank"
          rel="noreferrer"
          className="text-sm font-bold text-primary underline"
        >
          Nutzungsbedingungen
        </a>
        <a
          href="/legal/privacy"
          target="_blank"
          rel="noreferrer"
          className="text-sm font-bold text-primary underline"
        >
          Datenschutz
        </a>
        <button
          type="button"
          className="ml-auto text-sm text-on-surface-variant underline"
          onClick={() => setDismissed(true)}
        >
          Später
        </button>
      </div>
      {record.isError ? (
        <p role="alert" className="mt-2 text-sm font-semibold text-error">
          {record.error.message}
        </p>
      ) : null}
    </div>
  );
}
