'use client';

import {
  useAdminHelperVerifications,
  useCommunityVerifications,
  useDecideHelperApplication,
  useOwnProfile,
  useRevokeVouch,
  useVerificationFileUrl,
} from '@pfotennetz/supabase';
import { useState } from 'react';
import { WebHeader } from '../../../components/WebHeader';

const TYPE_LABELS = {
  id_document: 'Ausweis',
  liability_insurance: 'Haftpflichtversicherung',
} as const;

function groupByUser<T extends { user_id: string }>(requests: T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const request of requests) {
    groups.set(request.user_id, [...(groups.get(request.user_id) ?? []), request]);
  }
  return [...groups.values()];
}

function fileName(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] ?? path;
}

/**
 * Öffnet ein hochgeladenes Dokument über einen kurzlebigen signierten Link.
 * Storage-RLS erlaubt Admins das Lesen; der Link selbst wird nie im HTML
 * hinterlegt, sondern erst auf Klick erzeugt.
 */
function DocumentButton({ path }: { path: string }) {
  const url = useVerificationFileUrl();
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="text-sm font-bold text-primary underline disabled:opacity-50"
        disabled={url.isPending}
        onClick={() =>
          url.mutate(path, {
            onSuccess: (signedUrl) => {
              window.open(signedUrl, '_blank', 'noopener,noreferrer');
            },
          })
        }
      >
        {url.isPending ? 'Wird geöffnet …' : `Ansehen: ${fileName(path)}`}
      </button>
      {url.isError ? (
        <span role="alert" className="text-xs font-semibold text-error">
          {url.error.message}
        </span>
      ) : null}
      {copiedPath === path ? (
        <span role="status" className="text-xs text-on-surface-variant">
          Link kopiert
        </span>
      ) : null}
      <button
        type="button"
        className="text-xs text-on-surface-variant underline"
        onClick={() => {
          void navigator.clipboard?.writeText(path).then(() => setCopiedPath(path));
        }}
      >
        Pfad kopieren
      </button>
    </span>
  );
}

/** Eine Entscheidung für den ganzen Antrag: alle Nachweise gemeinsam. */
function RequestDecision({
  userId,
  requests,
  reason,
}: {
  userId: string;
  requests: { verification_id: string; verification_type: string }[];
  reason: string;
}) {
  const decision = useDecideHelperApplication();
  const [confirming, setConfirming] = useState<'approved' | 'rejected' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = (status: 'approved' | 'rejected') => {
    setError(null);
    decision.mutate(
      {
        userId,
        status,
        rejectionReason: status === 'rejected' ? reason || null : null,
      },
      {
        onSuccess: () => setConfirming(null),
        onError: (caught) => {
          setError(caught instanceof Error ? caught.message : String(caught));
          setConfirming(null);
        },
      }
    );
  };

  if (confirming !== null) {
    return (
      <div className="mt-5 rounded-xl border border-outline-variant/60 bg-surface-container-low p-4">
        <p className="text-sm font-semibold text-on-surface">
          {confirming === 'approved'
            ? `Antrag annehmen? Alle ${requests.length} Nachweise werden freigegeben und das Profil erscheint als „Identität geprüft“.`
            : `Antrag ablehnen? Alle ${requests.length} Nachweise werden mit dem eingetragenen Grund abgelehnt.`}
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <button
            type="button"
            className={confirming === 'approved' ? 'btn-primary' : 'btn-emergency'}
            disabled={decision.isPending}
            onClick={() => run(confirming)}
          >
            {decision.isPending
              ? 'Wird gespeichert …'
              : confirming === 'approved'
                ? 'Ja, annehmen'
                : 'Ja, ablehnen'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={decision.isPending}
            onClick={() => setConfirming(null)}
          >
            Abbrechen
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-5 border-t border-outline-variant/40 pt-5">
      <p className="text-sm font-semibold text-on-surface">Entscheidung für diesen Antrag</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          className="btn-primary"
          disabled={decision.isPending}
          onClick={() => setConfirming('approved')}
        >
          Antrag annehmen
        </button>
        <button
          type="button"
          className="btn-emergency"
          disabled={decision.isPending}
          onClick={() => setConfirming('rejected')}
        >
          Antrag ablehnen
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-sm font-semibold text-error">
          Anfrage konnte nicht verarbeitet werden: {error}
        </p>
      ) : null}
    </div>
  );
}

