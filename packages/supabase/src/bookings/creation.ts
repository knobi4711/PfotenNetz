import type { SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_TRACKING_RADIUS_M,
  MAX_TRACKING_RADIUS_M,
  MIN_TRACKING_RADIUS_M,
} from '@pfotennetz/shared';
import type { BookingTimeMode } from '@pfotennetz/shared';
import type { Database } from '../types/database';
import type { Booking } from './queries';

export {
  DEFAULT_TRACKING_RADIUS_M,
  FLEXIBLE_BOOKING_TIME_LABEL,
  BOOKING_TIME_MODES,
  BOOKING_TIME_MODE_LABELS,
  MAX_TRACKING_RADIUS_M,
  MIN_TRACKING_RADIUS_M,
  TRACKING_RADIUS_OPTIONS,
} from '@pfotennetz/shared';
export type { BookingTimeMode } from '@pfotennetz/shared';

export type BookingType = Database['public']['Enums']['booking_type'];
export type BookingCurrency = Database['public']['Enums']['currency'];
export type CareLocation = Database['public']['Tables']['bookings']['Row']['care_location'];

export const BOOKING_TYPES: BookingType[] = [
  'walk',
  'feeding',
  'play',
  'vacation',
  'daycare',
  'ride',
];

/** Short German label for a safety-zone radius, e.g. `500 m`, `2 km` or `1,5 km`. */
export function formatTrackingRadius(meters: number): string {
  if (meters < 1000) return `${meters} m`;
  const kilometers = meters / 1000;
  const text = Number.isInteger(kilometers)
    ? String(kilometers)
    : kilometers.toFixed(1).replace('.', ',');
  return `${text} km`;
}

/**
 * Parses a free-form radius in kilometers (`"3,5"` or `"3.5"`).
 * Returns the rounded value in meters or `null` when it is out of range.
 */
export function parseTrackingRadiusKm(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (normalized === '') return null;
  const kilometers = Number(normalized);
  if (!Number.isFinite(kilometers)) return null;
  const meters = Math.round(kilometers * 1000);
  if (meters < MIN_TRACKING_RADIUS_M || meters > MAX_TRACKING_RADIUS_M) return null;
  return meters;
}

export function validateBookingPetCompatibility(
  type: BookingType,
  species: readonly string[]
): string | null {
  if (type === 'walk' && species.some((value) => value !== 'dog')) {
    return 'Gassirunden sind nur für Hunde möglich. Wähle für andere Tiere Fütterung oder Betreuung.';
  }
  if (type === 'ride' && species.some((value) => value !== 'horse')) {
    return 'Ausreiten ist nur mit Pferden möglich.';
  }
  return null;
}

export interface CreateBookingInput {
  type: BookingType;
  /** One or more active pets. Several pets are stored as one grouped request. */
  petIds: string[];
  /**
   * `fixed` (default) uses exact start/end times; `flexible` only fixes the
   * date range and leaves the time of day to be agreed in the chat.
   */
  timeMode?: BookingTimeMode | undefined;
  /**
   * ISO-8601 timestamps, end must be after start. Always required: fixed
   * requests carry the exact times, flexible requests the day boundaries.
   */
  startAt?: string | null | undefined;
  endAt?: string | null | undefined;
  meetingAddress?: string | null | undefined;
  currency: BookingCurrency;
  /** Euros as decimal (e.g. 12.5); only used when currency is EUR. */
  priceEur?: number | undefined;
  /** Kiez-Hours as decimal; only used when currency is KIEZ_HOURS. */
  priceKiezHours?: number | undefined;
  /** Optional pre-selected helper from the map search (must differ from seeker). */
  helperId?: string | null | undefined;
  /** Marks a genuine time-critical care request for nearby push notifications. */
  isUrgent?: boolean | undefined;
  /** Care instructions and needs shared with the selected helper. */
  careNotes?: string | null | undefined;
  /** Where longer-term care takes place: owner's home or helper's home. */
  careLocation?: CareLocation | undefined;
  /**
   * Radius of the local safety zone in meters (default 500). The helper's app
   * alerts when the tracking device leaves this radius.
   */
  trackingRadiusM?: number | undefined;
}

