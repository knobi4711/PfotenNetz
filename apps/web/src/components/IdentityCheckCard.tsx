'use client';

import {
  IDENTITY_CHECK_GRACE_DAYS,
  useBookingIdentityStatus,
  useOwnProfile,
  useRecordIdentityCheck,
} from '@pfotennetz/supabase';
import { useState } from 'react';

/**
 * Live-Check bei der Betreuung: Der Tierhalter sieht den Helfer persönlich und
 * gleicht ihn mit dem Ausweis ab. Erst danach gilt die Identität dauerhaft als
 * bestätigt. Wird der Check verweigert, bricht die Betreuung ab und der Fall
 * landet bei der Administration (serverseitig, `record_booking_identity_check`).
 *
 * Der Live-Check ist auch nach dem Abschluss noch möglich (binnen
 * IDENTITY_CHECK_GRACE_DAYS), damit ein vergessener Abgleich nicht dauerhaft
 * die Verifizierung der Helferin verhindert.
 */
export function IdentityCheckCard({ bookingId }: { bookingId: string }) {
  const profile = useOwnProfile();
  const status = useBookingIdentityStatus(bookingId);
  const record = useRecordIdentityCheck();
  const [confirmingFailed, setConfirmingFailed] = useState(false);
  const [note, setNote] = useState('');

  const value = status.data;
  const viewer = profile.data;
  if (value === null || value === undefined || viewer === null || viewer === undefined) {
    return null;
  }
  const isAdmin = viewer.role === 'admin';
  const alreadyChecked = value.check_outcome === 'confirmed' || value.check_outcome === 'failed';

  if (alreadyChecked) {
    return (
      <section className="card p-6">
        <h2 className="text-xl font-extrabold text-on-surface">Identitätsprüfung</h2>
        <p className="mt-2 text-sm font-semibold text-green-700">
          {value.check_outcome === 'confirmed'
            ? 'Identität bestätigt – die Person gilt jetzt als authentifiziert.'
            : 'Identität nicht bestätigt. Die Betreuung ist abgebrochen; die Administration wurde informiert.'}
        </p>
        <p className="mt-1 text-sm text-on-surface-variant">
          {value.check_by_name ? `Erfasst von ${value.check_by_name}` : null}
          {value.checked_at ? ` am ${new Date(value.checked_at).toLocaleString('de-DE')}` : null}
        </p>
      </section>
    );
  }

  // Bereits dauerhaft bestätigt: keine Prüfung mehr nötig.
  if (value.helper_verified_via === 'identity_live') {
    return (
      <section className="card p-6">
        <h2 className="text-xl font-extrabold text-on-surface">Identitätsprüfung</h2>
        <p className="mt-2 text-sm text-on-surface-variant">
          Die Identität dieser Person wurde bereits bei einer früheren Betreuung bestätigt.
        </p>
      </section>
    );
  }

  const precheck =
    value.helper_verified_via === 'identity_selfie' || value.helper_verified_via === 'identity';

  return (
    <section className="card p-6">
      <h2 className="text-xl font-extrabold text-on-surface">Identität beim Treffen prüfen</h2>
      <p className="mt-2 text-sm text-on-surface-variant">
        <strong className="text-on-surface">{value.helper_name}</strong> ist noch nicht dauerhaft
        verifiziert.
        {precheck
          ? ' Das Selfie wurde vorab geprüft, aber niemand hat die Person mit dem Ausweis abgeglichen.'
          : ' Es gibt noch keine Vorprüfung.'}{' '}
        Bitte vergleiche beim ersten Treffen den Ausweis mit dem Gesicht. Erst danach gilt die
        Person als authentifiziert. Falls du den Abgleich beim Treffen vergessen hast, kannst du ihn
        hier noch bis {IDENTITY_CHECK_GRACE_DAYS} Tage nach der Betreuung nachholen.
      </p>
      <p className="mt-2 text-sm text-on-surface-variant">
        {value.helper_precheck_expires_at
          ? `Vorprüfung gültig bis ${new Date(value.helper_precheck_expires_at).toLocaleDateString('de-DE')}.`
          : null}
      </p>

      <label className="mt-4 block text-sm font-bold" htmlFor="identity-note">
        Bemerkung (optional)
      </label>
      <textarea
        id="identity-note"
        className="input mt-2 min-h-16 py-3"
        maxLength={500}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        disabled={record.isPending}
      />
      {record.isError ? (
        <p role="alert" className="mt-2 text-sm font-semibold text-error">
          {record.error.message}
        </p>
      ) : null}

      {confirmingFailed ? (
        <div className="mt-4 rounded-xl bg-error-container/60 p-4">
          <p className="text-sm font-semibold text-on-error-container">
            Identität nicht bestätigen? Die Administration wird informiert; eine noch nicht
            abgeschlossene Betreuung wird abgebrochen.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn-emergency"
              disabled={record.isPending}
              onClick={() =>
                record.mutate(
                  { bookingId, confirmed: false, note: note.trim() || null },
                  { onSettled: () => setConfirmingFailed(false) }
                )
              }
            >
              Ja, nicht bestätigen
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setConfirmingFailed(false)}
            >
              Abbrechen
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            className="btn-primary"
            disabled={record.isPending}
            onClick={() => record.mutate({ bookingId, confirmed: true, note: note.trim() || null })}
          >
            {record.isPending ? 'Wird gespeichert …' : 'Identität bestätigt'}
          </button>
          <button
            type="button"
            className="btn-emergency"
            disabled={record.isPending}
            onClick={() => setConfirmingFailed(true)}
          >
            Identität nicht bestätigt
          </button>
        </div>
      )}
      {isAdmin ? (
        <p className="mt-3 text-xs text-on-surface-variant">
          Als Administrator:in kannst du die Prüfung auch stellvertretend erfassen.
        </p>
      ) : null}
    </section>
  );
}