export default function HelperVerificationAdminPage() {
  const profile = useOwnProfile();
  const query = useAdminHelperVerifications();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const requestGroups = groupByUser(query.data ?? []);

  if (profile.isPending)
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-surface p-10 text-center">
        Berechtigung wird geprüft …
      </main>
    );
  if (profile.data?.role !== 'admin') {
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-surface">
        <WebHeader backHref="/" backLabel="Dashboard" />
        <p
          role="alert"
          className="mx-auto mt-12 max-w-2xl rounded-xl bg-error-container p-5 text-on-error-container"
        >
          Diese Ansicht ist nur für Administrator:innen verfügbar.
        </p>
      </main>
    );
  }

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-surface">
      <WebHeader backHref="/" backLabel="Dashboard" />
      <div className="mx-auto max-w-4xl px-6 py-10">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-primary">Administration</p>
        <h1 className="mt-2 text-4xl font-extrabold text-on-surface">Helper-Anfragen</h1>
        <p className="mt-3 text-on-surface-variant">
          Ausweis und Haftpflichtversicherung prüfen. Nach beiden Freigaben erscheint das Profil als
          „Identität geprüft“. Annehmen kann jede Prüfung einzeln oder der ganze Antrag auf einmal.
        </p>
        {query.isPending ? (
          <p className="py-12 text-center text-on-surface-variant">Anfragen werden geladen …</p>
        ) : null}
        {query.isError ? (
          <p
            role="alert"
            className="mt-8 rounded-xl bg-error-container p-4 text-on-error-container"
          >
            Anfragen konnten nicht geladen werden: {query.error.message}
          </p>
        ) : null}
        {!query.isPending && !query.isError && !requestGroups.length ? (
          <div className="card mt-8 p-8 text-center text-on-surface-variant">
            Keine offenen Helper-Anfragen vorhanden.
          </div>
        ) : null}
        <div className="mt-8 space-y-5">
          {requestGroups.map((requests) => {
            const request = requests[0];
            if (!request) return null;
            const uploadedDocs = requests.reduce(
              (sum, entry) => sum + entry.storage_paths.length,
              0
            );
            const missing = requests.filter((entry) => entry.storage_paths.length === 0);
            return (
              <article key={request.user_id} className="card p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold text-on-surface">
                      {request.display_name}
                    </h2>
                    <p className="mt-1 text-sm text-on-surface-variant">{request.email}</p>
                  </div>
                  <time className="text-sm text-on-surface-variant">
                    {new Date(request.created_at).toLocaleDateString('de-DE')}
                  </time>
                </div>
                <p className="mt-4 text-sm font-semibold text-on-surface-variant">
                  {requests.length} Prüfungen · {uploadedDocs} Dokument(e)
                </p>
                {missing.length > 0 ? (
                  <p
                    role="status"
                    className="mt-2 rounded-lg bg-error-container/60 px-3 py-2 text-sm text-on-error-container"
                  >
                    Ohne Dokument:{' '}
                    {missing
                      .map(
                        (entry) =>
                          TYPE_LABELS[entry.verification_type as keyof typeof TYPE_LABELS] ??
                          entry.verification_type
                      )
                      .join(', ')}
                    . Ohne Nachweis lässt sich die Identität nicht prüfen.
                  </p>
                ) : null}
                <label
                  className="mt-5 block text-sm font-bold"
                  htmlFor={`reason-${request.user_id}`}
                >
                  Ablehnungsgrund (optional)
                </label>
                <textarea
                  id={`reason-${request.user_id}`}
                  value={reasons[request.user_id] ?? ''}
                  onChange={(event) =>
                    setReasons((current) => ({
                      ...current,
                      [request.user_id]: event.target.value,
                    }))
                  }
                  className="input mt-2 min-h-24 py-3"
                />
                <div className="mt-5 divide-y divide-outline-variant/40 rounded-xl border border-outline-variant/50">
                  {requests.map((verification) => (
                    <div key={verification.verification_id} className="p-4">
                      <p className="font-bold">
                        {TYPE_LABELS[verification.verification_type as keyof typeof TYPE_LABELS] ??
                          verification.verification_type}
                      </p>
                      {verification.storage_paths.length === 0 ? (
                        <p className="text-sm text-error">Kein Dokument hochgeladen</p>
                      ) : (
                        <ul className="mt-1 space-y-1">
                          {verification.storage_paths.map((path) => (
                            <li key={path}>
                              <DocumentButton path={path} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
                <RequestDecision
                  userId={request.user_id}
                  requests={requests}
                  reason={reasons[request.user_id]?.trim() ?? ''}
                />
              </article>
            );
          })}
        </div>

        <CommunitySection />
      </div>
    </main>
  );
}

type Voucher = { vouch_id: string; voucher_name: string; note: string | null };

function parseVouchers(value: unknown): Voucher[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null) return [];
    const record = entry as Record<string, unknown>;
    return typeof record.vouch_id === 'string' && typeof record.voucher_name === 'string'
      ? [
          {
            vouch_id: record.vouch_id,
            voucher_name: record.voucher_name,
            note: typeof record.note === 'string' ? record.note : null,
          },
        ]
      : [];
  });
}

function CommunitySection() {
  const query = useCommunityVerifications();
  const revoke = useRevokeVouch();
  const [reasonById, setReasonById] = useState<Record<string, string>>({});
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (query.isPending) {
    return <p className="py-8 text-center text-on-surface-variant">Stichprobe wird geladen …</p>;
  }
  if (query.isError) {
    return (
      <p role="alert" className="mt-10 rounded-xl bg-error-container p-4 text-on-error-container">
        Community-Verifizierungen konnten nicht geladen werden: {query.error.message}
      </p>
    );
  }
  const entries = query.data ?? [];

  return (
    <section className="mt-12">
      <h2 className="text-2xl font-extrabold text-on-surface">Community-Verifizierungen</h2>
      <p className="mt-2 max-w-2xl text-sm text-on-surface-variant">
        Personen, die über zwei unabhängige Bürgschaften bestätigt sind. Identitätsprüfung und
        Bürgschaft sind getrennt: Eine Bürgschaft ersetzt nie „Identität geprüft“.
      </p>
      {entries.length === 0 ? (
        <div className="card mt-6 p-6 text-center text-on-surface-variant">
          Noch keine Community-Verifizierungen.
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
          {entries.map((entry) => {
            const vouchers = parseVouchers(entry.vouchers);
            const isCommunity = entry.verified_via === 'community';
            return (
              <li key={entry.vouchee_id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-on-surface">{entry.display_name}</p>
                    <p className="text-sm text-on-surface-variant">{entry.email}</p>
                  </div>
                  <span className="text-xs font-bold text-on-surface-variant">
                    {isCommunity ? 'Von der Community bestätigt' : 'Nicht verifiziert'} ·{' '}
                    {entry.active_vouches} aktive Bürgschaft(en)
                  </span>
                </div>
                {vouchers.length > 0 ? (
                  <ul className="mt-3 space-y-1 text-sm text-on-surface-variant">
                    {vouchers.map((voucher) => (
                      <li key={voucher.vouch_id}>
                        <span className="font-semibold text-on-surface">
                          {voucher.voucher_name}
                        </span>
                        {voucher.note ? ` – „${voucher.note}“` : ''}
                        <button
                          type="button"
                          className="ml-3 text-xs font-bold text-error underline disabled:opacity-50"
                          disabled={revoke.isPending || confirmId === voucher.vouch_id}
                          onClick={() => setConfirmId(voucher.vouch_id)}
                        >
                          Bürgschaft prüfen
                        </button>
                        {confirmId === voucher.vouch_id ? (
                          <span className="mt-2 block">
                            <label
                              className="block text-xs font-bold text-on-surface"
                              htmlFor={`revoke-${voucher.vouch_id}`}
                            >
                              Grund der Rücknahme
                            </label>
                            <textarea
                              id={`revoke-${voucher.vouch_id}`}
                              className="input mt-1 min-h-16 py-2 text-sm"
                              value={reasonById[voucher.vouch_id] ?? ''}
                              onChange={(event) =>
                                setReasonById((current) => ({
                                  ...current,
                                  [voucher.vouch_id]: event.target.value,
                                }))
                              }
                            />
                            <span className="mt-2 flex flex-wrap gap-3">
                              <button
                                type="button"
                                className="btn-emergency"
                                disabled={revoke.isPending}
                                onClick={() => {
                                  revoke.mutate(
                                    {
                                      vouchId: voucher.vouch_id,
                                      reason: reasonById[voucher.vouch_id] ?? null,
                                    },
                                    { onSettled: () => setConfirmId(null) }
                                  );
                                }}
                              >
                                Bürgschaft zurücknehmen
                              </button>
                              <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setConfirmId(null)}
                              >
                                Abbrechen
                              </button>
                            </span>
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-on-surface-variant">
                    Keine aktiven Bürgschaften.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {revoke.isError ? (
        <p role="alert" className="mt-4 text-sm font-semibold text-error">
          Bürgschaft konnte nicht zurückgenommen werden: {revoke.error.message}
        </p>
      ) : null}
    </section>
  );
}
