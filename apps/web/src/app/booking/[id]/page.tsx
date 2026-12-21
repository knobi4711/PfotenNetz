'use client';

import { useState } from 'react';
import {
  FLEXIBLE_BOOKING_TIME_LABEL,
  formatTrackingRadius,
  identityCheckWindowOpen,
  useAcceptBooking,
  useBooking,
  useBookingGroup,
  useCanAcceptOpenBooking,
  useCancelBooking,
  useCompleteBooking,
  useCurrentUser,
  useOwnProfile,
  useRateHelper,
  useRateSeeker,
  useConfirmBookingHelper,
  useRejectBookingHelper,
  useRejectBooking,
  usePetsByIds,
  useStartBooking,
  type BookingRatingInput,
} from '@pfotennetz/supabase';
import {
  bookingTypeHasSafetyZone,
  bookingTypeLabel,
  compensationGuidelineSuffix,
  compensationHint,
  formatCurrency,
} from '@pfotennetz/shared';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { WebHeader } from '../../../components/WebHeader';
import { IdentityCheckCard } from '../../../components/IdentityCheckCard';
import { WebTrackingRecorder } from '../../../components/WebTrackingRecorder';
import {
  ImageViewerButton,
  ImageViewerSlot,
  useImageViewer,
} from '../../../components/image-viewer-slot';
import { formatEmergencyList } from '../../../lib/pet-emergency';

const STATUS: Record<string, string> = {
  requested: 'Angefragt',
  awaiting_seeker: 'Wartet auf deine Entscheidung',
  confirmed: 'Bestätigt',
  in_progress: 'Läuft gerade',
  completed: 'Abgeschlossen',
  cancelled: 'Storniert',
  disputed: 'Streitfall',
};

type RatingFields = Omit<BookingRatingInput, 'bookingId' | 'review'>;
type RatingKey = keyof RatingFields;

const RATING_CRITERIA: ReadonlyArray<{ key: RatingKey; label: string }> = [
  { key: 'friendliness', label: 'Freundlichkeit' },
  { key: 'reliability', label: 'Zuverlässigkeit / Pünktlichkeit' },
  { key: 'animalCare', label: 'Umgang mit den Tieren' },
  { key: 'communication', label: 'Kommunikation' },
];

const EMPTY_RATING: RatingFields = {
  friendliness: 0,
  reliability: 0,
  animalCare: 0,
  communication: 0,
};