async function requireUserId(client: SupabaseClient<Database>): Promise<string> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (user === null) throw new Error('Not authenticated');
  return user.id;
}

/** Generates a unique, human-readable booking number (uniqueness enforced by DB). */
export function generateBookingNumber(now: Date = new Date(), randomPart?: string): string {
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const random =
    randomPart ??
    Math.floor(Math.random() * 36 ** 4)
      .toString(36)
      .toUpperCase()
      .padStart(4, '0');
  return `BK-${date}-${random}`;
}

export function validateCreateBooking(input: CreateBookingInput): string | null {
  const petIds = [...new Set(input.petIds)];
  if (petIds.length === 0) return 'Bitte wähle mindestens ein Tier aus.';
  if ((input.timeMode ?? 'fixed') === 'flexible') {
    const start = input.startAt == null ? Number.NaN : new Date(input.startAt).getTime();
    const end = input.endAt == null ? Number.NaN : new Date(input.endAt).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      return 'Bitte wähle einen gültigen Datumsbereich.';
    }
    if (end <= start) {
      return 'Das Bis-Datum darf nicht vor dem Von-Datum liegen.';
    }
  } else {
    const start = input.startAt == null ? Number.NaN : new Date(input.startAt).getTime();
    const end = input.endAt == null ? Number.NaN : new Date(input.endAt).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      return 'Bitte gib gültige Start- und Endzeiten an.';
    }
    if (end <= start) {
      return 'Das Ende muss nach dem Beginn liegen.';
    }
  }
  if (input.currency === 'EUR' || input.currency === 'PER_VISIT') {
    if (input.priceEur === undefined || !Number.isFinite(input.priceEur) || input.priceEur <= 0) {
      return 'Bitte gib einen Preis über 0 € an.';
    }
  } else if (
    input.priceKiezHours !== undefined &&
    (!Number.isFinite(input.priceKiezHours) || input.priceKiezHours < 0)
  ) {
    return 'Bitte gib gültige Nachbarschafts-Stunden an.';
  }
  if (input.meetingAddress !== undefined && input.meetingAddress !== null) {
    const address = input.meetingAddress.trim();
    if (address.length > 0 && address.length < 5) {
      return 'Der Treffpunkt muss mindestens 5 Zeichen lang sein.';
    }
  }
  if (input.careNotes !== undefined && input.careNotes !== null && input.careNotes.length > 2000) {
    return 'Die Betreuungsnotiz darf höchstens 2.000 Zeichen enthalten.';
  }
  if (input.trackingRadiusM !== undefined) {
    if (
      !Number.isFinite(input.trackingRadiusM) ||
      input.trackingRadiusM < MIN_TRACKING_RADIUS_M ||
      input.trackingRadiusM > MAX_TRACKING_RADIUS_M
    ) {
      return `Die Sicherheitszone muss zwischen ${formatTrackingRadius(MIN_TRACKING_RADIUS_M)} und ${formatTrackingRadius(MAX_TRACKING_RADIUS_M)} liegen.`;
    }
  }
  return null;
}

/**
 * Creates a booking as the seeker (status 'requested', optional helper assigned).
 * The pet must be an active pet owned by the caller; the server re-validates
 * ownership, time range and initial status via trigger.
 */
