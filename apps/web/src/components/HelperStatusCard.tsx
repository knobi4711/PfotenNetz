'use client';

import {
  useDisableHelperMode,
  useEnableHelperMode,
  useMyVouches,
  useOwnProfile,
  useOwnVerifications,
  useRecordConsent,
  useRemoveVerificationFile,
  useRequestHelperStatus,
  useRevokeVouch,
  useUploadVerificationFile,
  verifiedViaLabel,
  type Verification,
  type Vouch,
} from '@pfotennetz/supabase';
import { LEGAL_VERSION } from '@pfotennetz/shared';
import { useState } from 'react';

const VERIFICATION_LABELS: Record<string, string> = {
  selfie_id: 'Selfie mit Ausweis',
  id_document: 'Ausweisdokument',
  liability_insurance: 'Haftpflichtversicherung',
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'In Prüfung',
  approved: 'Bestätigt',
  rejected: 'Abgelehnt',
  expired: 'Abgelaufen',
};

function fileName(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] ?? path;
}

/** Datei je offener Prüfanfrage: hochladen, auflisten, wieder entfernen. */
function VerificationUploader({ verification }: { verification: Verification }) {
  const upload = useUploadVerificationFile();
  const remove = useRemoveVerificationFile();
  const isPending = verification.status === 'pending';

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const buffer = await file.arrayBuffer();
    upload.mutate({
      verificationId: verification.id,
      file: { fileData: buffer, contentType: file.type, fileName: file.name },
    });
  };

  return (
    <li className="rounded-xl border border-outline-variant/40 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold text-on-surface">
          {VERIFICATION_LABELS[verification.type] ?? verification.type}
        </p>
        <span className="text-sm text-on-surface-variant">
          {STATUS_LABELS[verification.status] ?? verification.status}
        </span>
      </div>
      {verification.storage_paths.length > 0 ? (
        <ul className="mt-2 space-y-1">
          {verification.storage_paths.map((path) => (
            <li key={path} className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate text-on-surface">{fileName(path)}</span>
              {isPending ? (
                <button
                  type="button"
                  className="shrink-0 text-xs font-bold text-error underline disabled:opacity-50"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate({ verificationId: verification.id, path })}
                >
                  Entfernen
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-on-surface-variant">Noch kein Dokument hochgeladen.</p>
      )}
      {isPending ? (
        <label className="btn-secondary mt-3 inline-block cursor-pointer">
          {upload.isPending ? 'Wird hochgeladen …' : 'Dokument auswählen'}
          <input
            type="file"
            accept="image/jpeg,image/png"
            className="sr-only"
            disabled={upload.isPending}
            onChange={(event) => {
              void onFile(event.target.files?.[0]);
              event.currentTarget.value = '';
            }}
          />
        </label>
      ) : null}
      {upload.isError ? (
        <p role="alert" className="mt-2 text-sm text-error">
          Upload fehlgeschlagen: {upload.error.message}
        </p>
      ) : null}
      {remove.isError ? (
        <p role="alert" className="mt-2 text-sm text-error">
          Datei konnte nicht entfernt werden: {remove.error.message}
        </p>
      ) : null}
    </li>
  );
}

/**
 * Pendant zur mobilen Helper-Status-Karte. Helfen braucht keine Prüfung mehr:
 * Die Rolle reicht, das Badge (verified_via) sagt ehrlich, wie viel geprüft
 * wurde. Rollen- und Vertrauensfelder setzt ausschließlich der Server.
 */
/** Eigene vergebene Bürgschaft mit Widerruf (gleiche Regeln wie in der App). */
function VouchEntry({ vouch }: { vouch: Vouch }) {
  const revoke = useRevokeVouch();
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const isActive = vouch.status === 'active';

  return (
    <li className="rounded-xl border border-outline-variant/40 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-on-surface">{vouch.counterpart_name}</span>
        <span className="text-xs font-bold text-on-surface-variant">
          {isActive ? 'aktiv' : 'erlöschen'}
        </span>
      </div>
      {vouch.note ? <p className="mt-1 text-sm text-on-surface-variant">„{vouch.note}“</p> : null}
      {isActive ? (
        confirming ? (
          <div className="mt-2">
            <label
              className="text-xs font-bold text-on-surface"
              htmlFor={`revoke-own-${vouch.vouch_id}`}
            >
              Grund der Rücknahme (optional)
            </label>
            <textarea
              id={`revoke-own-${vouch.vouch_id}`}
              className="input mt-1 min-h-16 py-2 text-sm"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={revoke.isPending}
            />
            <div className="mt-2 flex flex-wrap gap-3">
              <button
                type="button"
                className="btn-emergency"
                disabled={revoke.isPending}
                onClick={() =>
                  revoke.mutate(
                    { vouchId: vouch.vouch_id, reason: reason.trim() || null },
                    { onSettled: () => setConfirming(false) }
                  )
                }
              >
                Bürgschaft zurücknehmen
              </button>
              <button type="button" className="btn-secondary" onClick={() => setConfirming(false)}>
                Abbrechen
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="mt-2 text-xs font-bold text-error underline"
            onClick={() => setConfirming(true)}
          >
            Bürgschaft zurücknehmen
          </button>
        )
      ) : null}
      {revoke.isError ? (
        <p role="alert" className="mt-2 text-xs font-semibold text-error">
          {revoke.error.message}
        </p>
      ) : null}
    </li>
  );
}

export function HelperStatusCard({ className = '' }: { className?: string }) {
  const profile = useOwnProfile();
  const vouches = useMyVouches();
  const requestVerification = useRequestHelperStatus();
  const recordConsent = useRecordConsent();
  const enableHelper = useEnableHelperMode();
  const disableHelper = useDisableHelperMode();
  const verifications = useOwnVerifications();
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
  const given = (vouches.data ?? []).filter((entry) => entry.direction === 'given');
  const activeVouches = received.filter((entry) => entry.status === 'active').length;
  const myVerifications = (verifications.data ?? []).filter(
    (entry) =>
      entry.type === 'selfie_id' ||
      entry.type === 'id_document' ||
      entry.type === 'liability_insurance'
  );
  // Nur offene Anfragen bekommen den Upload. Abgelaufene/abgelehnte Zeilen sind
  // Historie und dürfen den (neuen) Antrag nicht verstellen.
  const openVerifications = myVerifications.filter((entry) => entry.status === 'pending');
  const historyVerifications = myVerifications.filter((entry) => entry.status !== 'pending');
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

      {given.length > 0 ? (
        <div className="mt-5">
          <p className="font-bold text-on-surface-variant">Selbst vergeben</p>
          <ul className="mt-2 space-y-3 text-sm">
            {given.map((entry) => (
              <VouchEntry key={entry.vouch_id} vouch={entry} />
            ))}
          </ul>
        </div>
      ) : null}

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
            Lade ein Selfie hoch, auf dem dein Gesicht und das Lichtbild deines Ausweises sichtbar
            sind (JPG oder PNG, bis 20 MB). Bitte Ausweisnummer und Anschrift abdecken. Die
            Administration prüft das Bild; danach giltst du 90 Tage als „Identität vorab geprüft“.
            Dauerhaft bestätigt wird die Identität beim ersten Treffen durch den Tierhalter.
          </p>
          {openVerifications.length > 0 ? (
            <ul className="mt-4 space-y-4">
              {openVerifications.map((verification) => (
                <VerificationUploader key={verification.id} verification={verification} />
              ))}
            </ul>
          ) : (
            <>
              <p className="mt-3 text-sm text-on-surface-variant">
                {historyVerifications.length > 0
                  ? 'Deine letzte Prüfanfrage ist abgelaufen. Stelle eine neue an, um ein Selfie mit Ausweis hochzuladen.'
                  : 'Noch keine Prüfanfrage gestellt. Stelle eine an, um ein Selfie mit Ausweis hochzuladen.'}
              </p>
              <button
                type="button"
                className="btn-secondary mt-3"
                disabled={requestVerification.isPending || recordConsent.isPending}
                onClick={async () => {
                  // Einwilligung vor der Prüfanfrage nachweisen (Art. 7 Abs. 1 DSGVO).
                  await recordConsent.mutateAsync({
                    kind: 'identity_selfie',
                    documentVersion: LEGAL_VERSION,
                    source: 'web',
                  });
                  requestVerification.mutate();
                }}
              >
                {requestVerification.isPending ? 'Wird angefragt …' : 'Identitätsprüfung anfragen'}
              </button>
            </>
          )}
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