function RatingForm({
  title,
  onSubmit,
  pending,
}: {
  title: string;
  onSubmit: (rating: RatingFields & { review?: string }) => void;
  pending: boolean;
}) {
  const [values, setValues] = useState<RatingFields>(EMPTY_RATING);
  const [review, setReview] = useState('');
  const complete = RATING_CRITERIA.every(({ key }) => values[key] > 0);

  return (
    <div className="mt-5 space-y-5">
      <h3 className="text-base font-extrabold">{title}</h3>
      {RATING_CRITERIA.map(({ key, label }) => (
        <fieldset key={key}>
          <legend className="mb-2 text-sm font-bold text-on-surface-variant">{label}</legend>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5].map((rating) => {
              const selected = values[key] === rating;
              return (
                <button
                  key={rating}
                  type="button"
                  aria-label={`${label}: ${rating} von 5`}
                  aria-pressed={selected}
                  disabled={pending}
                  onClick={() => setValues((current) => ({ ...current, [key]: rating }))}
                  className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold transition ${
                    selected
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-high text-on-surface hover:bg-primary-fixed'
                  } ${pending ? 'opacity-60' : ''}`}
                >
                  {rating}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      <div>
        <label
          htmlFor="booking-review"
          className="mb-2 block text-sm font-bold text-on-surface-variant"
        >
          Kurzer Text (optional)
        </label>
        <textarea
          id="booking-review"
          value={review}
          maxLength={500}
          rows={3}
          disabled={pending}
          onChange={(event) => setReview(event.target.value)}
          placeholder="Was lief besonders gut?"
          className="w-full rounded-xl border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary"
        />
        <p className="mt-1 text-right text-xs text-on-surface-variant">{review.length}/500</p>
      </div>
      <button
        type="button"
        className="btn-primary w-full"
        disabled={!complete || pending}
        onClick={() => {
          const trimmedReview = review.trim();
          onSubmit(trimmedReview.length > 0 ? { ...values, review: trimmedReview } : values);
        }}
      >
        {pending ? 'Wird gespeichert …' : 'Bewertung absenden'}
      </button>
    </div>
  );
}

function RatingSummary({
  values,
  overall,
  review,
}: {
  values: Partial<Record<RatingKey, number | null>>;
  overall: number | null;
  review: string | null;
}) {
  const hasCriteria = RATING_CRITERIA.every(({ key }) => typeof values[key] === 'number');
  return (
    <div className="mt-5 space-y-3">
      <p className="font-bold">Gesamt: {overall ?? '–'} / 5</p>
      {hasCriteria ? (
        <dl className="grid gap-3 sm:grid-cols-2">
          {RATING_CRITERIA.map(({ key, label }) => (
            <div key={key}>
              <dt className="text-xs font-bold text-on-surface-variant">{label}</dt>
              <dd className="mt-1 text-sm">{values[key]} von 5</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {review ? <p className="text-sm italic text-on-surface-variant">„{review}“</p> : null}
    </div>
  );
}

export default function BookingDetailPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const booking = useBooking(id);
  const user = useCurrentUser();
  const profile = useOwnProfile();
  const accept = useAcceptBooking();
  const reject = useRejectBooking();
  const confirmHelper = useConfirmBookingHelper();
  const rejectHelper = useRejectBookingHelper();
  const start = useStartBooking();
  const complete = useCompleteBooking();
  const cancel = useCancelBooking();
  const rateHelper = useRateHelper();
  const rateSeeker = useRateSeeker();
  const [ratingDone, setRatingDone] = useState(false);
  const imageViewer = useImageViewer();
  const value = booking.data;
  const bookingGroup = useBookingGroup(value?.booking_group_id);
  const groupedBookings = bookingGroup.data ?? (value ? [value] : []);
  const groupedPets = groupedBookings.flatMap((item) =>
    item.pet ? [{ bookingId: item.id, pet: item.pet }] : []
  );
  const groupedPetNames = groupedPets.map((item) => item.pet.name);
  const isHelper = value?.helper_id === user.data?.id;
  const isSeeker = value?.seeker_id === user.data?.id;
  const isAdmin = profile.data?.role === 'admin';
  // Der Live-Check ist Sache der Tierhalterin. Die Karte bleibt nach dem
  // Abschluss 30 Tage offen (Frist prüft der Server), damit ein vergessener
  // Ausweisabgleich die Verifizierung nicht dauerhaft verhindert.
  const showIdentityCheck =
    value !== null &&
    value !== undefined &&
    value.helper_id !== null &&
    (isSeeker === true || isAdmin === true) &&
    identityCheckWindowOpen(value);
  const isOpenRequest =
    value?.status === 'requested' &&
    value.helper_id === null &&
    value.seeker_id !== user.data?.id &&
    (profile.data?.role === 'helper' || profile.data?.role === 'admin');
  const canAcceptOpen = useCanAcceptOpenBooking(isOpenRequest === true ? (id ?? null) : null);

  // Helpers get the emergency data of the cared-for pets automatically once
  // the owner has confirmed the booking. RLS limits the rows to the booking.
  const showEmergencyCards =
    isHelper === true && (value?.status === 'confirmed' || value?.status === 'in_progress');
  const emergencyPetsQuery = usePetsByIds(
    showEmergencyCards ? groupedPets.map((item) => item.pet.id) : []
  );
  const emergencyPets = emergencyPetsQuery.data ?? [];

  const pending =
    accept.isPending ||
    reject.isPending ||
    confirmHelper.isPending ||
    rejectHelper.isPending ||
    start.isPending ||
    complete.isPending ||
    cancel.isPending ||
    rateHelper.isPending ||
    rateSeeker.isPending;
  const ratingError = rateHelper.error ?? rateSeeker.error ?? null;

  const handleRateHelper = (rating: RatingFields & { review?: string }) => {
    rateHelper.mutate({ bookingId: id, ...rating }, { onSuccess: () => setRatingDone(true) });
  };

  const handleRateSeeker = (rating: RatingFields & { review?: string }) => {
    rateSeeker.mutate({ bookingId: id, ...rating }, { onSuccess: () => setRatingDone(true) });
  };

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-surface">
      <WebHeader backHref="/bookings" backLabel="Anfragen" />
      <div className="mx-auto max-w-5xl px-6 py-10">
        {booking.isPending ? <p>Betreuung wird geladen …</p> : null}
        {booking.isError ? (
          <p role="alert" className="rounded-xl bg-error-container p-4 text-on-error-container">
            {booking.error.message}
          </p>
        ) : null}
        {value ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.16em] text-secondary">
                  {value.booking_number}
                </p>
                <h1 className="mt-2 text-4xl font-extrabold text-on-surface">
                  Betreuung für {groupedPetNames.join(', ') || 'Tier'}
                </h1>
                {groupedBookings.length > 1 ? (
                  <p className="mt-2 text-sm text-on-surface-variant">
                    Ein gemeinsamer Antrag für {groupedBookings.length} Tiere
                  </p>
                ) : null}
              </div>
              <span className="rounded-full bg-primary-fixed px-4 py-2 text-sm font-bold text-on-primary-fixed-variant">
                {STATUS[value.status] ?? value.status}
              </span>
            </div>
            <div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
              {showIdentityCheck ? (
                <div className="lg:col-span-2">
                  <IdentityCheckCard bookingId={value.id} />
                </div>
              ) : null}
              <section className="card p-7">
                <h2 className="text-xl font-extrabold">Details</h2>
                {groupedPets.length > 0 ? (
                  <ul className="mt-5 flex flex-wrap gap-5">
                    {groupedPets.map(({ bookingId: petBookingId, pet }) => (
                      <li key={petBookingId} className="w-32 text-center">
                        {pet.avatar_url ? (
                          /* Signed pet-photo URL from the private bucket. */
                          <img
                            src={pet.avatar_url}
                            alt={`Foto von ${pet.name}`}
                            className="h-32 w-32 rounded-2xl object-cover"
                          />
                        ) : null}
                        <p className="mt-2 text-sm font-bold text-on-surface">{pet.name}</p>
                        <ImageViewerButton
                          label={`Foto von ${pet.name}`}
                          onOpen={imageViewer.open}
                          text="Foto anzeigen"
                          url={pet.avatar_url}
                        />
                      </li>
                    ))}
                  </ul>
                ) : null}
                <dl className="mt-5 space-y-4 text-sm">
                  <Row label="Art" value={bookingTypeLabel(value.type)} />
                  <Row
                    label="Betreuungsort"
                    value={
                      value.care_location === 'at_owner_home_live_in'
                        ? 'Bei der Halterin/dem Halter zu Hause – Helper zieht vorübergehend ein'
                        : value.care_location === 'at_helper_home'
                          ? 'Beim Helper zu Hause'
                          : 'Bei der Halterin/dem Halter zu Hause (Besuche)'
                    }
                  />
                  <Row
                    label={groupedPetNames.length > 1 ? 'Tiere' : 'Tier'}
                    value={groupedPetNames.join(', ') || '–'}
                  />
                  <Row
                    label="Zeitraum"
                    value={
                      value.start_at === null || value.end_at === null
                        ? FLEXIBLE_BOOKING_TIME_LABEL
                        : value.time_mode === 'flexible'
                          ? `${new Date(value.start_at).toLocaleDateString('de-DE')} – ${new Date(
                              value.end_at
                            ).toLocaleDateString('de-DE')}`
                          : `${new Date(value.start_at).toLocaleString('de-DE')} – ${new Date(
                              value.end_at
                            ).toLocaleString('de-DE')}`
                    }
                  />
                  {value.time_mode === 'flexible' ? (
                    <Row label="Uhrzeit" value="Individuell – Abstimmung im Chat" />
                  ) : null}
                  <Row
                    label="Betreuungsadresse"
                    value={value.meeting_address ?? 'Wird nach deiner Bestätigung geteilt'}
                  />
                  <Row label="Dringend" value={value.is_urgent ? 'Ja' : 'Nein'} />
                  <Row
                    label="Vergütung"
                    value={
                      value.currency === 'KIEZ_HOURS'
                        ? `${Number(value.price_kiez_hours).toLocaleString('de-DE', {
                            maximumFractionDigits: 2,
                          })} h${compensationGuidelineSuffix(value.currency)}`
                        : `${formatCurrency(value.price_eur_cents)}${value.currency === 'PER_VISIT' ? ' pro Besuch' : ''}`
                    }
                  />
                  {bookingTypeHasSafetyZone(value.type) ? (
                    <Row
                      label="Sicherheitszone"
                      value={`${formatTrackingRadius(value.tracking_radius_m)} um den Tracking-Startpunkt`}
                    />
                  ) : null}
                  <Row label="Bedürfnisse und Hinweise" value={value.care_notes ?? 'Keine'} />
                  <Row label="Suchende:r" value={value.seekerProfile?.display_name ?? '–'} />
                  <Row
                    label="Helfer:in"
                    value={value.helperProfile?.display_name ?? 'Noch nicht zugewiesen'}
                  />
                  {value.status === 'completed' || value.status === 'cancelled' ? (
                    <>
                      <Row
                        label={value.status === 'cancelled' ? 'Storniert am' : 'Abgeschlossen am'}
                        value={new Date(
                          value.closed_at ?? value.cancelled_at ?? value.updated_at
                        ).toLocaleString('de-DE')}
                      />
                      {value.status === 'cancelled' && value.cancellation_reason ? (
                        <Row label="Stornierungsgrund" value={value.cancellation_reason} />
                      ) : null}
                    </>
                  ) : null}
                </dl>
                <p className="mt-4 rounded-xl bg-surface-container p-4 text-sm leading-6 text-on-surface-variant">
                  {compensationHint(value.currency)}
                </p>
              </section>
              <section className="card p-7">
                <h2 className="text-xl font-extrabold">Nächster Schritt</h2>
                <div className="mt-5 space-y-3">
                  {value.status === 'requested' && isHelper ? (
                    <>
                      <button
                        className="btn-primary w-full"
                        disabled={pending}
                        onClick={() => accept.mutate(id)}
                      >
                        Anfrage annehmen
                      </button>
                      <button
                        className="btn-secondary w-full"
                        disabled={pending}
                        onClick={() => reject.mutate(id)}
                      >
                        Ablehnen
                      </button>
                    </>
                  ) : null}
                  {value.status === 'requested' && isOpenRequest ? (
                    <>
                      {isAdmin ? (
                        <span className="w-fit rounded-full bg-secondary-container px-3 py-1 text-xs font-bold text-on-secondary-container">
                          Admin-Ansicht
                        </span>
                      ) : null}
                      {canAcceptOpen.isPending ? (
                        <p className="rounded-xl bg-secondary-container p-3 text-sm text-on-secondary-container">
                          Radius wird geprüft …
                        </p>
                      ) : canAcceptOpen.data === false ? (
                        <p className="rounded-xl bg-secondary-container p-3 text-sm text-on-secondary-container">
                          Diese Anfrage liegt außerhalb deines Nachbarschafts-Radius.
                          {isAdmin
                            ? ' Als Admin siehst du sie zur Übersicht, kannst sie aber nicht annehmen.'
                            : ' Du kannst sie daher nicht annehmen.'}
                        </p>
                      ) : (
                        <>
                          <p className="rounded-xl bg-secondary-container p-3 text-sm text-on-secondary-container">
                            Die Anfrage liegt in deinem Gebiet: gleiche Postleitzahl oder innerhalb
                            des Nachbarschafts-Radius der anfragenden Person – und in deiner
                            Reisebereitschaft für diese Betreuungsart. Die genaue Adresse wird erst
                            nach Bestätigung geteilt.
                          </p>
                          <button
                            className="btn-primary w-full"
                            disabled={pending || canAcceptOpen.data !== true}
                            onClick={() => accept.mutate(id)}
                          >
                            Anfrage annehmen
                          </button>
                        </>
                      )}
                    </>
                  ) : null}
                  {value.status === 'awaiting_seeker' && isSeeker ? (
                    <>
                      <p className="rounded-xl bg-secondary-container p-3 text-sm text-on-secondary-container">
                        {value.helperProfile?.display_name
                          ? `${value.helperProfile.display_name} hat die Anfrage angenommen.`
                          : 'Ein Helfer hat die Anfrage angenommen.'}{' '}
                        Erst mit deiner Bestätigung wird die Betreuung verbindlich.
                      </p>
                      <button
                        className="btn-primary w-full"
                        disabled={pending}
                        onClick={() => confirmHelper.mutate(id)}
                      >
                        Helfer bestätigen
                      </button>
                      <button
                        className="btn-secondary w-full"
                        disabled={pending}
                        onClick={() => rejectHelper.mutate(id)}
                      >
                        Helfer ablehnen
                      </button>
                    </>
                  ) : null}
                  {value.status === 'confirmed' && isHelper ? (
                    <button
                      className="btn-primary w-full"
                      disabled={pending}
                      onClick={() => start.mutate(id)}
                    >
                      Betreuung starten
                    </button>
                  ) : null}
                  {value.status === 'in_progress' && isHelper ? (
                    <button
                      className="btn-primary w-full"
                      disabled={pending}
                      onClick={() =>
                        complete.mutate(id, {
                          // Nach dem Abschließen direkt zum Bewertungsbereich springen.
                          onSuccess: () => {
                            window.requestAnimationFrame(() => {
                              document
                                .getElementById('bewertung')
                                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            });
                          },
                        })
                      }
                    >
                      Betreuung abschließen
                    </button>
                  ) : null}
                  {value.status === 'requested' && isSeeker ? (
                    <button
                      className="btn-secondary w-full"
                      disabled={pending}
                      onClick={() => router.push(`/booking/new?bookingId=${id}`)}
                    >
                      Anfrage bearbeiten
                    </button>
                  ) : null}
                  {isSeeker &&
                  (value.status === 'requested' ||
                    value.status === 'awaiting_seeker' ||
                    value.status === 'confirmed') ? (
                    <button
                      className="btn-secondary w-full"
                      disabled={pending}
                      onClick={() => cancel.mutate(id)}
                    >
                      {value.status === 'requested' ? 'Anfrage stornieren' : 'Betreuung stornieren'}
                    </button>
                  ) : null}
                  {value.helper_id ? (
                    <button
                      className="btn-secondary w-full"
                      onClick={() => router.push(`/chat/${id}`)}
                    >
                      Chat öffnen
                    </button>
                  ) : null}
                </div>
                {[accept, reject, confirmHelper, rejectHelper, start, complete, cancel].find(
                  (mutation) => mutation.error
                ) ? (
                  <p role="alert" className="mt-4 text-sm text-error">
                    Aktion fehlgeschlagen. Bitte versuche es erneut.
                  </p>
                ) : null}
              </section>
            </div>
            {showEmergencyCards ? (
              <section className="card mt-6 border-l-4 border-error p-7">
                <h2 className="text-xl font-extrabold">Notfallkarten</h2>
                <p className="mt-2 text-sm text-on-surface-variant">
                  Für{' '}
                  {groupedPetNames.length > 0
                    ? groupedPetNames.join(', ')
                    : 'deine betreuten Tiere'}{' '}
                  automatisch freigeschaltet.
                </p>
                {emergencyPetsQuery.isPending ? (
                  <p className="mt-4 text-sm">Notfallkarten werden geladen …</p>
                ) : emergencyPetsQuery.isError ? (
                  <p
                    role="alert"
                    className="mt-4 rounded-xl bg-error-container p-3 text-sm text-on-error-container"
                  >
                    Die Notfallkarten konnten nicht geladen werden. Öffne sie erneut, sobald du
                    wieder online bist.
                  </p>
                ) : emergencyPets.length === 0 ? (
                  <p className="mt-4 text-sm text-on-surface-variant">
                    Für diese Betreuung sind noch keine Notfallkarten hinterlegt.
                  </p>
                ) : (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {emergencyPets.map((pet) => (
                      <div key={pet.id} className="rounded-xl bg-surface-container-low p-4 text-sm">
                        <p className="font-bold text-on-surface">{pet.name}</p>
                        <div className="mt-3 space-y-2">
                          <SummaryRow
                            label="Medikamente"
                            value={formatEmergencyList(pet.medications)}
                          />
                          <SummaryRow
                            label="Allergien"
                            value={formatEmergencyList(pet.allergies)}
                          />
                          <SummaryRow
                            label="Tierarzt"
                            value={
                              [pet.vet_clinic, pet.vet_phone]
                                .filter((entry): entry is string => Boolean(entry))
                                .join(' · ') || 'Nicht angegeben'
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <Link href={`/booking/${id}/emergency`} className="btn-primary mt-5 inline-flex">
                  Vollständige Notfallkarten ansehen
                </Link>
              </section>
            ) : null}
            {value.status === 'in_progress' && isHelper ? (
              <WebTrackingRecorder bookingId={id} />
            ) : null}
            {value.status === 'completed' && (isSeeker || isHelper) ? (
              <section id="bewertung" className="card mt-6 scroll-mt-24 p-7">
                <h2 className="text-xl font-extrabold">Bewertung</h2>
                {isHelper && value.rating_seeker === null ? (
                  <p className="mt-2 text-sm font-semibold text-secondary">
                    Danke, dass du die Betreuung abgeschlossen hast. Bitte bewerte jetzt die
                    Zusammenarbeit.
                  </p>
                ) : null}
                {isSeeker ? (
                  value.rating_helper === null ? (
                    <RatingForm
                      title="Wie war die Betreuung durch den Helfer?"
                      onSubmit={handleRateHelper}
                      pending={rateHelper.isPending}
                    />
                  ) : (
                    <RatingSummary
                      overall={value.rating_helper}
                      review={value.review_helper}
                      values={{
                        friendliness: value.rating_helper_friendliness,
                        reliability: value.rating_helper_reliability,
                        animalCare: value.rating_helper_animal_care,
                        communication: value.rating_helper_communication,
                      }}
                    />
                  )
                ) : null}
                {isHelper ? (
                  value.rating_seeker === null ? (
                    <RatingForm
                      title="Wie war die Zusammenarbeit mit dem Anbieter?"
                      onSubmit={handleRateSeeker}
                      pending={rateSeeker.isPending}
                    />
                  ) : (
                    <RatingSummary
                      overall={value.rating_seeker}
                      review={value.review_seeker}
                      values={{
                        friendliness: value.rating_seeker_friendliness,
                        reliability: value.rating_seeker_reliability,
                        animalCare: value.rating_seeker_animal_care,
                        communication: value.rating_seeker_communication,
                      }}
                    />
                  )
                ) : null}
                {ratingError ? (
                  <p role="alert" className="mt-4 text-sm text-error">
                    Bewertung konnte nicht gespeichert werden: {ratingError.message}
                  </p>
                ) : null}
                {ratingDone ? (
                  <p className="mt-4 text-sm font-bold text-secondary">
                    Danke für deine Bewertung.
                  </p>
                ) : null}
              </section>
            ) : null}
          </>
        ) : null}
      </div>
      <ImageViewerSlot viewer={imageViewer} />
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-bold text-on-surface-variant">{label}</dt>
      <dd className="mt-1 whitespace-pre-line text-on-surface">{value}</dd>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-bold text-on-surface-variant">{label}</p>
      <p className="mt-0.5 text-on-surface">{value}</p>
    </div>
  );
}
