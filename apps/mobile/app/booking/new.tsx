import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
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
  bookingTypeHasSafetyZone,
  compensationHint,
  maxDistanceForBookingType,
} from '@pfotennetz/shared';
import { bookingTypeLabels } from '../../lib/booking';
import {
  parseGermanDateTime,
  completeTimeInput as completeTimeEntry,
  formatTimeInput as formatTimeEntry,
} from '../../lib/datetime';
import {
  ActionButton,
  Card,
  EmptyText,
  ErrorBox,
  LoadingView,
  SectionTitle,
  appFonts,
  usePalette,
} from '../../components/ui';

const CURRENCIES: { value: BookingCurrency; label: string }[] = [
  { value: 'KIEZ_HOURS', label: 'Nachbarschafts-Stunden' },
  { value: 'EUR', label: 'Euro' },
  { value: 'PER_VISIT', label: 'Pro Besuch' },
];

const CURRENCY_LABELS: Record<BookingCurrency, string> = {
  KIEZ_HOURS: 'Nachbarschafts-Stunden',
  EUR: 'Euro',
  PER_VISIT: 'Pro Besuch',
};

function templatePrice(template: BookingTemplate): string {
  return template.currency === 'KIEZ_HOURS'
    ? String(Number(template.price_kiez_hours))
    : (template.price_eur_cents / 100).toFixed(2).replace('.', ',');
}

/** Compact one-line summary shown below a template name. */
function templateSummary(template: BookingTemplate, petNames: string[]): string {
  const price =
    template.currency === 'KIEZ_HOURS'
      ? `${templatePrice(template)} Std.`
      : `${templatePrice(template)} €`;
  return [
    bookingTypeLabels[template.type],
    petNames.join(', '),
    `${CURRENCY_LABELS[template.currency]}: ${price}`,
  ]
    .filter((part) => part !== '')
    .join(' · ');
}