export async function createBooking(
  client: SupabaseClient<Database>,
  input: CreateBookingInput
): Promise<Booking> {
  const validationError = validateCreateBooking(input);
  if (validationError !== null) throw new Error(validationError);

  const seekerId = await requireUserId(client);

  if (input.helperId !== undefined && input.helperId !== null && input.helperId === seekerId) {
    throw new Error('Du kannst dich nicht selbst als Helper auswählen.');
  }

  if (input.helperId !== undefined && input.helperId !== null) {
    const { data: blocked, error: blockError } = await client.rpc('is_blocked_between', {
      p_user_a: seekerId,
      p_user_b: input.helperId,
    });
    if (blockError) throw blockError;
    if (blocked) {
      throw new Error('Für diese Person sind derzeit keine neuen Betreuungen möglich.');
    }
  }

  const petIds = [...new Set(input.petIds)];
  let pets: Array<{
    id: string;
    owner_id: string;
    is_active: boolean;
    is_deceased: boolean;
    species: string;
  }> = [];

  if (petIds.length === 1) {
    const petId = petIds[0];
    if (petId === undefined) throw new Error('Bitte wähle mindestens ein Tier aus.');
    const { data: pet, error: petError } = await client
      .from('pets')
      .select('id,owner_id,is_active,is_deceased,species')
      .eq('id', petId)
      .maybeSingle();
    if (petError) throw petError;
    if (pet !== null) pets = [pet];
  } else {
    const { data: selectedPets, error: petError } = await client
      .from('pets')
      .select('id,owner_id,is_active,is_deceased,species')
      .in('id', petIds);
    if (petError) throw petError;
    pets = selectedPets ?? [];
  }

  if (pets.length !== petIds.length)
    throw new Error('Mindestens eines der Tiere wurde nicht gefunden.');
  for (const pet of pets) {
    if (pet.owner_id !== seekerId) throw new Error('Das Tier gehört nicht zu deinem Konto.');
    if (pet.is_deceased === true)
      throw new Error('Für verstorbene Tiere sind keine neuen Aufträge möglich.');
    if (pet.is_active !== true) throw new Error('Mindestens eines der Tiere ist pausiert.');
  }
  const compatibilityError = validateBookingPetCompatibility(
    input.type,
    pets.map((pet) => pet.species)
  );
  if (compatibilityError !== null) throw new Error(compatibilityError);

  const { data: privateAddress, error: addressError } = await client
    .from('private_profile_addresses')
    .select('profile_id')
    .eq('profile_id', seekerId)
    .maybeSingle();
  if (addressError) throw addressError;
  if (privateAddress === null) {
    throw new Error('Bitte hinterlege zuerst deine private Wohnadresse im Profil.');
  }

  const address = input.meetingAddress?.trim();
  const bookingGroupId = petIds.length > 1 ? generateBookingGroupId() : null;
  const timeMode: BookingTimeMode = input.timeMode ?? 'fixed';
  const priceEurCents =
    input.currency === 'EUR' || input.currency === 'PER_VISIT'
      ? Math.round((input.priceEur ?? 0) * 100)
      : 0;
  const priceKiezHours = input.currency === 'KIEZ_HOURS' ? (input.priceKiezHours ?? 0) : 0;
  const common = {
    type: input.type,
    seeker_id: seekerId,
    helper_id: input.helperId ?? null,
    time_mode: timeMode,
    start_at: input.startAt ?? null,
    end_at: input.endAt ?? null,
    meeting_address: address !== undefined && address !== '' ? address : null,
    currency: input.currency,
    is_urgent: input.isUrgent ?? false,
    care_notes: input.careNotes?.trim() || null,
    ...(input.careLocation !== undefined ? { care_location: input.careLocation } : {}),
  };
  const rows = petIds.map((petId, index) => ({
    ...common,
    booking_number: generateBookingNumber(
      new Date(),
      `${index.toString(36)}${Math.floor(Math.random() * 36 ** 3)
        .toString(36)
        .toUpperCase()
        .padStart(3, '0')}`
    ),
    pet_id: petId,
    booking_group_id: bookingGroupId,
    booking_group_position: index,
    // The amount describes the complete grouped request. The server settles
    // only position zero, so it is not charged once per animal.
    price_eur_cents: priceEurCents,
    price_kiez_hours: priceKiezHours,
    tracking_radius_m: Math.round(input.trackingRadiusM ?? DEFAULT_TRACKING_RADIUS_M),
  }));

  if (rows.length === 1) {
    const firstRow = rows[0];
    if (firstRow === undefined) throw new Error('Die Anfrage konnte nicht erstellt werden.');
    const { data, error } = await client.from('bookings').insert(firstRow).select('*').single();
    if (error) throw error;
    return data;
  }

  const { data, error } = await client.from('bookings').insert(rows).select('*');
  if (error) throw error;
  if (data === null || data.length === 0)
    throw new Error('Die Anfrage konnte nicht erstellt werden.');
  const firstBooking = data[0];
  if (firstBooking === undefined) throw new Error('Die Anfrage konnte nicht erstellt werden.');
  return firstBooking;
}

function generateBookingGroupId(): string {
  // Avoid requiring a native crypto module in the Expo client; PostgreSQL
  // still validates the UUID format and uses it only as a grouping key.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}
