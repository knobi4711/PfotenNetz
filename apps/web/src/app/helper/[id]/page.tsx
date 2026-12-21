'use client';

import {
  blockUserErrorMessage,
  contactRequestErrorMessage,
  favoriteHelperErrorMessage,
  useBlockStatus,
  useBlockUser,
  useCreateContactRequest,
  useCreateUserReport,
  useFavoriteHelpers,
  useHelperDetail,
  useMyVouches,
  useOwnProfile,
  useProfilePhotoUrl,
  useToggleHelperFavorite,
  useUnblockUser,
  useVouchForHelper,
  USER_REPORT_REASON_LABELS,
  userReportErrorMessage,
  verifiedViaLabel,
  vouchErrorMessage,
  type HelperDetail,
  type UserReportReason,
} from '@pfotennetz/supabase';
import { BOOKING_TYPE_LABELS } from '@pfotennetz/shared';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { useState } from 'react';
import { WebHeader } from '../../../components/WebHeader';
import {
  ImageViewerButton,
  ImageViewerSlot,
  useImageViewer,
} from '../../../components/image-viewer-slot';

const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] as const;

function weekdayList(days: number[]): string {
  const labels = days
    .filter((day) => Number.isInteger(day) && day >= 0 && day < WEEKDAYS.length)
    .map((day) => WEEKDAYS[day]);
  return labels.length > 0 ? labels.join(', ') : 'Keine aktiven Zeiten';
}

function typeLabel(type: string): string {
  return BOOKING_TYPE_LABELS[type as keyof typeof BOOKING_TYPE_LABELS] ?? type;
}

/**
 * Bürgschaft im Web. Die Serverregeln sind die Wahrheit (nur verifizierte
 * Bürgen, max. zwei aktiv, 30 Tage Abstand, nie für bereits Verifizierte);
 * diese Karte macht sie sichtbar, statt sie erst beim Absenden zu zeigen.
 */
