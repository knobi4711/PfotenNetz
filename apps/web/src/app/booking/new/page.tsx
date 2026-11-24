'use client';

import {
  BOOKING_TIME_MODE_LABELS,
  BOOKING_TYPES,
  DEFAULT_TRACKING_RADIUS_M,
  TRACKING_RADIUS_OPTIONS,
  formatTrackingRadius,
  isBookingCoveredByAvailabilities,
  parseTrackingRadiusKm,
  useBooking,
  useBookingGroup,
  useBookingTemplates,
  useCreateBooking,
  useDeleteBookingTemplate,
  useHelperDetail,
  useOwnPets,
  useSaveBookingTemplate,
  useUpdateBookingRequest,
  validateBookingPetCompatibility,
  validateBookingTemplateName,
  type BookingCurrency,
  type BookingTemplate,
  type BookingTimeMode,
  type BookingType,
  type CareLocation,
} from '@pfotennetz/supabase';
import {
  BOOKING_TYPE_LABELS,
  bookingTypeHasSafetyZone,
  compensationHint,
  maxDistanceForBookingType,
} from '@pfotennetz/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { WebHeader } from '../../../components/WebHeader';

function toDateTimeLocal(value: string): string {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

/** `yyyy-mm-dd` in the browser's local timezone for a `<input type="date">`. */
function toDateInput(value: string): string {
  return toDateTimeLocal(value).slice(0, 10);
}

/** Starts a flexible request at 00:00 local time of the chosen day. */
function dayStartIso(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1, 0, 0, 0).toISOString();
}

/** Ends a flexible request at 23:59 local time of the chosen day. */
function dayEndIso(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1, 23, 59, 0).toISOString();
}

const CURRENCY_LABELS: Record<BookingCurrency, string> = {
  KIEZ_HOURS: 'Nachbarschafts-Stunden',
  EUR: 'Euro',
  PER_VISIT: 'Pro Besuch',
};

function templatePrice(template: BookingTemplate): string {
  return template.currency === 'KIEZ_HOURS'
    ? String(Number(template.price_kiez_hours))
    : (template.price_eur_cents / 100).toFixed(2);
}

/** Compact one-line summary shown below a template name. */
function templateSummary(template: BookingTemplate, petNames: string[]): string {
  const price =
    template.currency === 'KIEZ_HOURS'
      ? `${templatePrice(template)} Std.`
      : `${templatePrice(template).replace('.', ',')} €`;
  return [
    BOOKING_TYPE_LABELS[template.type],
    petNames.join(', '),
    `${CURRENCY_LABELS[template.currency]}: ${price}`,
  ]
    .filter((part) => part !== '')
    .join(' · ');
}