function formatDateInput(date: Date): string {
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`;
}

function formatTimeInput(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function dateFromInput(value: string): Date {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  if (match !== null) {
    const date = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
    if (!Number.isNaN(date.getTime())) return date;
  }
  return new Date();
}

export default function NewBookingScreen() {
  const c = usePalette();
  const params = useLocalSearchParams<{
    helperId?: string | string[];
    bookingId?: string | string[];
  }>();
  const rawHelperId = params.helperId;
  const preselectedHelperId = Array.isArray(rawHelperId)
    ? (rawHelperId[0] ?? null)
    : (rawHelperId ?? null);
  const rawBookingId = params.bookingId;
  const bookingId = Array.isArray(rawBookingId)
    ? (rawBookingId[0] ?? null)
    : (rawBookingId ?? null);
  const isEditMode = bookingId !== null;
  const bookingQuery = useBooking(bookingId ?? undefined);
  const bookingGroupQuery = useBookingGroup(bookingQuery.data?.booking_group_id);
  const helperIdForQuery =
    bookingQuery.data?.helper_id ?? (isEditMode ? null : preselectedHelperId);
  const helperQuery = useHelperDetail(helperIdForQuery);
  const helper = helperQuery.data ?? null;
  const petsQuery = useOwnPets();
  const createBooking = useCreateBooking();
  const updateBooking = useUpdateBookingRequest();
  const templatesQuery = useBookingTemplates();
  const saveTemplate = useSaveBookingTemplate();
  const deleteTemplate = useDeleteBookingTemplate();
  const initializedBooking = useRef<string | null>(null);

  const [petIds, setPetIds] = useState<string[]>([]);
  const [bookingType, setBookingType] = useState<BookingType>('walk');
  const [careLocation, setCareLocation] = useState<CareLocation>('at_owner_home');
  const [timeMode, setTimeMode] = useState<BookingTimeMode>('fixed');
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endDate, setEndDate] = useState('');
  const [endTime, setEndTime] = useState('');
  const [datePicker, setDatePicker] = useState<'start' | 'end' | null>(null);
  const [currency, setCurrency] = useState<BookingCurrency>('KIEZ_HOURS');
  const [price, setPrice] = useState('');
  const [meetingAddress, setMeetingAddress] = useState('');
  const [careNotes, setCareNotes] = useState('');
  const [trackingRadius, setTrackingRadius] = useState<number>(DEFAULT_TRACKING_RADIUS_M);
  const [customRadius, setCustomRadius] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [safetyConfirmed, setSafetyConfirmed] = useState(false);
  const [formHint, setFormHint] = useState<string | null>(null);
  const [templateName, setTemplateName] = useState('');
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);
  const [templateSaveFeedback, setTemplateSaveFeedback] = useState<string | null>(null);
  const [templateSaveError, setTemplateSaveError] = useState<string | null>(null);

  useEffect(() => {
    const booking = bookingQuery.data;
    if (!isEditMode || booking === undefined || initializedBooking.current === booking.id) return;
    const grouped = bookingGroupQuery.data ?? [booking];
    setPetIds(grouped.map((item) => item.pet_id));
    setBookingType(booking.type);
    setCareLocation(booking.care_location);
    setTimeMode(booking.time_mode === 'flexible' ? 'flexible' : 'fixed');
    if (booking.start_at !== null) {
      setStartDate(formatDateInput(new Date(booking.start_at)));
      setStartTime(formatTimeInput(new Date(booking.start_at)));
    }
    if (booking.end_at !== null) {
      setEndDate(formatDateInput(new Date(booking.end_at)));
      setEndTime(formatTimeInput(new Date(booking.end_at)));
    }
    setCurrency(booking.currency);
    setPrice(
      booking.currency === 'KIEZ_HOURS'
        ? String(booking.price_kiez_hours)
        : (booking.price_eur_cents / 100).toFixed(2).replace('.', ',')
    );
    setMeetingAddress(booking.meeting_address ?? '');
    setCareNotes(booking.care_notes ?? '');
    setTrackingRadius(booking.tracking_radius_m ?? DEFAULT_TRACKING_RADIUS_M);
    setIsUrgent(booking.is_urgent);
    setSafetyConfirmed(true);
    initializedBooking.current = booking.id;
  }, [bookingGroupQuery.data, bookingQuery.data, isEditMode]);

  const pets = (petsQuery.data ?? []).filter((pet) => pet.is_active && !pet.is_deceased);
  const pending = createBooking.isPending || updateBooking.isPending;

  const handleDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (event.type === 'dismissed') {
      setDatePicker(null);
      return;
    }
    if (selectedDate !== undefined) {
      if (datePicker === 'start') setStartDate(formatDateInput(selectedDate));
      if (datePicker === 'end') setEndDate(formatDateInput(selectedDate));
    }
    setDatePicker(null);
  };

  /** Copies a saved template into the form; the care period stays untouched. */
  const applyTemplate = (template: BookingTemplate) => {
    setTemplateNotice(null);
    setTemplateSaveFeedback(null);
    setTemplateSaveError(null);
    const availablePetIds = template.pet_ids.filter((id) => pets.some((pet) => pet.id === id));
    if (availablePetIds.length === 0) {
      setTemplateNotice(
        'Die Tiere dieser Vorlage sind nicht mehr aktiv. Bitte wähle deine Tiere manuell.'
      );
      return;
    }
    setPetIds(availablePetIds);
    setBookingType(template.type);
    setCareLocation(template.care_location as CareLocation);
    setCurrency(template.currency);
    setPrice(templatePrice(template));
    setMeetingAddress(template.meeting_address ?? '');
    setCareNotes(template.care_notes ?? '');
    setIsUrgent(template.is_urgent);
    if ((TRACKING_RADIUS_OPTIONS as readonly number[]).includes(template.tracking_radius_m)) {
      setTrackingRadius(template.tracking_radius_m);
      setCustomRadius('');
    } else {
      setCustomRadius(String(template.tracking_radius_m / 1000).replace('.', ','));
    }
    setFormHint(null);
    setTemplateNotice(`Vorlage „${template.name}“ übernommen. Ergänze noch den Zeitraum.`);
  };

  /** Stores the current form values as a reusable template (no care period). */
  const saveCurrentAsTemplate = () => {
    setTemplateSaveFeedback(null);
    setTemplateSaveError(null);
    const nameError = validateBookingTemplateName(templateName);
    if (nameError !== null) {
      setTemplateSaveError(nameError);
      return;
    }
    if (petIds.length === 0) {
      setTemplateSaveError(
        'Bitte wähle mindestens ein Tier aus, bevor du eine Vorlage speicherst.'
      );
      return;
    }
    const normalizedPrice = price.trim().replace(',', '.');
    const priceValue = normalizedPrice === '' ? 0 : Number(normalizedPrice);
    if (!Number.isFinite(priceValue) || priceValue < 0) {
      setTemplateSaveError('Bitte gib einen gültigen Preis an.');
      return;
    }
    saveTemplate.mutate(
      {
        name: templateName,
        petIds,
        type: bookingType,
        careLocation,
        currency,
        priceEurCents:
          currency === 'EUR' || currency === 'PER_VISIT' ? Math.round(priceValue * 100) : 0,
        priceKiezHours: currency === 'KIEZ_HOURS' ? priceValue : 0,
        meetingAddress: meetingAddress.trim() || null,
        careNotes: careNotes.trim() || null,
        isUrgent,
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
    Alert.alert('Vorlage löschen', `„${template.name}“ wirklich löschen?`, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: () => {
          setTemplateNotice(null);
          deleteTemplate.mutate(template.id);
        },
      },
    ]);
  };

  const handleCreate = () => {
    if (petIds.length === 0) {
      setFormHint('Bitte wähle mindestens ein Tier aus.');
      return;
    }
    const compatibilityError = validateBookingPetCompatibility(
      bookingType,
      pets.filter((pet) => petIds.includes(pet.id)).map((pet) => pet.species)
    );
    if (compatibilityError !== null) {
      setFormHint(compatibilityError);
      return;
    }
    if (!safetyConfirmed) {
      setFormHint('Bitte bestätige die Hinweise zu Kennenlernen, Haftung und Versicherungsschutz.');
      return;
    }
    const customTrackingRadius =
      customRadius.trim() === '' ? null : parseTrackingRadiusKm(customRadius);
    if (
      !isEditMode &&
      bookingTypeHasSafetyZone(bookingType) &&
      customRadius.trim() !== '' &&
      customTrackingRadius === null
    ) {
      setFormHint('Bitte gib eine Sicherheitszone zwischen 100 m und 10 km an.');
      return;
    }
    const startAt =
      timeMode === 'fixed'
        ? parseGermanDateTime(startDate, startTime)
        : parseGermanDateTime(startDate, '00:00');
    const endAt =
      timeMode === 'fixed'
        ? parseGermanDateTime(endDate, endTime)
        : parseGermanDateTime(endDate, '23:59');
    if (timeMode === 'fixed') {
      if (startAt === null || endAt === null) {
        setFormHint('Bitte gib Start und Ende als TT.MM.JJJJ und HH:MM an.');
        return;
      }
      if (new Date(endAt).getTime() <= new Date(startAt).getTime()) {
        setFormHint('Das Ende muss nach dem Beginn liegen.');
        return;
      }
    } else if (startAt === null || endAt === null) {
      setFormHint('Bitte gib Von- und Bis-Datum als TT.MM.JJJJ an.');
      return;
    } else if (new Date(endAt).getTime() < new Date(startAt).getTime()) {
      setFormHint('Das Bis-Datum darf nicht vor dem Von-Datum liegen.');
      return;
    }
    const normalizedPrice = price.trim().replace(',', '.');
    const priceValue = normalizedPrice === '' ? 0 : Number(normalizedPrice);
    if (normalizedPrice !== '' && (!Number.isFinite(priceValue) || priceValue < 0)) {
      setFormHint('Bitte gib einen gültigen Preis an.');
      return;
    }
    if ((currency === 'EUR' || currency === 'PER_VISIT') && priceValue <= 0) {
      setFormHint(
        currency === 'PER_VISIT'
          ? 'Bitte gib einen Preis pro Besuch über 0 € an.'
          : 'Bitte gib einen Preis über 0 € an.'
      );
      return;
    }

    setFormHint(null);
    if (helper !== null) {
      if (timeMode === 'fixed' && startAt !== null && endAt !== null) {
        const covered = isBookingCoveredByAvailabilities(helper.slots, {
          startAt,
          endAt,
          type: bookingType,
        });
        if (!covered) {
          setFormHint(
            'Der gewählte Zeitraum liegt außerhalb der Verfügbarkeit dieses Helpers. Passe Zeit oder Leistung an – oder sende die Anfrage ohne Helper.'
          );
          return;
        }
      }

      const maxDistanceKm = maxDistanceForBookingType(helper.slots, bookingType);
      if (
        !isEditMode &&
        maxDistanceKm !== null &&
        helper.distance_km !== null &&
        Number(helper.distance_km) > maxDistanceKm
      ) {
        setFormHint(
          'Der Helfer bietet diese Betreuungsart nicht in deiner Entfernung an. Wähle einen anderen Helfer oder sende die Anfrage ohne Helper.'
        );
        return;
      }
    }
    if (isEditMode && bookingId !== null) {
      updateBooking.mutate(
        {
          bookingId,
          type: bookingType,
          timeMode,
          startAt,
          endAt,
          meetingAddress: meetingAddress.trim() === '' ? null : meetingAddress.trim(),
          currency,
          priceEurCents:
            currency === 'EUR' || currency === 'PER_VISIT' ? Math.round(priceValue * 100) : 0,
          priceKiezHours: currency === 'KIEZ_HOURS' ? priceValue : 0,
          isUrgent,
          careNotes: careNotes.trim() || null,
          careLocation,
        },
        {
          onSuccess: () => router.replace({ pathname: '/booking/[id]', params: { id: bookingId } }),
        }
      );
      return;
    }

    createBooking.mutate(
      {
        type: bookingType,
        petIds,
        timeMode,
        startAt,
        endAt,
        meetingAddress: meetingAddress.trim() === '' ? null : meetingAddress.trim(),
        currency,
        priceEur: currency === 'EUR' || currency === 'PER_VISIT' ? priceValue : undefined,
        priceKiezHours: currency === 'KIEZ_HOURS' ? priceValue : undefined,
        helperId: helper?.helper_id ?? undefined,
        isUrgent,
        careNotes: careNotes.trim() || null,
        careLocation,
        trackingRadiusM: bookingTypeHasSafetyZone(bookingType)
          ? (customTrackingRadius ?? trackingRadius)
          : undefined,
      },
      {
        onSuccess: (booking) => {
          router.replace({ pathname: '/booking/[id]', params: { id: booking.id } });
        },
      }
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.surface }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={[styles.title, { color: c.onSurface }]}>
          {isEditMode ? 'Betreuungsanfrage bearbeiten' : 'Neue Betreuung buchen'}
        </Text>
        <Text style={[styles.subtitle, { color: c.onSurfaceVariant }]}>
          {isEditMode
            ? 'Ändere die Anfrage, solange noch kein Helper zugesagt hat.'
            : 'Erstelle eine Betreuungsanfrage für eines oder mehrere deiner Tiere. Wähle einen Helper direkt aus oder veröffentliche die Anfrage offen für verifizierte Helper.'}
        </Text>

        {isEditMode && bookingQuery.isPending ? (
          <LoadingView label="Anfrage wird geladen …" />
        ) : null}

        {!isEditMode && preselectedHelperId !== null ? (
          <Card>
            <SectionTitle>Ausgewählte:r Helper</SectionTitle>
            {helperQuery.isPending ? (
              <LoadingView label="Helper wird geladen …" />
            ) : helperQuery.isError ? (
              <ErrorBox
                message={`Helper konnte nicht geladen werden: ${helperQuery.error.message}`}
                onRetry={() => {
                  void helperQuery.refetch();
                }}
              />
            ) : helper !== null ? (
              <>
                <Text style={[styles.helperName, { color: c.onSurface }]}>
                  {helper.display_name} ·{' '}
                  {Number(helper.rating) > 0
                    ? `${Number(helper.rating).toFixed(1)} / 5`
                    : 'Noch keine Bewertung'}
                </Text>
                <Text style={[styles.helperMeta, { color: c.onSurfaceVariant }]}>
                  Der Termin wird gegen die Verfügbarkeit geprüft. Ohne Abdeckung wird die Anfrage
                  blockiert.
                </Text>
              </>
            ) : null}
          </Card>
        ) : null}

        {!isEditMode && (templatesQuery.data ?? []).length > 0 ? (
          <Card>
            <SectionTitle>Aus Vorlage übernehmen</SectionTitle>
            <Text style={[styles.helperMeta, { color: c.onSurfaceVariant }]}>
              Übernimm Tiere, Leistung, Vergütung und Hinweise einer gespeicherten Vorlage. Den
              Zeitraum wählst du danach neu.
            </Text>
            <View style={styles.templateList}>
              {(templatesQuery.data ?? []).map((template) => (
                <View
                  key={template.id}
                  style={[styles.templateRow, { backgroundColor: c.surfaceContainerHigh }]}
                >
                  <Pressable
                    accessibilityLabel={`Vorlage ${template.name} übernehmen`}
                    accessibilityRole="button"
                    disabled={pending}
                    onPress={() => applyTemplate(template)}
                    style={styles.templateSelect}
                  >
                    <Text style={[styles.templateName, { color: c.onSurface }]}>
                      {template.name}
                    </Text>
                    <Text style={[styles.templateMeta, { color: c.onSurfaceVariant }]}>
                      {templateSummary(
                        template,
                        template.pet_ids.map(
                          (petId) => pets.find((pet) => pet.id === petId)?.name ?? 'Tier'
                        )
                      )}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityLabel={`Vorlage ${template.name} löschen`}
                    accessibilityRole="button"
                    disabled={deleteTemplate.isPending}
                    onPress={() => removeTemplate(template)}
                    style={styles.templateDelete}
                  >
                    <Text style={[styles.templateDeleteText, { color: c.onSurfaceVariant }]}>
                      ✕
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
            {templateNotice !== null ? (
              <Text style={[styles.hint, { color: c.secondary }]}>{templateNotice}</Text>
            ) : null}
            {deleteTemplate.isError ? (
              <Text style={[styles.hint, { color: c.error }]}>
                Vorlage konnte nicht gelöscht werden: {deleteTemplate.error.message}
              </Text>
            ) : null}
          </Card>
        ) : null}

        {petsQuery.isPending ? (
          <LoadingView label="Tiere werden geladen …" />
        ) : petsQuery.isError ? (
          <ErrorBox
            message={`Tiere konnten nicht geladen werden: ${petsQuery.error.message}`}
            onRetry={() => {
              void petsQuery.refetch();
            }}
          />
        ) : (
          <Card>
            <SectionTitle>Tiere</SectionTitle>
            {pets.length === 0 ? (
              <EmptyText>
                Du hast noch kein aktives Tier. Lege zuerst unter „Tiere“ ein Tier an.
              </EmptyText>
            ) : (
              <View style={styles.selectionList}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: pets.length > 0 && petIds.length === pets.length }}
                  disabled={pending || isEditMode}
                  onPress={() => {
                    setPetIds((selected) =>
                      selected.length === pets.length ? [] : pets.map((pet) => pet.id)
                    );
                  }}
                  style={styles.selectionRow}
                >
                  <Text
                    style={[
                      styles.checkbox,
                      { color: petIds.length === pets.length ? c.primary : c.outline },
                    ]}
                  >
                    {petIds.length === pets.length ? '☑' : '☐'}
                  </Text>
                  <Text style={[styles.selectionText, { color: c.onSurface }]}>
                    Alle Tiere auswählen
                  </Text>
                </Pressable>
                {pets.map((pet) => {
                  const selected = petIds.includes(pet.id);
                  return (
                    <Pressable
                      key={pet.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      disabled={pending || isEditMode}
                      onPress={() => {
                        setPetIds((current) =>
                          selected ? current.filter((id) => id !== pet.id) : [...current, pet.id]
                        );
                      }}
                      style={[
                        styles.selectionRow,
                        {
                          opacity: pending ? 0.6 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.checkbox, { color: selected ? c.primary : c.outline }]}>
                        {selected ? '☑' : '☐'}
                      </Text>
                      <Text style={[styles.selectionText, { color: c.onSurface }]}>{pet.name}</Text>
                    </Pressable>
                  );
                })}
                <Text style={[styles.helperMeta, { color: c.onSurfaceVariant }]}>
                  Mehrere Tiere werden beim Helper als ein Antrag angezeigt.
                </Text>
              </View>
            )}
          </Card>
        )}

        <Card>
          <SectionTitle>Leistung</SectionTitle>
          <View style={styles.chipRow}>
            {BOOKING_TYPES.filter(
              (type) =>
                type !== 'ride' ||
                (petIds.length > 0 &&
                  pets
                    .filter((pet) => petIds.includes(pet.id))
                    .every((pet) => pet.species === 'horse'))
            ).map((type) => {
              const selected = type === bookingType;
              return (
                <Pressable
                  key={type}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  disabled={pending}
                  onPress={() => {
                    setBookingType(type);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected ? c.primary : c.surfaceContainerHigh,
                      opacity: pending ? 0.6 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: selected ? c.onPrimary : c.onSurface }]}>
                    {bookingTypeLabels[type]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {bookingType === 'walk' &&
          petIds.length > 0 &&
          validateBookingPetCompatibility(
            bookingType,
            pets.filter((pet) => petIds.includes(pet.id)).map((pet) => pet.species)
          ) !== null ? (
            <Text style={[styles.helperMeta, { color: c.error }]}>
              Gassirunden sind nur für Hunde möglich. Wähle für andere Tiere Fütterung oder
              Betreuung.
            </Text>
          ) : null}
          {bookingType === 'vacation' || bookingType === 'daycare' ? (
            <>
              <Text style={[styles.label, { color: c.onSurface }]}>Betreuungsort</Text>
              <Text style={[styles.helperMeta, { color: c.onSurfaceVariant }]}>
                Wähle, ob dein Tier bei dir besucht wird oder während deiner Abwesenheit beim Helper
                wohnt.
              </Text>
              <View style={styles.chipRow}>
                {(
                  [
                    ['at_owner_home', 'Bei mir zu Hause (Besuche)'],
                    ['at_owner_home_live_in', 'Bei mir zu Hause – Helper zieht vorübergehend ein'],
                    ['at_helper_home', 'Beim Helper zu Hause'],
                  ] as const
                ).map(([value, label]) => {
                  const selected = careLocation === value;
                  return (
                    <Pressable
                      key={value}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      disabled={pending}
                      onPress={() => setCareLocation(value)}
                      style={[
                        styles.chip,
                        { backgroundColor: selected ? c.primary : c.surfaceContainerHigh },
                      ]}
                    >
                      <Text
                        style={[styles.chipText, { color: selected ? c.onPrimary : c.onSurface }]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
        </Card>

        <Card>
          <SectionTitle>Zeitraum</SectionTitle>
          <Text style={[styles.helperMeta, { color: c.onSurfaceVariant }]}>
            Wähle feste Uhrzeiten oder lass nur die Uhrzeit individuell/variabel abstimmen – der
            Datumsbereich bleibt in beiden Fällen bestehen.
          </Text>
          <View style={[styles.chipRow, styles.chipRowSpaced]}>
            {(['fixed', 'flexible'] as const).map((mode) => {
              const selected = timeMode === mode;
              return (
                <Pressable
                  key={mode}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  disabled={pending}
                  onPress={() => setTimeMode(mode)}
                  style={[
                    styles.chip,
                    { backgroundColor: selected ? c.primary : c.surfaceContainerHigh },
                  ]}
                >
                  <Text style={[styles.chipText, { color: selected ? c.onPrimary : c.onSurface }]}>
                    {BOOKING_TIME_MODE_LABELS[mode]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.twoColumns}>
            <View style={styles.column}>
              <Text style={[styles.label, { color: c.onSurface }]}>
                {timeMode === 'fixed' ? 'Start-Datum' : 'Datum von'}
              </Text>
              <Pressable
                accessibilityLabel="Start-Datum auswählen"
                accessibilityRole="button"
                disabled={pending}
                onPress={() => setDatePicker(datePicker === 'start' ? null : 'start')}
                style={[
                  styles.input,
                  styles.centeredField,
                  {
                    backgroundColor: c.surfaceContainerLow,
                    borderColor: c.outlineVariant,
                  },
                ]}
              >
                <Text
                  style={[styles.dateInputText, { color: startDate ? c.onSurface : c.outline }]}
                >
                  {startDate || 'TT.MM.JJJJ'}
                </Text>
              </Pressable>
              {datePicker === 'start' ? (
                <DateTimePicker
                  value={dateFromInput(startDate)}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'inline' : 'default'}
                  locale="de-DE"
                  onChange={handleDateChange}
                />
              ) : null}
            </View>
            {timeMode === 'fixed' ? (
              <View style={styles.column}>
                <Text style={[styles.label, { color: c.onSurface }]}>Uhrzeit</Text>
                <TextInput
                  accessibilityLabel="Start-Uhrzeit"
                  accessibilityHint="Format Stunde und Minute, zum Beispiel 09:30"
                  editable={!pending}
                  keyboardType="number-pad"
                  maxLength={5}
                  onBlur={() => setStartTime((current) => completeTimeEntry(current))}
                  onChangeText={(text) => setStartTime(formatTimeEntry(text))}
                  placeholder="HH:MM"
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.input,
                    styles.centeredText,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={startTime}
                />
              </View>
            ) : null}
          </View>
          <View style={styles.twoColumns}>
            <View style={styles.column}>
              <Text style={[styles.label, { color: c.onSurface }]}>
                {timeMode === 'fixed' ? 'End-Datum' : 'Datum bis'}
              </Text>
              <Pressable
                accessibilityLabel="End-Datum auswählen"
                accessibilityRole="button"
                disabled={pending}
                onPress={() => setDatePicker(datePicker === 'end' ? null : 'end')}
                style={[
                  styles.input,
                  styles.centeredField,
                  {
                    backgroundColor: c.surfaceContainerLow,
                    borderColor: c.outlineVariant,
                  },
                ]}
              >
                <Text style={[styles.dateInputText, { color: endDate ? c.onSurface : c.outline }]}>
                  {endDate || 'TT.MM.JJJJ'}
                </Text>
              </Pressable>
              {datePicker === 'end' ? (
                <DateTimePicker
                  value={dateFromInput(endDate)}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'inline' : 'default'}
                  locale="de-DE"
                  onChange={handleDateChange}
                />
              ) : null}
            </View>
            {timeMode === 'fixed' ? (
              <View style={styles.column}>
                <Text style={[styles.label, { color: c.onSurface }]}>Uhrzeit</Text>
                <TextInput
                  accessibilityLabel="End-Uhrzeit"
                  accessibilityHint="Format Stunde und Minute, zum Beispiel 17:00"
                  editable={!pending}
                  keyboardType="number-pad"
                  maxLength={5}
                  onBlur={() => setEndTime((current) => completeTimeEntry(current))}
                  onChangeText={(text) => setEndTime(formatTimeEntry(text))}
                  placeholder="HH:MM"
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.input,
                    styles.centeredText,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={endTime}
                />
              </View>
            ) : null}
          </View>
          {timeMode === 'flexible' ? (
            <View style={[styles.flexNotice, { backgroundColor: c.surfaceContainerHigh }]}>
              <Text style={[styles.noticeText, { color: c.onSurfaceVariant }]}>
                Die genaue Uhrzeit stimmt ihr nach der Zusage gemeinsam im Chat ab. Die Anfrage
                bleibt bis zum Bis-Datum sichtbar.
              </Text>
            </View>
          ) : null}
        </Card>

        <Card>
          <SectionTitle>Vergütung</SectionTitle>
          <View style={styles.chipRow}>
            {CURRENCIES.map((option) => {
              const selected = option.value === currency;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  disabled={pending}
                  onPress={() => {
                    setCurrency(option.value);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected ? c.primary : c.surfaceContainerHigh,
                      opacity: pending ? 0.6 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: selected ? c.onPrimary : c.onSurface }]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.label, { color: c.onSurface }]}>
            {currency === 'EUR'
              ? 'Preis in €'
              : currency === 'PER_VISIT'
                ? 'Preis pro Besuch in €'
                : 'Stunden als Richtwert (0 = Gefallen ohne Abrechnung)'}
          </Text>
          <TextInput
            accessibilityLabel={currency === 'KIEZ_HOURS' ? 'Anzahl Stunden' : 'Preis in Euro'}
            editable={!pending}
            keyboardType="decimal-pad"
            onChangeText={setPrice}
            onSubmitEditing={handleCreate}
            placeholder={currency === 'KIEZ_HOURS' ? 'z. B. 2' : 'z. B. 12,50'}
            placeholderTextColor={c.placeholder}
            returnKeyType="go"
            style={[
              styles.input,
              {
                backgroundColor: c.surfaceContainerLow,
                borderColor: c.outlineVariant,
                color: c.onSurface,
              },
            ]}
            value={price}
          />
          <View style={[styles.flexNotice, { backgroundColor: c.surfaceContainerHigh }]}>
            <Text style={[styles.noticeText, { color: c.onSurfaceVariant }]}>
              {compensationHint(currency)}
            </Text>
          </View>
        </Card>

        <Card>
          <SectionTitle>Treffpunkt (optional)</SectionTitle>
          <TextInput
            accessibilityLabel="Treffpunkt, optional"
            editable={!pending}
            onChangeText={setMeetingAddress}
            placeholder="Adresse oder Treffpunkt"
            placeholderTextColor={c.placeholder}
            style={[
              styles.input,
              {
                backgroundColor: c.surfaceContainerLow,
                borderColor: c.outlineVariant,
                color: c.onSurface,
              },
            ]}
            value={meetingAddress}
          />
          <Text style={[styles.label, { color: c.onSurface }]}>Bedürfnisse und Hinweise</Text>
          <TextInput
            accessibilityLabel="Bedürfnisse und Hinweise"
            editable={!pending}
            multiline
            onChangeText={setCareNotes}
            placeholder="z. B. Medikamente, Verträglichkeit, Fütterung"
            placeholderTextColor={c.placeholder}
            style={[
              styles.input,
              styles.multiline,
              {
                backgroundColor: c.surfaceContainerLow,
                borderColor: c.outlineVariant,
                color: c.onSurface,
              },
            ]}
            value={careNotes}
          />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isUrgent }}
            disabled={pending}
            onPress={() => setIsUrgent((value) => !value)}
            style={styles.noticeRow}
          >
            <Text style={[styles.checkbox, { color: isUrgent ? c.primary : c.outline }]}>
              {isUrgent ? '☑' : '☐'}
            </Text>
            <Text style={[styles.noticeText, { color: c.onSurface }]}>
              Dringender Betreuungsfall (nur bei tatsächlichem Zeitdruck)
            </Text>
          </Pressable>
        </Card>

        {!isEditMode && bookingTypeHasSafetyZone(bookingType) ? (
          <Card>
            <SectionTitle>Sicherheitszone</SectionTitle>
            <Text style={[styles.helperMeta, { color: c.onSurfaceVariant }]}>
              Beim Live-Tracking meldet die App der Helferin oder dem Helfer, wenn sie oder er sich
              weiter als diese Entfernung vom Startpunkt entfernt.
            </Text>
            <View style={[styles.chipRow, styles.chipRowSpaced]}>
              {TRACKING_RADIUS_OPTIONS.map((option) => {
                const selected = customRadius.trim() === '' && option === trackingRadius;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    disabled={pending}
                    onPress={() => {
                      setTrackingRadius(option);
                      setCustomRadius('');
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? c.primary : c.surfaceContainerHigh,
                        opacity: pending ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.chipText, { color: selected ? c.onPrimary : c.onSurface }]}
                    >
                      {formatTrackingRadius(option)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[styles.label, { color: c.onSurface }]}>Eigene Weite (km)</Text>
            <TextInput
              accessibilityLabel="Eigene Weite der Sicherheitszone in Kilometern"
              editable={!pending}
              keyboardType="decimal-pad"
              maxLength={5}
              onChangeText={setCustomRadius}
              placeholder="z. B. 3,5"
              placeholderTextColor={c.placeholder}
              style={[
                styles.input,
                styles.centeredText,
                {
                  backgroundColor: c.surfaceContainerLow,
                  borderColor: c.outlineVariant,
                  color: c.onSurface,
                },
              ]}
              value={customRadius}
            />
            <Text style={[styles.hint, { color: c.onSurfaceVariant }]}>
              {customRadius.trim() === ''
                ? `Ausgewählt: ${formatTrackingRadius(trackingRadius)} (100 m bis 10 km möglich).`
                : parseTrackingRadiusKm(customRadius) !== null
                  ? `Sicherheitszone: ${formatTrackingRadius(parseTrackingRadiusKm(customRadius) ?? trackingRadius)}.`
                  : 'Bitte einen Wert zwischen 0,1 und 10 km eingeben.'}
            </Text>
          </Card>
        ) : null}

        <Card>
          <SectionTitle>Sicherheit vor dem ersten Sitten</SectionTitle>
          <Text style={[styles.helperMeta, { color: c.onSurfaceVariant }]}>
            Vereinbare vor der ersten Betreuung ein persönliches Probetreffen, teile private
            Kontaktdaten erst im geschützten Chat und prüfe deinen eigenen Versicherungsschutz –
            insbesondere bei Fremdhütung.
          </Text>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: safetyConfirmed }}
            onPress={() => setSafetyConfirmed((value) => !value)}
            style={styles.noticeRow}
          >
            <Text style={[styles.checkbox, { color: safetyConfirmed ? c.primary : c.outline }]}>
              {safetyConfirmed ? '☑' : '☐'}
            </Text>
            <Text style={[styles.noticeText, { color: c.onSurface }]}>
              Ich habe die Hinweise gelesen und akzeptiere die Nutzungsbedingungen.
            </Text>
          </Pressable>
        </Card>

        {!isEditMode ? (
          <Card>
            <SectionTitle>Als Vorlage speichern</SectionTitle>
            <Text style={[styles.helperMeta, { color: c.onSurfaceVariant }]}>
              Speichere deine Eingaben unter einem Namen, um sie bei der nächsten Anfrage mit einem
              Klick zu übernehmen. Der Zeitraum wird nicht gespeichert.
            </Text>
            <Text style={[styles.label, { color: c.onSurface }]}>Name der Vorlage</Text>
            <TextInput
              accessibilityLabel="Name der Vorlage"
              editable={!saveTemplate.isPending}
              maxLength={60}
              onChangeText={setTemplateName}
              placeholder="z. B. Gassi am Nachmittag"
              placeholderTextColor={c.placeholder}
              style={[
                styles.input,
                {
                  backgroundColor: c.surfaceContainerLow,
                  borderColor: c.outlineVariant,
                  color: c.onSurface,
                },
              ]}
              value={templateName}
            />
            <Text style={[styles.templateMeta, { color: c.onSurfaceVariant }]}>
              Ein bereits verwendeter Name aktualisiert die vorhandene Vorlage.
            </Text>
            <View style={styles.templateSaveButton}>
              <ActionButton
                title="Vorlage speichern"
                variant="secondary"
                pending={saveTemplate.isPending}
                onPress={saveCurrentAsTemplate}
              />
            </View>
            {templateSaveFeedback !== null ? (
              <Text style={[styles.hint, { color: c.secondary }]}>{templateSaveFeedback}</Text>
            ) : null}
            {templateSaveError !== null || saveTemplate.isError ? (
              <Text style={[styles.hint, { color: c.error }]}>
                {templateSaveError ?? saveTemplate.error?.message}
              </Text>
            ) : null}
          </Card>
        ) : null}

        {formHint !== null ? (
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[styles.hint, { color: c.warningText }]}
          >
            {formHint}
          </Text>
        ) : null}
        {createBooking.isError || updateBooking.isError ? (
          <ErrorBox
            message={`${isEditMode ? 'Anfrage konnte nicht gespeichert werden' : 'Anfrage konnte nicht erstellt werden'}: ${(updateBooking.error ?? createBooking.error)?.message}`}
          />
        ) : null}
        <ActionButton
          title={isEditMode ? 'Änderungen speichern' : 'Anfrage erstellen'}
          pending={pending}
          onPress={handleCreate}
        />
        <ActionButton
          title="Abbrechen"
          variant="secondary"
          disabled={pending}
          onPress={() => {
            router.back();
          }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  title: { fontFamily: appFonts.extrabold, fontSize: 28, lineHeight: 36, marginBottom: 4 },
  subtitle: { fontFamily: appFonts.regular, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  helperName: { fontFamily: appFonts.extrabold, fontSize: 16, lineHeight: 22 },
  helperMeta: { fontFamily: appFonts.regular, fontSize: 13, lineHeight: 20, marginTop: 4 },
  label: {
    fontFamily: appFonts.bold,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: appFonts.regular,
    fontSize: 15,
  },
  dateInputText: {
    fontFamily: appFonts.regular,
    fontSize: 15,
    lineHeight: 20,
    paddingTop: 1,
    textAlign: 'center',
  },
  /** Centers the value inside a field that behaves like a button (date picker). */
  centeredField: { justifyContent: 'center' },
  centeredText: { textAlign: 'center' },
  multiline: { minHeight: 96, paddingTop: 14, textAlignVertical: 'top' },
  noticeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 12 },
  checkbox: { fontSize: 22, lineHeight: 24 },
  noticeText: { flex: 1, fontFamily: appFonts.regular, fontSize: 13, lineHeight: 20 },
  hint: { fontFamily: appFonts.regular, fontSize: 13, lineHeight: 20, marginTop: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chipRowSpaced: { marginTop: 12 },
  chip: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10 },
  chipText: { fontFamily: appFonts.bold, fontSize: 13, lineHeight: 18 },
  selectionList: { gap: 4, marginTop: 4 },
  selectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingVertical: 6,
  },
  selectionText: { fontFamily: appFonts.semibold, fontSize: 14, lineHeight: 20 },
  templateList: { gap: 8, marginTop: 12 },
  templateRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 16 },
  templateSelect: { flex: 1, paddingHorizontal: 14, paddingVertical: 10 },
  templateName: { fontFamily: appFonts.bold, fontSize: 14, lineHeight: 20 },
  templateMeta: { fontFamily: appFonts.regular, fontSize: 12, lineHeight: 18, marginTop: 2 },
  templateDelete: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  templateDeleteText: { fontSize: 16, lineHeight: 20 },
  templateSaveButton: { marginTop: 12 },
  twoColumns: { flexDirection: 'row', gap: 12 },
  column: { flex: 1 },
  flexNotice: { borderRadius: 16, padding: 14, marginTop: 12 },
});
