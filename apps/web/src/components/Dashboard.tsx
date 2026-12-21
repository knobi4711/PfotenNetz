'use client';

import {
  groupBookingsByRequest,
  useAuth,
  useBookings,
  useOwnPets,
  useOwnProfile,
  useOwnContactRequests,
  useRespondContactRequest,
  useCancelContactRequest,
  useNearbyHelperCount,
  useRegisteredUserCount,
  useTimebankAccount,
  useUnreadCount,
} from '@pfotennetz/supabase';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { bookingTypeLabel, petHomeLabel } from '@pfotennetz/shared';
import { FooterScenery } from './FooterScenery';
import { ImageViewerButton, ImageViewerSlot, useImageViewer } from './image-viewer-slot';
import { PasskeyPanel } from './PasskeyPanel';
import { WebHeader } from './WebHeader';
import { getCurrentBrowserLocation } from '../lib/location';
import { formatPetDisplayName, petSpeciesEmoji } from '../lib/pets';

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    requested: 'Angefragt',
    confirmed: 'Bestätigt',
    in_progress: 'Läuft gerade',
    completed: 'Abgeschlossen',
    cancelled: 'Storniert',
  };
  return labels[status] ?? status;
}

function currentGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Guten Morgen';
  if (hour < 18) return 'Guten Tag';
  return 'Guten Abend';
}