function VouchCard({ helper }: { helper: HelperDetail }) {
  const profile = useOwnProfile();
  const myVouches = useMyVouches();
  const vouch = useVouchForHelper();
  const [note, setNote] = useState('');
  const [detailOpen, setDetailOpen] = useState(false);

  const viewer = profile.data;
  if (viewer === null || viewer === undefined) {
    return null;
  }

  if (viewer.verified_via === null) {
    return (
      <section className="card p-6">
        <h2 className="text-xl font-extrabold text-on-surface">Für jemanden bürgen</h2>
        <p className="mt-2 text-sm text-on-surface-variant">
          Bürgschaften dürfen nur verifizierte Helfer:innen abgeben. Du kannst für{' '}
          {helper.display_name} bürgen, sobald du selbst als „Identität geprüft“ oder „Von der
          Community bestätigt“ freigegeben bist.
        </p>
      </section>
    );
  }

  if (helper.verified_via !== null) {
    return (
      <section className="card p-6">
        <h2 className="text-xl font-extrabold text-on-surface">Für jemanden bürgen</h2>
        <p className="mt-2 text-sm text-on-surface-variant">
          {helper.display_name} ist bereits verifiziert – eine zusätzliche Bürgschaft ändert daran
          nichts.
        </p>
      </section>
    );
  }

  const already = (myVouches.data ?? []).some(
    (entry) => entry.direction === 'given' && entry.counterpart_id === helper.helper_id
  );

  return (
    <section className="card p-6">
      <h2 className="text-xl font-extrabold text-on-surface">Für {helper.display_name} bürgen</h2>
      <p className="mt-2 text-sm text-on-surface-variant">
        Eine Bürgschaft ist eine persönliche Aussage: Du hast diese Person real getroffen und
        empfiehlst sie weiter. Zwei unabhängige Bürgschaften vergeben „Von der Community bestätigt“
        – nie „Identität geprüft“. Du darfst höchstens zwei aktive Bürgschaften halten, jeweils 30
        Tage Abstand.
      </p>
      <p className="mt-2 text-sm font-semibold text-on-surface">
        Aktuell aktiv:{' '}
        {Number(helper.vouch_count) > 0 ? `${helper.vouch_count} von 2` : 'noch keine'}
      </p>

      {already ? (
        <p className="mt-4 rounded-xl bg-secondary-container/60 px-4 py-3 text-sm font-semibold text-on-secondary-container">
          Du hast für {helper.display_name} bereits gebürgt. Widerrufen kannst du das im eigenen
          Profil.
        </p>
      ) : (
        <>
          <label className="mt-4 block text-sm font-bold" htmlFor="vouch-note">
            Warum bürgst du? (optional)
          </label>
          <textarea
            id="vouch-note"
            className="input mt-2 min-h-20 py-3"
            maxLength={500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={vouch.isPending}
          />
          {vouch.isError ? (
            <p role="alert" className="mt-2 text-sm font-semibold text-error">
              {vouchErrorMessage(vouch.error)}
            </p>
          ) : null}
          {vouch.isSuccess ? (
            <p role="status" className="mt-2 text-sm font-semibold text-green-700">
              Bürgschaft gespeichert.
            </p>
          ) : (
            <button
              type="button"
              className="btn-secondary mt-3"
              disabled={vouch.isPending}
              onClick={() =>
                vouch.mutate({ helperId: helper.helper_id, note: note.trim() || null })
              }
            >
              {vouch.isPending ? 'Wird gespeichert …' : 'Für diese Person bürgen'}
            </button>
          )}
        </>
      )}

      <button
        type="button"
        className="mt-4 text-sm font-bold text-primary underline"
        onClick={() => setDetailOpen((open) => !open)}
        aria-expanded={detailOpen}
      >
        {detailOpen ? 'Weniger anzeigen' : 'Was heißt das?'}
      </button>
      {detailOpen ? (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-on-surface-variant">
          <li>Bürgen dürfen nur verifizierte Helfer:innen.</li>
          <li>Nicht für sich selbst, nicht für bereits Verifizierte.</li>
          <li>Höchstens zwei aktive Bürgschaften, 30 Tage Abstand zwischen zwei neuen.</li>
          <li>Eine erloschene Bürgschaft kann das Community-Badge wieder nehmen.</li>
          <li>Eine Bürgschaft ersetzt nie „Identität geprüft“.</li>
        </ul>
      ) : null}
    </section>
  );
}

export default function HelperDetailPage() {
  const router = useRouter();
  const params = useParams<{ id?: string | string[] }>();
  const rawId = params?.id;
  const helperId = Array.isArray(rawId) ? (rawId[0] ?? null) : (rawId ?? null);
  const detailQuery = useHelperDetail(helperId);
  const detail = detailQuery.data ?? null;
  const helperPhotoUrl =
    useProfilePhotoUrl(detail?.avatar_url, detail?.avatar_updated_at).data ?? null;
  const imageViewer = useImageViewer();
  const favorites = useFavoriteHelpers();
  const toggleFavorite = useToggleHelperFavorite();
  const favorited = (favorites.data ?? []).some((entry) => entry.helper_id === detail?.helper_id);
  const createContact = useCreateContactRequest();
  const createReport = useCreateUserReport();
  const blockStatus = useBlockStatus(helperId ?? undefined);
  const block = useBlockUser();
  const unblock = useUnblockUser();
  const isBlocked = blockStatus.data === true;
  const [contactMessage, setContactMessage] = useState(
    'Hallo, ich würde dich gern vorab kennenlernen und die Betreuung besprechen.'
  );
  const [contactSent, setContactSent] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<UserReportReason>('fake_profile');
  const [reportDetails, setReportDetails] = useState('');

  if (helperId === null) {
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-surface">
        <WebHeader backHref="/explore" backLabel="Helfersuche" />
        <div className="card mx-auto mt-10 max-w-2xl p-8 text-center text-on-surface-variant">
          Helper nicht gefunden.
        </div>
      </main>
    );
  }

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-surface">
      <WebHeader backHref="/explore" backLabel="Helfersuche" />
      <div className="mx-auto max-w-3xl space-y-5 px-6 py-10">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-primary">Helfer-Profil</p>

        {detailQuery.isPending ? (
          <div className="card p-8 text-center text-on-surface-variant">Profil wird geladen …</div>
        ) : detailQuery.isError ? (
          <p role="alert" className="rounded-xl bg-error-container p-4 text-on-error-container">
            Profil konnte nicht geladen werden: {detailQuery.error.message}
          </p>
        ) : detail === null ? (
          <div className="card p-8 text-center text-on-surface-variant">Helper nicht gefunden.</div>
        ) : (
          <>
            <section className="card p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  {helperPhotoUrl !== null ? (
                    <Image
                      src={helperPhotoUrl}
                      alt={`Profilbild von ${detail.display_name}`}
                      width={56}
                      height={56}
                      unoptimized
                      className="h-14 w-14 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary-container text-xl font-extrabold text-on-secondary-container">
                      {detail.display_name.trim().slice(0, 1).toUpperCase() || '🐾'}
                    </span>
                  )}
                  <div>
                    <h1 className="text-2xl font-extrabold text-on-surface">
                      {detail.display_name}
                    </h1>
                    <p className="mt-1 text-sm font-semibold text-on-surface-variant">
                      {verifiedViaLabel(detail.trust_level, detail.verified_via).longLabel}
                    </p>
                    <ImageViewerButton
                      label={`Profilbild von ${detail.display_name}`}
                      onOpen={imageViewer.open}
                      url={helperPhotoUrl}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  className="rounded-full bg-surface-container-high px-4 py-2 text-sm font-bold text-on-surface-variant hover:bg-surface-container"
                  disabled={toggleFavorite.isPending}
                  onClick={() =>
                    toggleFavorite.mutate({
                      helperId: detail.helper_id,
                      favorite: !favorited,
                    })
                  }
                  aria-pressed={favorited}
                >
                  {favorited ? '★ Aus Favoriten entfernen' : '☆ Zu Favoriten'}
                </button>
              </div>
              {toggleFavorite.isError ? (
                <p role="alert" className="mt-3 text-sm font-semibold text-error">
                  {favoriteHelperErrorMessage(toggleFavorite.error)}
                </p>
              ) : null}

              <dl className="mt-6 grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-xl bg-surface-container-low p-3">
                  <dt className="font-bold text-on-surface-variant">Bewertung</dt>
                  <dd className="text-on-surface">
                    {Number(detail.rating) > 0
                      ? `${Number(detail.rating).toFixed(1)} / 5`
                      : 'Noch keine'}
                  </dd>
                </div>
                <div className="rounded-xl bg-surface-container-low p-3">
                  <dt className="font-bold text-on-surface-variant">Abgeschlossene Einsätze</dt>
                  <dd className="text-on-surface">{detail.total_walks}</dd>
                </div>
                <div className="rounded-xl bg-surface-container-low p-3">
                  <dt className="font-bold text-on-surface-variant">Entfernung</dt>
                  <dd className="text-on-surface">
                    {detail.distance_km === null
                      ? '–'
                      : `${Number(detail.distance_km).toLocaleString('de-DE')} km (ca.)`}
                  </dd>
                </div>
                <div className="rounded-xl bg-surface-container-low p-3">
                  <dt className="font-bold text-on-surface-variant">Community-Bürgschaften</dt>
                  <dd className="text-on-surface">
                    {Number(detail.vouch_count) > 0 ? `${detail.vouch_count} von 2` : 'Noch keine'}
                  </dd>
                </div>
                <div className="rounded-xl bg-surface-container-low p-3 sm:col-span-2">
                  <dt className="font-bold text-on-surface-variant">Regelmäßig verfügbar</dt>
                  <dd className="text-on-surface">{weekdayList(detail.available_days)}</dd>
                </div>
              </dl>
            </section>

            <section className="card p-6">
              <h2 className="text-xl font-extrabold text-on-surface">Verfügbarkeiten</h2>
              {detail.slots.length === 0 ? (
                <p className="mt-3 text-sm text-on-surface-variant">
                  Aktuell keine aktiven Zeitfenster hinterlegt.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-outline-variant/40">
                  {detail.slots.map((slot, index) => (
                    <li
                      key={`${slot.day_of_week}-${slot.start_time}-${index}`}
                      className="flex flex-wrap items-baseline justify-between gap-2 py-2"
                    >
                      <span className="font-bold text-on-surface">
                        {WEEKDAYS[slot.day_of_week] ?? '?'} · {slot.start_time.slice(0, 5)}–
                        {slot.end_time.slice(0, 5)} Uhr
                      </span>
                      <span className="text-sm text-on-surface-variant">
                        {slot.booking_types.map(typeLabel).join(', ')} · bis{' '}
                        {Number(slot.max_distance_km).toLocaleString('de-DE')} km
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-sm text-on-surface-variant">
                Aus Datenschutzgründen siehst du nur die ungefähre Position (ca. 100 m gerundet).
              </p>
            </section>

            <VouchCard helper={detail} />

            <section className="card p-6">
              <h2 className="text-xl font-extrabold text-on-surface">Unverbindlich kennenlernen</h2>
              <p className="mt-2 text-sm text-on-surface-variant">
                Sende zuerst eine Nachricht über PfotenNetz. Telefonnummern und Adressen bleiben
                dabei geschützt; eine Betreuung ist damit noch nicht verbunden.
              </p>
              {isBlocked ? (
                <p className="mt-3 text-sm text-on-surface-variant">
                  Du hast diese Person blockiert. Hebe die Blockierung auf, wenn du wieder Kontakt
                  aufnehmen möchtest.
                </p>
              ) : (
                <>
                  <textarea
                    aria-label="Nachricht zur Kennenlernanfrage"
                    className="input mt-3 min-h-24 py-3"
                    disabled={createContact.isPending || contactSent}
                    maxLength={1000}
                    value={contactMessage}
                    onChange={(event) => setContactMessage(event.target.value)}
                  />
                  {createContact.isError ? (
                    <p role="alert" className="mt-2 text-sm font-semibold text-error">
                      {contactRequestErrorMessage(createContact.error)}
                    </p>
                  ) : null}
                  {contactSent ? (
                    <p role="status" className="mt-3 text-sm font-bold text-secondary">
                      Anfrage gesendet. Warte auf eine Antwort.
                    </p>
                  ) : (
                    <button
                      type="button"
                      className="btn-primary mt-3 w-full"
                      disabled={createContact.isPending}
                      onClick={() =>
                        createContact.mutate(
                          { helperId: detail.helper_id, message: contactMessage },
                          { onSuccess: () => setContactSent(true) }
                        )
                      }
                    >
                      {createContact.isPending ? 'Wird gesendet …' : 'Kennenlernen anfragen'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-secondary mt-3 w-full"
                    onClick={() => router.push(`/booking/new?helperId=${detail.helper_id}`)}
                  >
                    Betreuung anfragen
                  </button>
                </>
              )}
            </section>

            <section className="card p-6">
              <h2 className="text-xl font-extrabold text-on-surface">Sicherheit</h2>
              <div className="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  className="text-sm font-bold text-error underline"
                  onClick={() => setReportOpen((open) => !open)}
                >
                  {reportOpen ? 'Meldung schließen' : 'Profil melden'}
                </button>
                <button
                  type="button"
                  className="text-sm font-bold text-error underline disabled:opacity-50"
                  disabled={block.isPending || unblock.isPending || blockStatus.isPending}
                  onClick={() => {
                    if (isBlocked) {
                      if (!window.confirm(`Blockierung von ${detail.display_name} aufheben?`))
                        return;
                      unblock.mutate(detail.helper_id, {
                        onError: (error) => window.alert(blockUserErrorMessage(error)),
                      });
                      return;
                    }
                    if (!window.confirm(`${detail.display_name} blockieren?`)) return;
                    block.mutate(detail.helper_id, {
                      onError: (error) => window.alert(blockUserErrorMessage(error)),
                    });
                  }}
                >
                  {isBlocked ? 'Blockierung aufheben' : 'Blockieren'}
                </button>
              </div>
              {reportOpen ? (
                <div className="mt-4 rounded-xl border border-error/30 bg-error-container/40 p-4">
                  <p className="text-sm font-bold text-on-error-container">
                    Warum möchtest du dieses Profil melden?
                  </p>
                  <select
                    aria-label="Meldegrund"
                    className="mt-3 w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm"
                    value={reportReason}
                    disabled={createReport.isPending}
                    onChange={(event) => setReportReason(event.target.value as UserReportReason)}
                  >
                    {Object.entries(USER_REPORT_REASON_LABELS).map(([reason, label]) => (
                      <option key={reason} value={reason}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <textarea
                    aria-label="Zusätzliche Informationen zur Meldung"
                    className="input mt-3 min-h-20 py-3"
                    maxLength={2000}
                    value={reportDetails}
                    onChange={(event) => setReportDetails(event.target.value)}
                    disabled={createReport.isPending}
                  />
                  {createReport.isError ? (
                    <p role="alert" className="mt-2 text-sm font-semibold text-error">
                      {userReportErrorMessage(createReport.error)}
                    </p>
                  ) : null}
                  {createReport.isSuccess ? (
                    <p role="status" className="mt-2 text-sm font-semibold text-green-700">
                      Danke, deine Meldung wurde übermittelt.
                    </p>
                  ) : (
                    <button
                      type="button"
                      className="btn-emergency mt-3"
                      disabled={createReport.isPending}
                      onClick={() =>
                        createReport.mutate({
                          reportedUserId: detail.helper_id,
                          reason: reportReason,
                          details: reportDetails,
                        })
                      }
                    >
                      {createReport.isPending ? 'Wird gesendet …' : 'Meldung absenden'}
                    </button>
                  )}
                </div>
              ) : null}
            </section>

            <p className="text-center text-sm text-on-surface-variant">
              Tel. und Adresse bleiben geschützt. Betreuung ist erst nach Zustimmung beider Seiten
              verbindlich.
            </p>
          </>
        )}
      </div>
      <ImageViewerSlot viewer={imageViewer} />
    </main>
  );
}
