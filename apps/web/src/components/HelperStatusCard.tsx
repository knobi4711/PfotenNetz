'use client';

import {
  useDisableHelperMode,
  useEnableHelperMode,
  useMyVouches,
  useOwnProfile,
  useRequestHelperStatus,
  verifiedViaLabel,
} from '@pfotennetz/supabase';
import { useState } from 'react';

/**
 * Pendant zur mobilen Helper-Status-Karte. Helfen braucht keine Prüfung mehr:
 * Die Rolle reicht, das Badge (verified_via) sagt ehrlich, wie viel geprüft
 * wurde. Rollen- und Vertrauensfelder setzt ausschließlich der Server.
 */
export function HelperStatusCard({ className = '' }: { className?: string }) {
  const profile = useOwnProfile();
  const vouches = useMyVouches();
  const requestVerification = useRequestHelperStatus();
  const enableHelper = useEnableHelperMode();
  const disableHelper = useDisableHelperMode();
  const [confirmedDisable, setConfirmedDisable] = useState(false);

  if (profile.isPending) {
    return (
      <section className={`card p-7 ${className}`}>
        <h2 className="text-xl font-extrabold text-on-surface">Helper-Profil</h2>
        <p className="mt-4 text-sm text-on-surface-variant">Profil wird geladen …</p>
      </section>
    );
  }
  const value = profile.data;
  if (value === null || value === undefined) {
    return (
      <section className={`card p-7 ${className}`}>
        <h2 className="text-xl font-extrabold text-on-surface">Helper-Profil</h2>
        <p role="alert" className="mt-4 text-sm text-error">
          Profil konnte nicht geladen werden.
        </p>
      </section>
    );
  }

  const isAdmin = value.role === 'admin';
  const isHelper = value.role === 'helper' || isAdmin;
  const badge = verifiedViaLabel(value.trust_level, value.verified_via);
  const received = (vouches.data ?? []).filter((entry) => entry.direction === 'received');
  const activeVouches = received.filter((entry) => entry.status === 'active').length;
  const roleLabel = isAdmin ? 'Administrator' : isHelper ? 'Helper:in' : 'Nutzer:in';

  return (
    <section className={`card p-7 ${className}`}>
      <h2 className="text-xl font-extrabold text-on-surface">Helper-Profil</h2>
      <p className="mt-2 text-sm text-on-surface-variant">
        Wer helfen möchte, erscheint in der Helfersuche – ohne vorgeschaltete Prüfung. Was geprüft
        ist, steht ehrlich auf dem Profil.
      </p>

      <dl className="mt-5 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-bold text-on-surface-variant">Rolle</dt>
          <dd className="text-on-surface">{roleLabel}</dd>
        </div>
        <div>
          <dt className="font-bold text-on-surface-variant">Vertrauen</dt>
          <dd className="text-on-surface">{badge.longLabel}</dd>
        </div>
        <div>
          <dt className="font-bold text-on-surface-variant">Aktive Bürgschaften</dt>
          <dd className="text-on-surface">{`${activeVouches} von 2`}</dd>
        </div>
        <div>
          <dt className="font-bold text-on-surface-variant">Standort</dt>
          <dd className="text-on-surface">
            {value.location_updated_at
              ? `Gespeichert (${new Date(value.location_updated_at).toLocaleDateString('de-DE')})`
              : 'Noch nicht gespeichert'}
          </dd>
        </div>
      </dl>

      {received.length > 0 ? (
        <ul className="mt-4 space-y-1 text-sm text-on-surface-variant">
          {received.map((entry) => (
            <li key={entry.vouch_id}>
              <span className="font-semibold text-on-surface">{entry.counterpart_name}</span>
              {entry.status === 'active' ? ' bürgt für dich' : ' – Bürgschaft erloschen'}
              {entry.note ? ` – „${entry.note}“` : ''}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-on-surface-variant">
          Noch keine Bürgschaften. Zwei unabhängige Bürgschaften verifizierter Helfer:innen vergeben
          „Von der Community bestätigt“.
        </p>
      )}

      {!isHelper ? (
        <div className="mt-6">
          <p className="text-sm text-on-surface-variant">
            Voraussetzungen: private Wohnadresse und mindestens ein aktives Verfügbarkeitsfenster.
          </p>
          <button
            type="button"
            className="btn-primary mt-3"
            disabled={enableHelper.isPending}
            onClick={() => enableHelper.mutate()}
          >
            {enableHelper.isPending ? 'Wird aktiviert …' : 'Als Helper:in auftreten'}
          </button>
          {enableHelper.isError ? (
            <p role="alert" className="mt-2 text-sm text-error">
              {enableHelper.error.message}
            </p>
          ) : null}
        </div>
      ) : null}

      {value.role === 'helper' ? (
        <div className="mt-6">
          {confirmedDisable ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm font-semibold text-on-surface">
                Wirklich keine Hilfe mehr anbieten?
              </p>
              <button
                type="button"
                className="btn-emergency"
                disabled={disableHelper.isPending}
                onClick={() => {
                  disableHelper.mutate(undefined, {
                    onSettled: () => setConfirmedDisable(false),
                  });
                }}
              >
                Ja, aufhören
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setConfirmedDisable(false)}
              >
                Abbrechen
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setConfirmedDisable(true)}
            >
              Nicht mehr als Helper:in auftreten
            </button>
          )}
          {disableHelper.isError ? (
            <p role="alert" className="mt-2 text-sm text-error">
              {disableHelper.error.message}
            </p>
          ) : null}
        </div>
      ) : null}

      {value.trust_level !== 'silver' ? (
        <div id="identitaet" className="mt-6 rounded-xl border border-outline-variant/40 p-4">
          <p className="text-sm font-bold text-on-surface">Identität prüfen lassen (optional)</p>
          <p className="mt-1 text-sm text-on-surface-variant">
            Ausweis und Haftpflichtversicherung werden durch die Administration geprüft. Ergebnis
            ist „Identität geprüft“. Eine Community-Bürgschaft zählt dafür bewusst nicht.
          </p>
          <button
            type="button"
            className="btn-secondary mt-3"
            disabled={requestVerification.isPending}
            onClick={() => requestVerification.mutate()}
          >
            {requestVerification.isPending ? 'Wird angefragt …' : 'Identitätsprüfung anfragen'}
          </button>
          {requestVerification.isError ? (
            <p role="alert" className="mt-2 text-sm text-error">
              {requestVerification.error.message}
            </p>
          ) : null}
          {requestVerification.isSuccess ? (
            <p role="status" className="mt-2 text-sm font-semibold text-green-700">
              Anfrage eingegangen. Die Administration prüft sie.
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