function PawWeatherCard() {
  const [temperature, setTemperature] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWeather = () => {
    setLoading(true);
    setError(null);
    void getCurrentBrowserLocation()
      .then(({ latitude, longitude }) =>
        fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m&timezone=auto`
        )
      )
      .then(async (response) => {
        if (!response.ok) throw new Error('Wetterdaten konnten nicht geladen werden.');
        const data = (await response.json()) as { current?: { temperature_2m?: number } };
        const value = data.current?.temperature_2m;
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          throw new Error('Keine aktuelle Temperatur verfügbar.');
        }
        setTemperature(value);
      })
      .catch((cause: unknown) => {
        setTemperature(null);
        setError(cause instanceof Error ? cause.message : 'Wetterdaten nicht verfügbar.');
      })
      .finally(() => setLoading(false));
  };

  const recommendation =
    temperature !== null && temperature >= 35
      ? 'Bei großer Hitze Pfoten besonders schützen.'
      : temperature !== null && temperature <= 0
        ? 'Bei Frost auf Streusalz und kalte Pfoten achten.'
        : 'Bei warmem Wetter den Asphalt trotzdem prüfen.';

  return (
    <article className="card bg-secondary-container p-6">
      <p className="mb-2 text-sm font-bold uppercase tracking-wider text-on-secondary-container">
        Pfotenschutz
      </p>
      {temperature !== null ? (
        <p className="text-3xl font-extrabold text-on-secondary-container">
          {temperature.toLocaleString('de-DE', { maximumFractionDigits: 1 })}°C
        </p>
      ) : (
        <p className="text-lg font-bold text-on-secondary-container">
          {loading ? 'Wetter wird geladen …' : 'Noch keine Wetterdaten'}
        </p>
      )}
      <p className="mt-1 text-on-secondary-container">
        {error ??
          (temperature !== null ? recommendation : 'Standort für aktuelle Wetterdaten verwenden.')}
      </p>
      <button
        type="button"
        onClick={loadWeather}
        disabled={loading}
        className="mt-4 rounded-full border border-on-secondary-container/40 px-4 py-2 text-sm font-bold text-on-secondary-container disabled:opacity-60"
      >
        {loading ? 'Wird geladen …' : temperature === null ? 'Wetter laden' : 'Aktualisieren'}
      </button>
    </article>
  );
}

const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=app.pfotennetz&pli=1';
// Injected from apps/mobile/app.json at build time (see next.config.js), so the
// dashboard version always matches the released app.
const MOBILE_BUILD_VERSION = process.env.NEXT_PUBLIC_MOBILE_APP_VERSION ?? '0.0.0';

function PlayStoreCard() {
  const [qrCode, setQrCode] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    void QRCode.toDataURL(PLAY_STORE_URL, {
      width: 220,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#211a16', light: '#ffffff' },
    })
      .then((dataUrl) => {
        if (mounted) setQrCode(dataUrl);
      })
      .catch(() => {
        // Keep the card usable with the direct link if QR generation fails.
      });

    return () => {
      mounted = false;
    };
  }, []);

  return (
    <article className="card overflow-hidden bg-primary-fixed p-6">
      <div className="mb-5">
        <p className="mb-2 text-sm font-bold uppercase tracking-wider text-on-primary-fixed-variant">
          PfotenNetz unterwegs
        </p>
        <h2 className="text-xl font-extrabold text-on-primary-fixed">Die App herunterladen</h2>
        <p className="mt-2 text-sm text-on-primary-fixed-variant">
          Mit der App bist du auch unterwegs direkt mit deiner Nachbarschaft verbunden.
        </p>
      </div>
      <div className="flex flex-col items-center gap-4 rounded-2xl bg-white p-4">
        {qrCode ? (
          <Image
            src={qrCode}
            alt="QR-Code zum Herunterladen der PfotenNetz-App im Google Play Store"
            width={220}
            height={220}
            unoptimized
            className="h-auto w-full max-w-[220px]"
          />
        ) : (
          <div
            className="flex h-[220px] w-[220px] items-center justify-center text-center text-sm text-on-surface-variant"
            aria-label="QR-Code wird geladen"
          >
            QR-Code wird geladen …
          </div>
        )}
        <p className="text-center text-xs text-on-surface-variant">
          PfotenNetz App · Version {MOBILE_BUILD_VERSION}
        </p>
        <a
          href={PLAY_STORE_URL}
          target="_blank"
          rel="noreferrer"
          className="w-full rounded-full bg-on-primary-fixed px-4 py-3 text-center text-sm font-bold text-primary-fixed transition-opacity hover:opacity-85"
        >
          Im Google Play Store öffnen ↗
        </a>
      </div>
    </article>
  );
}

export function Dashboard() {
  const auth = useAuth();
  const router = useRouter();
  const profile = useOwnProfile();
  const pets = useOwnPets();
  const homeLabel = petHomeLabel(pets.data ?? []);
  const bookings = useBookings();
  const account = useTimebankAccount();
  const unread = useUnreadCount();
  const registeredUsers = useRegisteredUserCount();
  const nearbyHelpers = useNearbyHelperCount();
  const contactRequests = useOwnContactRequests();
  const respondContactRequest = useRespondContactRequest();
  const cancelContactRequest = useCancelContactRequest();
  const [greeting, setGreeting] = useState('Guten Tag');
  const imageViewer = useImageViewer();

  useEffect(() => {
    const updateGreeting = () => setGreeting(currentGreeting());
    updateGreeting();
    const interval = window.setInterval(updateGreeting, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  if (auth.status !== 'authenticated') {
    return (
      <main id="main-content" tabIndex={-1} className="flex min-h-screen flex-col bg-surface">
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-md">
            <div className="mb-8 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-fixed text-3xl">
                🐾
              </div>
              <h1 className="text-3xl font-extrabold text-on-surface">PfotenNetz</h1>
              <p className="mt-2 text-on-surface-variant">
                Deine Nachbarschaft für gute Tierbetreuung.
              </p>
            </div>
            <PasskeyPanel />
          </div>
        </div>
        <FooterScenery />
      </main>
    );
  }

  const displayName = profile.data?.display_name ?? 'Nachbarin oder Nachbar';
  const visibleBookings = groupBookingsByRequest(bookings.data ?? []).slice(0, 4);

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <WebHeader />

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-8 lg:px-10 lg:py-12"
      >
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="mb-2 text-sm font-bold uppercase tracking-[0.16em] text-secondary">
              Nachbarschafts-Feed
            </p>
            <h1 className="text-4xl font-extrabold tracking-tight text-on-surface md:text-5xl">
              {greeting}, {displayName}.
            </h1>
            <p className="mt-3 text-lg text-on-surface-variant">
              Alles Wichtige für deine Tiere und deine Nachbarschaft auf einen Blick.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn-primary"
              onClick={() => router.push('/booking/new')}
            >
              Neue Betreuung buchen
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => router.push('/hazard/radar')}
            >
              Gefahrenradar öffnen
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => router.push('/marketplace')}
            >
              Tauschbörse
            </button>
          </div>
        </div>

        <section className="grid gap-6 lg:grid-cols-[1.1fr_1.4fr_1fr]" aria-label="Dashboard">
          <div className="space-y-6">
            <article className="card p-6">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-xl font-extrabold">Meine Schützlinge</h2>
                <button
                  type="button"
                  className="text-sm font-bold text-primary"
                  onClick={() => router.push('/pets')}
                >
                  Verwalten
                </button>
              </div>
              {pets.isPending ? (
                <p className="text-sm text-on-surface-variant">Tiere werden geladen …</p>
              ) : pets.data?.length ? (
                <div className="space-y-3">
                  {pets.data.slice(0, 3).map((pet) => (
                    <div
                      key={pet.id}
                      className="flex items-center gap-3 rounded-xl bg-surface-container-low p-3"
                    >
                      <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl bg-primary-fixed text-2xl">
                        {pet.avatar_url ? (
                          <Image
                            src={pet.avatar_url}
                            alt={`Foto von ${pet.name}`}
                            width={56}
                            height={56}
                            unoptimized
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          petSpeciesEmoji(pet.species)
                        )}
                      </div>
                      <div>
                        <p className="font-bold">{pet.name}</p>
                        <p className="text-sm text-on-surface-variant">
                          {pet.breed ?? 'PfotenNetz-Mitglied'}
                          {pet.is_deceased ? ' · verstorben' : ''}
                        </p>
                        <ImageViewerButton
                          label={`Foto von ${pet.name}`}
                          onOpen={imageViewer.open}
                          text="Foto anzeigen"
                          url={pet.avatar_url}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-on-surface-variant">Noch kein Tierprofil angelegt.</p>
              )}
            </article>
            <article className="card p-6">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-xl font-extrabold">Kennenlernanfragen</h2>
                {contactRequests.isFetching && !contactRequests.isPending ? (
                  <span className="text-xs text-on-surface-variant">Aktualisiere …</span>
                ) : null}
              </div>
              {contactRequests.isPending ? (
                <p className="text-sm text-on-surface-variant">Anfragen werden geladen …</p>
              ) : contactRequests.isError ? (
                <p className="text-sm text-error">{contactRequests.error.message}</p>
              ) : contactRequests.data?.length ? (
                <div className="space-y-3">
                  {contactRequests.data.slice(0, 4).map((request) => {
                    const incoming = request.helper_id === auth.userId;
                    const status =
                      request.status === 'pending'
                        ? 'Offen'
                        : request.status === 'accepted'
                          ? 'Angenommen'
                          : request.status === 'declined'
                            ? 'Abgelehnt'
                            : 'Zurückgezogen';
                    const participantName = incoming
                      ? request.requesterProfile?.display_name
                      : request.helperProfile?.display_name;
                    return (
                      <div
                        key={request.id}
                        className="rounded-xl border border-outline-variant/40 p-4"
                      >
                        <p className="font-bold">
                          {incoming ? 'Anfrage von' : 'Deine Anfrage an'}{' '}
                          {participantName ?? (incoming ? 'Nachbar:in' : 'Helfer:in')} · {status}
                        </p>
                        <p className="mt-1 text-sm text-on-surface-variant">{request.message}</p>
                        {request.status === 'pending' || request.status === 'accepted' ? (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => router.push(`/chat/contact/${request.id}`)}
                            >
                              Privaten Chat öffnen
                            </button>
                            {request.status === 'accepted' && !incoming ? (
                              <button
                                type="button"
                                className="btn-primary"
                                onClick={() =>
                                  router.push(`/booking/new?helperId=${request.helper_id}`)
                                }
                              >
                                Betreuung anfragen
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                        {request.status === 'pending' ? (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {incoming ? (
                              <>
                                <button
                                  type="button"
                                  className="btn-primary"
                                  disabled={respondContactRequest.isPending}
                                  onClick={() =>
                                    respondContactRequest.mutate(
                                      { requestId: request.id, status: 'accepted' },
                                      { onSuccess: () => void contactRequests.refetch() }
                                    )
                                  }
                                >
                                  Annehmen
                                </button>
                                <button
                                  type="button"
                                  className="btn-secondary"
                                  disabled={respondContactRequest.isPending}
                                  onClick={() =>
                                    respondContactRequest.mutate(
                                      { requestId: request.id, status: 'declined' },
                                      { onSuccess: () => void contactRequests.refetch() }
                                    )
                                  }
                                >
                                  Ablehnen
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="btn-secondary"
                                disabled={cancelContactRequest.isPending}
                                onClick={() =>
                                  cancelContactRequest.mutate(request.id, {
                                    onSuccess: () => void contactRequests.refetch(),
                                  })
                                }
                              >
                                Zurückziehen
                              </button>
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-on-surface-variant">Noch keine Kennenlernanfragen.</p>
              )}
            </article>
            <PawWeatherCard />
          </div>

          <div className="space-y-6">
            <article className="card p-6">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-xl font-extrabold">Betreuung & Anfragen</h2>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    className="text-sm font-bold text-primary"
                    onClick={() => router.push('/bookings')}
                  >
                    Alle anzeigen
                  </button>
                  <button
                    type="button"
                    className="text-sm font-bold text-primary"
                    onClick={() => router.push('/calendar')}
                  >
                    Kalender
                  </button>
                  <button
                    type="button"
                    className="text-sm font-bold text-primary"
                    onClick={() => router.push('/booking/new')}
                  >
                    Neue Betreuung buchen
                  </button>
                </div>
              </div>
              {bookings.isPending ? (
                <p className="text-sm text-on-surface-variant">Anfragen werden geladen …</p>
              ) : visibleBookings.length ? (
                <div className="space-y-3">
                  {visibleBookings.map((request) => {
                    const showAdminBadge =
                      profile.data?.role === 'admin' &&
                      request.primary.status === 'requested' &&
                      request.primary.helper_id === null &&
                      request.primary.seeker_id !== profile.data?.id;
                    return (
                      <button
                        type="button"
                        key={request.id}
                        className="flex w-full items-center justify-between rounded-xl border border-outline-variant/40 p-4 text-left hover:bg-surface-container-low"
                        onClick={() => router.push(`/booking/${request.primary.id}`)}
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-fixed text-xl">
                            {petSpeciesEmoji(request.primary.pet?.species)}
                          </span>
                          <span className="min-w-0">
                            <span className="block font-bold">
                              {request.bookings
                                .map((booking) => formatPetDisplayName(booking.pet))
                                .join(', ')}
                            </span>
                            <span className="text-sm text-on-surface-variant">
                              {bookingTypeLabel(request.primary.type)} ·{' '}
                              {statusLabel(request.primary.status)}
                              {request.bookings.length > 1
                                ? ` · ${request.bookings.length} Tiere`
                                : ''}
                              {showAdminBadge ? (
                                <span className="ml-2 inline-block rounded-full bg-secondary-container px-2 py-0.5 text-[10px] font-bold text-on-secondary-container">
                                  Admin-Ansicht
                                </span>
                              ) : null}
                            </span>
                          </span>
                        </span>
                        <span className="text-sm font-bold text-primary">Öffnen →</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-on-surface-variant">Noch keine laufenden Anfragen.</p>
              )}
            </article>
            <article className="card p-6">
              <div className="mb-4 flex items-center gap-3">
                <span className="text-2xl">🤝</span>
                <div>
                  <h2 className="font-extrabold">Nachbarschaft aktiv</h2>
                  <p className="text-sm text-on-surface-variant">
                    Helfer:innen in deiner Nähe – ehrlich gekennzeichnet.
                  </p>
                </div>
              </div>
              <div className="mb-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-surface-container-low p-4">
                  <p className="text-3xl font-extrabold text-primary">
                    {registeredUsers.data === undefined
                      ? '–'
                      : registeredUsers.data.toLocaleString('de-DE')}
                  </p>
                  <p className="text-sm font-bold text-on-surface">PfotenNetz-Mitglieder</p>
                  <p className="text-xs text-on-surface-variant">Alle registrierten Konten</p>
                </div>
                <button
                  type="button"
                  className="group rounded-xl bg-surface-container-low p-4 text-left transition hover:bg-surface-container"
                  onClick={() => router.push('/explore')}
                  aria-label="Helfer:innen in der Umgebung auf der Nachbarschaftskarte anzeigen"
                >
                  <p className="text-3xl font-extrabold text-primary">
                    {nearbyHelpers.data === undefined || nearbyHelpers.data === null
                      ? '–'
                      : nearbyHelpers.data.toLocaleString('de-DE')}
                  </p>
                  <p className="text-sm font-bold text-on-surface">Helfer:innen in der Umgebung</p>
                  <p className="text-xs text-on-surface-variant">
                    {nearbyHelpers.isError
                      ? 'Aktuell nicht verfügbar'
                      : nearbyHelpers.data === undefined
                        ? 'Wird geladen …'
                        : nearbyHelpers.data === null
                          ? 'Standort im Profil festlegen'
                          : `In deiner Nähe rund um das ${homeLabel}.`}
                  </p>
                  <span className="mt-2 inline-block text-xs font-bold text-primary">
                    Zur Nachbarschaftskarte
                    <span
                      aria-hidden="true"
                      className="ml-1 inline-block transition group-hover:translate-x-0.5"
                    >
                      →
                    </span>
                  </span>
                </button>
              </div>
              <button
                type="button"
                className="btn-secondary w-full"
                onClick={() => router.push('/explore')}
              >
                Helfer:innen entdecken
              </button>
            </article>
          </div>

          <aside className="space-y-6">
            <article className="card p-6">
              <h2 className="mb-4 text-xl font-extrabold">Sicherheitsstatus</h2>
              <div className="rounded-xl bg-success-container p-4">
                <p className="font-bold text-on-success-container">● Normal & überwacht</p>
                <p className="mt-1 text-sm text-on-success-container">
                  {unread.data
                    ? `${unread.data} neue Mitteilung${unread.data === 1 ? '' : 'en'}`
                    : 'Keine neuen Warnungen'}
                  .
                </p>
              </div>
              <button
                type="button"
                className="btn-emergency mt-4 w-full"
                onClick={() => router.push('/hazard/radar')}
              >
                Gefahrenradar
              </button>
            </article>
            <PlayStoreCard />
            <article className="card p-6">
              <h2 className="mb-4 text-xl font-extrabold">Zeitbank-Konto</h2>
              <p className="text-4xl font-extrabold text-primary">
                {Number(account.data?.balance_hours ?? 0).toLocaleString('de-DE')} Std.
              </p>
              <p className="mt-2 text-sm text-on-surface-variant">
                Dein aktuelles Nachbarschafts-Guthaben.
              </p>
              <button
                type="button"
                className="btn-ghost mt-3 w-full"
                onClick={() => router.push('/profile')}
              >
                Verlauf ansehen
              </button>
            </article>
          </aside>
        </section>
      </main>
      <footer className="border-t border-outline-variant/30">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-6 py-6 text-sm text-on-surface-variant md:flex-row md:items-center md:justify-between lg:px-10">
          <span>Nachbarschafts-Netzwerk aktiv</span>
          <span>
            <Link href="/legal/terms" className="hover:text-primary">
              Nutzungsbedingungen
            </Link>{' '}
            ·{' '}
            <Link href="/legal/privacy" className="hover:text-primary">
              Datenschutz
            </Link>{' '}
            ·{' '}
            <Link href="/impressum" className="hover:text-primary">
              Impressum
            </Link>{' '}
            ·{' '}
            <Link href="/account/delete" className="hover:text-primary">
              Profil löschen
            </Link>{' '}
            · © 2026 PfotenNetz
          </span>
        </div>
        <FooterScenery />
      </footer>
      <ImageViewerSlot viewer={imageViewer} />
    </div>
  );
}