function NewBookingForm() {
  const router = useRouter();
  const params = useSearchParams();
  const helperIdFromParams = params.get('helperId');
  const bookingId = params.get('bookingId');
  const isEditMode = bookingId !== null;
  const booking = useBooking(bookingId ?? undefined);
  const bookingGroup = useBookingGroup(booking.data?.booking_group_id);
  const helperId = booking.data?.helper_id ?? (isEditMode ? null : helperIdFromParams);
  const helper = useHelperDetail(helperId);
  const pets = useOwnPets();
  const create = useCreateBooking();
  const update = useUpdateBookingRequest();
  const templates = useBookingTemplates();
  const saveTemplate = useSaveBookingTemplate();
  const deleteTemplate = useDeleteBookingTemplate();
  const initializedBooking = useRef<string | null>(null);
  const [petIds, setPetIds] = useState<string[]>([]);
  const [petsOpen, setPetsOpen] = useState(false);
  const [type, setType] = useState<BookingType>('walk');
  const [careLocation, setCareLocation] = useState<CareLocation>('at_owner_home');
  const [timeMode, setTimeMode] = useState<BookingTimeMode>('fixed');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currency, setCurrency] = useState<BookingCurrency>('KIEZ_HOURS');
  const [price, setPrice] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [trackingRadius, setTrackingRadius] = useState<number>(DEFAULT_TRACKING_RADIUS_M);
  const [customRadius, setCustomRadius] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [safety, setSafety] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [templateName, setTemplateName] = useState('');
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);
  const [templateSaveFeedback, setTemplateSaveFeedback] = useState<string | null>(null);
  const [templateSaveError, setTemplateSaveError] = useState<string | null>(null);
  const activePets = (pets.data ?? []).filter((pet) => pet.is_active && !pet.is_deceased);

  useEffect(() => {
    const value = booking.data;
    if (!isEditMode || value === undefined || initializedBooking.current === value.id) return;
    setPetIds((bookingGroup.data ?? [value]).map((item) => item.pet_id));
    setType(value.type);
    setCareLocation(value.care_location);
    setTimeMode(value.time_mode === 'flexible' ? 'flexible' : 'fixed');
    setStart(value.start_at === null ? '' : toDateTimeLocal(value.start_at));
    setEnd(value.end_at === null ? '' : toDateTimeLocal(value.end_at));
    setStartDate(value.start_at === null ? '' : toDateInput(value.start_at));
    setEndDate(value.end_at === null ? '' : toDateInput(value.end_at));
    setCurrency(value.currency);
    setPrice(
      value.currency === 'KIEZ_HOURS'
        ? String(value.price_kiez_hours)
        : (value.price_eur_cents / 100).toFixed(2)
    );
    setAddress(value.meeting_address ?? '');
    setNotes(value.care_notes ?? '');
    setTrackingRadius(value.tracking_radius_m ?? DEFAULT_TRACKING_RADIUS_M);
    setUrgent(value.is_urgent);
    setSafety(true);
    initializedBooking.current = value.id;
  }, [booking.data, bookingGroup.data, isEditMode]);

  /** Copies a saved template into the form; the care period stays untouched. */
  const applyTemplate = (template: BookingTemplate) => {
    setTemplateNotice(null);
    setTemplateSaveFeedback(null);
    setTemplateSaveError(null);
    const availablePetIds = template.pet_ids.filter((id) =>
      activePets.some((pet) => pet.id === id)
    );
    if (availablePetIds.length === 0) {
      setTemplateNotice(
        'Die Tiere dieser Vorlage sind nicht mehr aktiv. Bitte wähle deine Tiere manuell.'
      );
      return;
    }
    setPetIds(availablePetIds);
    setType(template.type);
    setCareLocation(template.care_location as CareLocation);
    setCurrency(template.currency);
    setPrice(templatePrice(template));
    setAddress(template.meeting_address ?? '');
    setNotes(template.care_notes ?? '');
    setUrgent(template.is_urgent);
    if ((TRACKING_RADIUS_OPTIONS as readonly number[]).includes(template.tracking_radius_m)) {
      setTrackingRadius(template.tracking_radius_m);
      setCustomRadius('');
    } else {
      setCustomRadius(String(template.tracking_radius_m / 1000).replace('.', ','));
    }
    setPetsOpen(false);
    setFormError(null);
    setTemplateNotice(`Vorlage „${template.name}“ übernommen. Ergänze noch den Zeitraum.`);
  };

  /** Stores the current form values as a reusable template (no care period). */
  const saveCurrentAsTemplate = () => {
    setTemplateSaveFeedback(null);
    setTemplateSaveError(null);
    const nameError = validateBookingTemplateName(templateName);
    if (nameError !== null) return setTemplateSaveError(nameError);
    if (petIds.length === 0)
      return setTemplateSaveError(
        'Bitte wähle mindestens ein Tier aus, bevor du eine Vorlage speicherst.'
      );
    const amount = Number(price.replace(',', '.'));
    if (!Number.isFinite(amount) || amount < 0)
      return setTemplateSaveError('Bitte gib einen gültigen Preis an.');
    saveTemplate.mutate(
      {
        name: templateName,
        petIds,
        type,
        careLocation,
        currency,
        priceEurCents:
          currency === 'EUR' || currency === 'PER_VISIT' ? Math.round(amount * 100) : 0,
        priceKiezHours: currency === 'KIEZ_HOURS' ? amount : 0,
        meetingAddress: address.trim() || null,
        careNotes: notes.trim() || null,
        isUrgent: urgent,
        trackingRadiusM: parseTrackingRadiusKm(customRadius) ?? trackingRadius,
      },
      {
        onSuccess: (template) => {
          setTemplateSaveFeedback(`Vorlage „${template.name}“ gespeichert.`);
          setTemplateName('');
        },
      }
    );
  };

  const removeTemplate = (template: BookingTemplate) => {
    if (!window.confirm(`Vorlage „${template.name}“ löschen?`)) return;
    setTemplateNotice(null);
    deleteTemplate.mutate(template.id);
  };

  const submit = () => {
    setFormError(null);
    if (petIds.length === 0) return setFormError('Bitte wähle mindestens ein Tier aus.');
    const compatibilityError = validateBookingPetCompatibility(
      type,
      activePets.filter((pet) => petIds.includes(pet.id)).map((pet) => pet.species)
    );
    if (compatibilityError !== null) return setFormError(compatibilityError);
    if (timeMode === 'fixed') {
      if (!start || !end || new Date(end).getTime() <= new Date(start).getTime())
        return setFormError('Bitte wähle einen gültigen Zeitraum.');
    } else if (!startDate || !endDate || endDate < startDate) {
      return setFormError('Bitte wähle ein gültiges Von- und Bis-Datum.');
    }
    if (!safety) return setFormError('Bitte bestätige die Sicherheitshinweise.');
    const customTrackingRadius =
      customRadius.trim() === '' ? null : parseTrackingRadiusKm(customRadius);
    if (
      !isEditMode &&
      bookingTypeHasSafetyZone(type) &&
      customRadius.trim() !== '' &&
      customTrackingRadius === null
    )
      return setFormError('Bitte gib eine Sicherheitszone zwischen 100 m und 10 km an.');
    const amount = Number(price.replace(',', '.'));
    if (
      (currency === 'EUR' || currency === 'PER_VISIT') &&
      (!Number.isFinite(amount) || amount <= 0)
    )
      return setFormError('Bitte gib einen Preis über 0 € an.');
    if (currency === 'KIEZ_HOURS' && (!Number.isFinite(amount) || amount < 0))
      return setFormError('Bitte gib gültige Nachbarschafts-Stunden an.');
    if (
      timeMode === 'fixed' &&
      helper.data &&
      !isBookingCoveredByAvailabilities(helper.data.slots, {
        startAt: new Date(start).toISOString(),
        endAt: new Date(end).toISOString(),
        type,
      })
    )
      return setFormError('Der Zeitraum liegt außerhalb der Verfügbarkeit dieses Helfers.');
    if (!isEditMode && helper.data) {
      const maxDistanceKm = maxDistanceForBookingType(helper.data.slots, type);
      if (
        maxDistanceKm !== null &&
        helper.data.distance_km !== null &&
        Number(helper.data.distance_km) > maxDistanceKm
      )
        return setFormError(
          'Der Helfer bietet diese Betreuungsart nicht in deiner Entfernung an. Wähle einen anderen Helfer oder sende die Anfrage ohne Helper.'
        );
    }
    if (isEditMode && bookingId !== null) {
      update.mutate(
        {
          bookingId,
          type,
          timeMode,
          startAt: timeMode === 'fixed' ? new Date(start).toISOString() : dayStartIso(startDate),
          endAt: timeMode === 'fixed' ? new Date(end).toISOString() : dayEndIso(endDate),
          meetingAddress: address.trim() || null,
          currency,
          priceEurCents:
            currency === 'EUR' || currency === 'PER_VISIT' ? Math.round(amount * 100) : 0,
          priceKiezHours: currency === 'KIEZ_HOURS' ? amount : 0,
          isUrgent: urgent,
          careNotes: notes.trim() || null,
          careLocation,
        },
        { onSuccess: () => router.replace(`/booking/${bookingId}`) }
      );
      return;
    }

    create.mutate(
      {
        type,
        petIds,
        timeMode,
        startAt: timeMode === 'fixed' ? new Date(start).toISOString() : dayStartIso(startDate),
        endAt: timeMode === 'fixed' ? new Date(end).toISOString() : dayEndIso(endDate),
        helperId,
        meetingAddress: address.trim() || null,
        currency,
        priceEur: currency === 'EUR' || currency === 'PER_VISIT' ? amount : undefined,
        priceKiezHours: currency === 'KIEZ_HOURS' ? amount : undefined,
        isUrgent: urgent,
        careNotes: notes.trim() || null,
        careLocation,
        trackingRadiusM: bookingTypeHasSafetyZone(type)
          ? (customTrackingRadius ?? trackingRadius)
          : undefined,
      },
      { onSuccess: (booking) => router.replace(`/booking/${booking.id}`) }
    );
  };

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-surface">
      <WebHeader backHref="/explore" backLabel="Helfersuche" />
      <div className="mx-auto max-w-3xl px-6 py-10">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-secondary">Betreuung</p>
        <h1 className="mt-2 text-4xl font-extrabold">
          {isEditMode ? 'Betreuungsanfrage bearbeiten' : 'Neue Betreuung buchen'}
        </h1>
        {isEditMode ? (
          <p className="mt-3 text-on-surface-variant">
            Ändere die Anfrage, solange noch kein Helper zugesagt hat.
          </p>
        ) : helperId && helper.data ? (
          <p className="mt-3 text-on-surface-variant">
            Anfrage an <strong>{helper.data.display_name}</strong>
          </p>
        ) : null}
        {!isEditMode && !helperId ? (
          <p className="mt-3 text-on-surface-variant">
            Ohne ausgewählten Helper wird die Anfrage offen für verifizierte Helper veröffentlicht.
          </p>
        ) : null}
        {helper.isError ? (
          <p className="mt-4 text-error">
            Helfer:in konnte nicht geladen werden: {helper.error.message}
          </p>
        ) : null}
        <div className="mt-8 space-y-6">
          {!isEditMode && (templates.data ?? []).length > 0 ? (
            <section className="card p-7">
              <h2 className="text-xl font-extrabold">Aus Vorlage übernehmen</h2>
              <p className="mt-2 text-sm leading-6 text-on-surface-variant">
                Übernimm Tiere, Leistung, Vergütung und Hinweise einer gespeicherten Vorlage. Den
                Zeitraum wählst du danach neu.
              </p>
              <ul className="mt-4 space-y-2">
                {(templates.data ?? []).map((template) => (
                  <li key={template.id} className="flex items-stretch gap-2">
                    <button
                      type="button"
                      className="flex-1 rounded-2xl bg-surface-container px-4 py-3 text-left transition-colors hover:bg-surface-container-high"
                      onClick={() => applyTemplate(template)}
                    >
                      <span className="block text-sm font-bold">{template.name}</span>
                      <span className="mt-0.5 block text-xs text-on-surface-variant">
                        {templateSummary(
                          template,
                          template.pet_ids.map(
                            (petId) => activePets.find((pet) => pet.id === petId)?.name ?? 'Tier'
                          )
                        )}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Vorlage ${template.name} löschen`}
                      className="rounded-2xl px-3 text-on-surface-variant transition-colors hover:bg-error-container hover:text-on-error-container"
                      disabled={deleteTemplate.isPending}
                      onClick={() => removeTemplate(template)}
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
              {templateNotice !== null ? (
                <p className="mt-3 text-sm text-secondary">{templateNotice}</p>
              ) : null}
              {deleteTemplate.isError ? (
                <p role="alert" className="mt-3 text-sm text-error">
                  Vorlage konnte nicht gelöscht werden: {deleteTemplate.error.message}
                </p>
              ) : null}
            </section>
          ) : null}
          <section className="card p-7">
            <h2 className="text-xl font-extrabold">Tier und Leistung</h2>
            {pets.isError ? (
              <p
                role="alert"
                className="mt-4 rounded-xl bg-error-container p-4 text-on-error-container"
              >
                Deine Tiere konnten nicht geladen werden: {pets.error.message}
              </p>
            ) : activePets.length === 0 && !pets.isPending ? (
              <p className="mt-4 rounded-xl bg-surface-container p-4 text-sm text-on-surface-variant">
                Du hast noch kein aktives Tier. Lege zuerst unter „Meine Tiere“ ein Tier an oder
                aktiviere ein vorhandenes.
              </p>
            ) : null}
            <div className="relative mt-4">
              <p className="text-sm font-bold">Tiere</p>
              <button
                type="button"
                className="input mt-1 flex w-full items-center justify-between text-left"
                aria-expanded={petsOpen}
                aria-haspopup="listbox"
                onClick={() => setPetsOpen((open) => !open)}
              >
                <span>
                  {petIds.length === 0
                    ? 'Bitte auswählen …'
                    : petIds.length === activePets.length
                      ? 'Alle Tiere'
                      : activePets
                          .filter((pet) => petIds.includes(pet.id))
                          .map((pet) => pet.name)
                          .join(', ')}
                </span>
                <span aria-hidden="true">⌄</span>
              </button>
              {petsOpen ? (
                <fieldset className="absolute left-0 right-0 top-full z-20 mt-2 rounded-2xl border border-outline-variant/40 bg-surface p-2 shadow-[var(--shadow-level-2)]">
                  <legend className="sr-only">Tiere auswählen</legend>
                  <label className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-surface-container">
                    <input
                      type="checkbox"
                      checked={activePets.length > 0 && petIds.length === activePets.length}
                      disabled={isEditMode}
                      onChange={(event) =>
                        setPetIds(event.target.checked ? activePets.map((pet) => pet.id) : [])
                      }
                      className="h-5 w-5 accent-primary"
                    />
                    Alle Tiere auswählen
                  </label>
                  {activePets.map((pet) => (
                    <label
                      key={pet.id}
                      className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-surface-container"
                    >
                      <input
                        type="checkbox"
                        checked={petIds.includes(pet.id)}
                        disabled={isEditMode}
                        onChange={(event) =>
                          setPetIds((selected) =>
                            event.target.checked
                              ? [...selected, pet.id]
                              : selected.filter((id) => id !== pet.id)
                          )
                        }
                        className="h-5 w-5 accent-primary"
                      />
                      {pet.name}
                    </label>
                  ))}
                </fieldset>
              ) : null}
              <p className="mt-2 text-xs text-on-surface-variant">
                Mehrere ausgewählte Tiere werden als ein gemeinsamer Antrag gesendet.
              </p>
            </div>
            <p className="mt-5 text-sm font-bold">Betreuungsart</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {BOOKING_TYPES.filter(
                (value) =>
                  value !== 'ride' ||
                  (petIds.length > 0 &&
                    activePets
                      .filter((pet) => petIds.includes(pet.id))
                      .every((pet) => pet.species === 'horse'))
              ).map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`chip ${type === value ? 'chip-selected' : ''}`}
                  aria-pressed={type === value}
                  onClick={() => setType(value)}
                >
                  {BOOKING_TYPE_LABELS[value]}
                </button>
              ))}
            </div>
            {type === 'walk' &&
            petIds.length > 0 &&
            validateBookingPetCompatibility(
              type,
              activePets.filter((pet) => petIds.includes(pet.id)).map((pet) => pet.species)
            ) !== null ? (
              <p className="mt-3 rounded-xl bg-error-container p-3 text-sm text-on-error-container">
                Gassirunden sind nur für Hunde möglich. Wähle für andere Tiere Fütterung oder
                Betreuung.
              </p>
            ) : null}
            {type === 'vacation' || type === 'daycare' ? (
              <div className="mt-6 rounded-2xl bg-secondary-container/50 p-4">
                <p className="text-sm font-bold">Wo soll dein Tier betreut werden?</p>
                <p className="mt-1 text-xs text-on-surface-variant">
                  So können Urlaubspflege und längere Aufenthalte eindeutig abgestimmt werden.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={`chip ${careLocation === 'at_owner_home' ? 'chip-selected' : ''}`}
                    aria-pressed={careLocation === 'at_owner_home'}
                    onClick={() => setCareLocation('at_owner_home')}
                  >
                    Bei mir zu Hause (Besuche)
                  </button>
                  <button
                    type="button"
                    className={`chip ${careLocation === 'at_owner_home_live_in' ? 'chip-selected' : ''}`}
                    aria-pressed={careLocation === 'at_owner_home_live_in'}
                    onClick={() => setCareLocation('at_owner_home_live_in')}
                  >
                    Bei mir zu Hause – Helper zieht vorübergehend ein
                  </button>
                  <button
                    type="button"
                    className={`chip ${careLocation === 'at_helper_home' ? 'chip-selected' : ''}`}
                    aria-pressed={careLocation === 'at_helper_home'}
                    onClick={() => setCareLocation('at_helper_home')}
                  >
                    Beim Helper zu Hause
                  </button>
                </div>
              </div>
            ) : null}
          </section>
          <section className="card p-7">
            <h2 className="text-xl font-extrabold">Zeitraum und Treffpunkt</h2>
            <p className="mt-2 text-sm leading-6 text-on-surface-variant">
              Wähle feste Uhrzeiten oder lass nur die Uhrzeit individuell/variabel abstimmen – der
              Datumsbereich bleibt in beiden Fällen bestehen.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(['fixed', 'flexible'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`chip ${timeMode === mode ? 'chip-selected' : ''}`}
                  aria-pressed={timeMode === mode}
                  onClick={() => setTimeMode(mode)}
                >
                  {BOOKING_TIME_MODE_LABELS[mode]}
                </button>
              ))}
            </div>
            {timeMode === 'fixed' ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-bold">
                  Beginn
                  <input
                    className="input mt-1"
                    type="datetime-local"
                    value={start}
                    onChange={(event) => setStart(event.target.value)}
                  />
                </label>
                <label className="text-sm font-bold">
                  Ende
                  <input
                    className="input mt-1"
                    type="datetime-local"
                    value={end}
                    onChange={(event) => setEnd(event.target.value)}
                  />
                </label>
              </div>
            ) : (
              <>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="text-sm font-bold">
                    Von (Datum)
                    <input
                      className="input mt-1"
                      type="date"
                      value={startDate}
                      onChange={(event) => setStartDate(event.target.value)}
                    />
                  </label>
                  <label className="text-sm font-bold">
                    Bis (Datum)
                    <input
                      className="input mt-1"
                      type="date"
                      value={endDate}
                      min={startDate || undefined}
                      onChange={(event) => setEndDate(event.target.value)}
                    />
                  </label>
                </div>
                <div className="mt-4 rounded-xl bg-surface-container p-4 text-sm leading-6 text-on-surface-variant">
                  <p className="font-bold text-on-surface">Uhrzeit individuell</p>
                  <p className="mt-1">
                    Die genaue Uhrzeit stimmt ihr nach der Zusage gemeinsam im Chat ab. Die Anfrage
                    bleibt bis zum Bis-Datum sichtbar.
                  </p>
                </div>
              </>
            )}
            <label className="mt-4 block text-sm font-bold">
              Treffpunkt (optional)
              <input
                className="input mt-1"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="Adresse oder Treffpunkt"
              />
            </label>
          </section>
          <section className="card p-7">
            <h2 className="text-xl font-extrabold">Vergütung und Hinweise</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className={`chip ${currency === 'KIEZ_HOURS' ? 'chip-selected' : ''}`}
                aria-pressed={currency === 'KIEZ_HOURS'}
                onClick={() => setCurrency('KIEZ_HOURS')}
              >
                Nachbarschafts-Stunden
              </button>
              <button
                type="button"
                className={`chip ${currency === 'PER_VISIT' ? 'chip-selected' : ''}`}
                aria-pressed={currency === 'PER_VISIT'}
                onClick={() => setCurrency('PER_VISIT')}
              >
                Pro Besuch
              </button>
              <button
                type="button"
                className={`chip ${currency === 'EUR' ? 'chip-selected' : ''}`}
                aria-pressed={currency === 'EUR'}
                onClick={() => setCurrency('EUR')}
              >
                Euro
              </button>
            </div>
            <label className="mt-4 block text-sm font-bold">
              {currency === 'EUR'
                ? 'Preis in €'
                : currency === 'PER_VISIT'
                  ? 'Preis pro Besuch in €'
                  : 'Stunden als Richtwert (0 = Gefallen ohne Abrechnung)'}
              <input
                className="input mt-1"
                type="number"
                min="0"
                step="0.5"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
              />
            </label>
            <p className="mt-3 rounded-xl bg-surface-container p-4 text-sm leading-6 text-on-surface-variant">
              {compensationHint(currency)}
            </p>
            <label className="mt-4 block text-sm font-bold">
              Bedürfnisse und Hinweise
              <textarea
                className="input mt-1 min-h-28"
                maxLength={2000}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Medikamente, Fütterung, Besonderheiten …"
              />
            </label>
            <label className="mt-4 flex min-h-11 items-center gap-3 text-sm font-semibold">
              <input
                type="checkbox"
                checked={urgent}
                onChange={(event) => setUrgent(event.target.checked)}
                className="h-5 w-5 accent-primary"
              />
              Dringender Betreuungsfall
            </label>
          </section>
          {!isEditMode && bookingTypeHasSafetyZone(type) ? (
            <section className="card p-7">
              <h2 className="text-xl font-extrabold">Sicherheitszone</h2>
              <p className="mt-2 text-sm leading-6 text-on-surface-variant">
                Beim Live-Tracking meldet die App der Helferin oder dem Helfer, wenn sie oder er
                sich weiter als diese Entfernung vom Startpunkt entfernt.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {TRACKING_RADIUS_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className={`chip ${
                      customRadius.trim() === '' && trackingRadius === option ? 'chip-selected' : ''
                    }`}
                    aria-pressed={customRadius.trim() === '' && trackingRadius === option}
                    onClick={() => {
                      setTrackingRadius(option);
                      setCustomRadius('');
                    }}
                  >
                    {formatTrackingRadius(option)}
                  </button>
                ))}
              </div>
              <label className="mt-5 block text-sm font-bold">
                Eigene Weite (km)
                <input
                  className="input mt-1"
                  inputMode="decimal"
                  maxLength={5}
                  placeholder="z. B. 3,5"
                  value={customRadius}
                  onChange={(event) => setCustomRadius(event.target.value)}
                />
              </label>
              <p className="mt-2 text-sm text-on-surface-variant">
                {customRadius.trim() === ''
                  ? `Ausgewählt: ${formatTrackingRadius(trackingRadius)} (100 m bis 10 km möglich).`
                  : parseTrackingRadiusKm(customRadius) !== null
                    ? `Sicherheitszone: ${formatTrackingRadius(
                        parseTrackingRadiusKm(customRadius) ?? trackingRadius
                      )}.`
                    : 'Bitte einen Wert zwischen 0,1 und 10 km eingeben.'}
              </p>
            </section>
          ) : null}
          <section className="card p-7">
            <h2 className="text-xl font-extrabold">Sicherheit vor der ersten Betreuung</h2>
            <p className="mt-2 text-sm leading-6 text-on-surface-variant">
              Vereinbare ein persönliches Probetreffen, teile Kontaktdaten erst im geschützten Chat
              und prüfe deinen Versicherungsschutz.
            </p>
            <label className="mt-4 flex min-h-11 items-center gap-3 text-sm font-semibold">
              <input
                type="checkbox"
                checked={safety}
                disabled={isEditMode}
                onChange={(event) => setSafety(event.target.checked)}
                className="h-5 w-5 accent-primary"
              />
              Ich habe die Hinweise gelesen.
            </label>
          </section>
          {!isEditMode ? (
            <section className="card p-7">
              <h2 className="text-xl font-extrabold">Als Vorlage speichern</h2>
              <p className="mt-2 text-sm leading-6 text-on-surface-variant">
                Speichere deine Eingaben unter einem Namen, um sie bei der nächsten Anfrage mit
                einem Klick zu übernehmen. Der Zeitraum wird nicht gespeichert.
              </p>
              <label className="mt-4 block text-sm font-bold">
                Name der Vorlage
                <input
                  className="input mt-1"
                  maxLength={60}
                  placeholder="z. B. Gassi am Nachmittag"
                  value={templateName}
                  onChange={(event) => setTemplateName(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="btn-secondary mt-4 w-full"
                disabled={saveTemplate.isPending}
                onClick={saveCurrentAsTemplate}
              >
                {saveTemplate.isPending ? 'Wird gespeichert …' : 'Vorlage speichern'}
              </button>
              <p className="mt-2 text-xs text-on-surface-variant">
                Ein bereits verwendeter Name aktualisiert die vorhandene Vorlage.
              </p>
              {templateSaveFeedback !== null ? (
                <p role="status" className="mt-3 text-sm text-secondary">
                  {templateSaveFeedback}
                </p>
              ) : null}
              {templateSaveError !== null || saveTemplate.isError ? (
                <p role="alert" className="mt-3 text-sm text-error">
                  {templateSaveError ?? saveTemplate.error?.message}
                </p>
              ) : null}
            </section>
          ) : null}
          {formError || create.isError || update.isError ? (
            <p role="alert" className="rounded-xl bg-error-container p-4 text-on-error-container">
              {formError ?? update.error?.message ?? create.error?.message}
            </p>
          ) : null}
          <button
            type="button"
            className="btn-primary w-full"
            disabled={
              create.isPending ||
              update.isPending ||
              pets.isPending ||
              (!isEditMode && activePets.length === 0)
            }
            onClick={submit}
          >
            {create.isPending || update.isPending
              ? 'Wird gespeichert …'
              : isEditMode
                ? 'Änderungen speichern'
                : 'Betreuungsanfrage senden'}
          </button>
        </div>
      </div>
    </main>
  );
}

export default function NewBookingPage() {
  return (
    <Suspense
      fallback={
        <main id="main-content" tabIndex={-1} className="min-h-screen bg-surface p-10">
          Formular wird geladen …
        </main>
      }
    >
      <NewBookingForm />
    </Suspense>
  );
}
