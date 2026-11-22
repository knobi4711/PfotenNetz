import type { SupabaseClient } from '@supabase/supabase-js';
import { MAX_HELPER_DISTANCE_KM } from '@pfotennetz/shared';
import type { Database } from '../types/database';
import type { BookingType } from '../bookings/creation';

export type Availability = Database['public']['Tables']['helper_availabilities']['Row'];

export const AVAILABILITY_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;
export type AvailabilityDay = (typeof AVAILABILITY_DAYS)[number];

export const AVAILABILITY_BOOKING_TYPES: BookingType[] = [
  'walk',
  'feeding',
  'play',
  'vacation',
  'daycare',
  'ride',
];
export const AVAILABILITY_PET_SPECIES = [
  'dog',
  'cat',
  'bird',
  'horse',
  'amphibian',
  'fish',
  'other',
] as const;

export interface UpsertAvailabilityInput {
  dayOfWeek: number;
  /** HH:MM, 24h. */
  startTime: string;
  /** HH:MM, 24h. Must be after startTime. */
  endTime: string;
  bookingTypes: BookingType[];
  maxDistanceKm: number;
  isActive?: boolean | undefined;
  petSpecies?: string[] | undefined;
}

const TIME_RE = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

export function normalizeTime(value: string): string | null {
  const match = TIME_RE.exec(value.trim());
  if (match === null) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] ?? '0');
  if (minutes > 59 || seconds > 59) return null;
  if (hours > 24) return null;
  if (hours === 24 && (minutes !== 0 || seconds !== 0)) return null;
  const padded = (part: number) => part.toString().padStart(2, '0');
  return `${padded(hours)}:${padded(minutes)}:${padded(seconds)}`;
}

export function validateAvailabilityInput(input: UpsertAvailabilityInput): string | null {
  if (!Number.isInteger(input.dayOfWeek) || input.dayOfWeek < 0 || input.dayOfWeek > 6) {
    return 'Bitte wähle einen Wochentag (So–Sa).';
  }
  const start = normalizeTime(input.startTime);
  const end = normalizeTime(input.endTime);
  if (start === null || end === null) {
    return 'Bitte gib Zeiten als HH:MM an.';
  }
  if (end <= start) {
    return 'Das Ende muss nach dem Beginn liegen.';
  }
  if (input.bookingTypes.length === 0) {
    return 'Bitte wähle mindestens eine Betreuungsart.';
  }
  if (input.petSpecies !== undefined && input.petSpecies.length === 0)
    return 'Bitte wähle mindestens eine Tierart.';
  if (input.bookingTypes.includes('ride') && !input.petSpecies?.includes('horse')) {
    return 'Ausreiten kann nur für Pferde angeboten werden.';
  }
  if (input.bookingTypes.includes('walk') && !input.petSpecies?.includes('dog')) {
    return 'Gassi kann nur für Hunde angeboten werden.';
  }
  for (const type of input.bookingTypes) {
    if (!AVAILABILITY_BOOKING_TYPES.includes(type)) {
      return `Unbekannte Betreuungsart: ${type}`;
    }
  }
  if (
    !Number.isFinite(input.maxDistanceKm) ||
    input.maxDistanceKm <= 0 ||
    input.maxDistanceKm > MAX_HELPER_DISTANCE_KM
  ) {
    return `Der Maximalradius muss zwischen 0 und ${MAX_HELPER_DISTANCE_KM} km liegen.`;
  }
  return null;
}

export interface AvailabilityTimeRange {
  id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
}

const WEEKDAY_NAMES = [
  'Sonntag',
  'Montag',
  'Dienstag',
  'Mittwoch',
  'Donnerstag',
  'Freitag',
  'Samstag',
] as const;

function weekdayName(dayOfWeek: number): string {
  return WEEKDAY_NAMES[dayOfWeek] ?? 'diesem Tag';
}

function rangeLabel(slot: AvailabilityTimeRange): string {
  return `${slot.start_time.slice(0, 5)}–${slot.end_time.slice(0, 5)} Uhr`;
}

function rangeMinutes(value: string): number {
  const [hours = '0', minutes = '0'] = value.split(':');
  return Number.parseInt(hours, 10) * 60 + Number.parseInt(minutes, 10);
}

/**
 * Finds a slot on the same weekday whose time range overlaps the given range.
 * Paused slots also block a range, so re-activating them cannot create overlaps.
 */
export function findAvailabilityOverlap<T extends AvailabilityTimeRange>(
  slots: readonly T[],
  input: { dayOfWeek: number; startTime: string; endTime: string },
  excludeId?: string
): T | undefined {
  const start = rangeMinutes(input.startTime);
  const end = rangeMinutes(input.endTime);
  if (end <= start) return undefined;
  return slots.find((slot) => {
    if (slot.id === excludeId) return false;
    if (slot.day_of_week !== input.dayOfWeek) return false;
    const otherStart = rangeMinutes(slot.start_time);
    const otherEnd = rangeMinutes(slot.end_time);
    return start < otherEnd && end > otherStart;
  });
}

export interface AvailabilityDayPlan<T extends AvailabilityTimeRange> {
  /** Existing slots on additional days that already use the exact same range. */
  reuse: T[];
  /** Additional days that need a new slot. */
  createDays: number[];
  /** Additional days whose existing slots overlap and therefore block the copy. */
  conflicts: Array<{ dayOfWeek: number; slot: T }>;
}

/**
 * Decides how an existing time range should be copied to further weekdays.
 * Identical ranges are re-used (and only get the new settings), clean days are
 * created, and overlapping slots are reported instead of being overwritten.
 */
export function planAvailabilityDays<T extends AvailabilityTimeRange>(
  slots: readonly T[],
  input: { dayOfWeek: number; startTime: string; endTime: string },
  additionalDays: readonly number[]
): AvailabilityDayPlan<T> {
  const start = rangeMinutes(input.startTime);
  const end = rangeMinutes(input.endTime);
  const days = [...new Set(additionalDays)].filter(
    (day) => day !== input.dayOfWeek && Number.isInteger(day) && day >= 0 && day <= 6
  );
  const reuse: T[] = [];
  const createDays: number[] = [];
  const conflicts: Array<{ dayOfWeek: number; slot: T }> = [];

  for (const day of days) {
    const exact = slots.find(
      (slot) =>
        slot.day_of_week === day &&
        rangeMinutes(slot.start_time) === start &&
        rangeMinutes(slot.end_time) === end
    );
    if (exact !== undefined) {
      reuse.push(exact);
      continue;
    }
    const conflict = slots.find((slot) => {
      if (slot.day_of_week !== day) return false;
      const otherStart = rangeMinutes(slot.start_time);
      const otherEnd = rangeMinutes(slot.end_time);
      return start < otherEnd && end > otherStart;
    });
    if (conflict !== undefined) {
      conflicts.push({ dayOfWeek: day, slot: conflict });
    } else {
      createDays.push(day);
    }
  }

  return { reuse, createDays, conflicts };
}

async function assertNoOverlap(
  client: SupabaseClient<Database>,
  helperId: string,
  dayOfWeek: number,
  start: string,
  end: string,
  excludeId?: string
): Promise<void> {
  let query = client
    .from('helper_availabilities')
    .select('id')
    .eq('helper_id', helperId)
    .eq('day_of_week', dayOfWeek)
    .lt('start_time', end)
    .gt('end_time', start);
  if (excludeId !== undefined) query = query.neq('id', excludeId);
  const { data, error } = await query.limit(1);
  if (error) throw error;
  if ((data ?? []).length > 0) {
    throw new Error(
      'Dieser Zeitbereich überschneidet sich mit einem bestehenden Zeitfenster am selben Tag.'
    );
  }
}

async function requireUserId(client: SupabaseClient<Database>): Promise<string> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (user === null) throw new Error('Not authenticated');
  return user.id;
}

/** Own recurring availabilities, ordered by weekday + start time. */
export async function fetchOwnAvailabilities(
  client: SupabaseClient<Database>
): Promise<Availability[]> {
  const userId = await requireUserId(client);
  const { data, error } = await client
    .from('helper_availabilities')
    .select('*')
    .eq('helper_id', userId)
    .order('day_of_week', { ascending: true })
    .order('start_time', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function createAvailability(
  client: SupabaseClient<Database>,
  input: UpsertAvailabilityInput
): Promise<Availability> {
  const validationError = validateAvailabilityInput(input);
  if (validationError !== null) throw new Error(validationError);
  const helperId = await requireUserId(client);
  const start = normalizeTime(input.startTime) as string;
  const end = normalizeTime(input.endTime) as string;
  await assertNoOverlap(client, helperId, input.dayOfWeek, start, end);
  const { data, error } = await client
    .from('helper_availabilities')
    .insert({
      helper_id: helperId,
      day_of_week: input.dayOfWeek,
      start_time: start,
      end_time: end,
      booking_types: input.bookingTypes,
      max_distance_km: input.maxDistanceKm,
      is_active: input.isActive ?? true,
      pet_species: input.petSpecies ?? [...AVAILABILITY_PET_SPECIES],
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function updateAvailability(
  client: SupabaseClient<Database>,
  id: string,
  input: Partial<UpsertAvailabilityInput>
): Promise<Availability> {
  const helperId = await requireUserId(client);
  const patch: Database['public']['Tables']['helper_availabilities']['Update'] = {};
  if (input.dayOfWeek !== undefined) {
    if (!Number.isInteger(input.dayOfWeek) || input.dayOfWeek < 0 || input.dayOfWeek > 6) {
      throw new Error('Bitte wähle einen Wochentag (So–Sa).');
    }
    patch.day_of_week = input.dayOfWeek;
  }
  if (input.startTime !== undefined) {
    const start = normalizeTime(input.startTime);
    if (start === null) throw new Error('Bitte gib Zeiten als HH:MM an.');
    patch.start_time = start;
  }
  if (input.endTime !== undefined) {
    const end = normalizeTime(input.endTime);
    if (end === null) throw new Error('Bitte gib Zeiten als HH:MM an.');
    patch.end_time = end;
  }
  if (input.bookingTypes !== undefined) {
    if (input.bookingTypes.length === 0)
      throw new Error('Bitte wähle mindestens eine Betreuungsart.');
    patch.booking_types = input.bookingTypes;
  }
  if (input.maxDistanceKm !== undefined) {
    if (
      !Number.isFinite(input.maxDistanceKm) ||
      input.maxDistanceKm <= 0 ||
      input.maxDistanceKm > MAX_HELPER_DISTANCE_KM
    ) {
      throw new Error(`Der Maximalradius muss zwischen 0 und ${MAX_HELPER_DISTANCE_KM} km liegen.`);
    }
    patch.max_distance_km = input.maxDistanceKm;
  }
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  if (input.petSpecies !== undefined) {
    if (input.petSpecies.length === 0) throw new Error('Bitte wähle mindestens eine Tierart.');
    patch.pet_species = input.petSpecies;
  }

  const changesRange =
    input.dayOfWeek !== undefined || input.startTime !== undefined || input.endTime !== undefined;
  if (changesRange) {
    const { data: existing, error: existingError } = await client
      .from('helper_availabilities')
      .select('*')
      .eq('id', id)
      .eq('helper_id', helperId)
      .single();
    if (existingError) throw existingError;
    const effectiveDay = patch.day_of_week ?? existing.day_of_week;
    const effectiveStart = patch.start_time ?? existing.start_time;
    const effectiveEnd = patch.end_time ?? existing.end_time;
    if (effectiveEnd <= effectiveStart) {
      throw new Error('Das Ende muss nach dem Beginn liegen.');
    }
    await assertNoOverlap(client, helperId, effectiveDay, effectiveStart, effectiveEnd, id);
  }

  const { data, error } = await client
    .from('helper_availabilities')
    .update(patch)
    .eq('id', id)
    .eq('helper_id', helperId)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export interface SaveAvailabilityDaysInput extends UpsertAvailabilityInput {
  /** Further weekdays that receive the same range and settings in one save. */
  additionalDays?: number[] | undefined;
}

export interface SaveAvailabilityDaysResult {
  /** The edited slot (updated in place, possibly on a new weekday). */
  primary: Availability;
  /** Slots that were created or re-used on the additional weekdays. */
  additional: Availability[];
}

/**
 * Saves one time window for several weekdays at once. Existing slots with the
 * exact same range are re-used, missing days are created, and overlapping
 * days abort the save with a readable message.
 */
export async function saveAvailabilityForDays(
  client: SupabaseClient<Database>,
  anchorId: string,
  input: SaveAvailabilityDaysInput
): Promise<SaveAvailabilityDaysResult> {
  const validationError = validateAvailabilityInput(input);
  if (validationError !== null) throw new Error(validationError);
  const start = normalizeTime(input.startTime) as string;
  const end = normalizeTime(input.endTime) as string;
  const existing = await fetchOwnAvailabilities(client);
  const anchor = existing.find((slot) => slot.id === anchorId);
  if (anchor === undefined) {
    throw new Error('Das Zeitfenster wurde nicht gefunden. Bitte lade die Seite neu.');
  }
  const isActive = input.isActive ?? anchor.is_active;

  const anchorConflict = findAvailabilityOverlap(
    existing,
    { dayOfWeek: input.dayOfWeek, startTime: start, endTime: end },
    anchorId
  );
  if (anchorConflict !== undefined) {
    throw new Error(
      `Am ${weekdayName(input.dayOfWeek)} überschneidet sich das Zeitfenster mit einem bestehenden (${rangeLabel(anchorConflict)}).`
    );
  }

  const plan = planAvailabilityDays(
    existing,
    { dayOfWeek: input.dayOfWeek, startTime: start, endTime: end },
    input.additionalDays ?? []
  );
  const conflict = plan.conflicts[0];
  if (conflict !== undefined) {
    throw new Error(
      `Am ${weekdayName(conflict.dayOfWeek)} überschneidet sich das Zeitfenster mit einem bestehenden (${rangeLabel(conflict.slot)}). Bitte passe die Zeiten dort zuerst an.`
    );
  }

  const primary = await updateAvailability(client, anchorId, {
    dayOfWeek: input.dayOfWeek,
    startTime: start,
    endTime: end,
    bookingTypes: input.bookingTypes,
    maxDistanceKm: input.maxDistanceKm,
    petSpecies: input.petSpecies,
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  });

  const additional = await Promise.all([
    ...plan.reuse.map((slot) =>
      updateAvailability(client, slot.id, {
        bookingTypes: input.bookingTypes,
        maxDistanceKm: input.maxDistanceKm,
        petSpecies: input.petSpecies,
        isActive,
      })
    ),
    ...plan.createDays.map((dayOfWeek) =>
      createAvailability(client, {
        dayOfWeek,
        startTime: start,
        endTime: end,
        bookingTypes: input.bookingTypes,
        maxDistanceKm: input.maxDistanceKm,
        petSpecies: input.petSpecies,
        isActive,
      })
    ),
  ]);

  return { primary, additional };
}

export async function deleteAvailability(
  client: SupabaseClient<Database>,
  id: string
): Promise<void> {
  const helperId = await requireUserId(client);
  const { error } = await client
    .from('helper_availabilities')
    .delete()
    .eq('id', id)
    .eq('helper_id', helperId);
  if (error) throw error;
}

export interface AvailabilitySlotLike {
  day_of_week: number;
  start_time: string;
  end_time: string;
  booking_types: string[];
  is_active?: boolean | undefined;
}

interface BerlinDay {
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  /** Calendar day in Europe/Berlin as UTC midnight, used to step through a range. */
  utc: number;
}

/**
 * Client-side check: does a booking window fall inside the helper's active
 * availability (weekday + time + booking type)?
 * Times are compared in the booking's local Europe/Berlin wall clock.
 *
 * A single-day booking must fit completely into one slot. Multi-day bookings
 * (e.g. an overnight or weekend stay) are checked per calendar day: the start
 * time must be inside a slot on the first day, the end time inside a slot on
 * the last day, and every day in between needs an active slot of the requested
 * type. The recurring weekly model cannot express the hours between those
 * daily windows (e.g. overnight), so they are not required.
 */
export function isBookingCoveredByAvailabilities(
  availabilities: AvailabilitySlotLike[],
  input: { startAt: string; endAt: string; type: BookingType }
): boolean {
  const start = new Date(input.startAt);
  const end = new Date(input.endAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return false;

  const slots = availabilities.filter(
    (slot) => slot.is_active !== false && slot.booking_types.includes(input.type)
  );
  if (slots.length === 0) return false;

  const startDay = berlinDay(start);
  const startMinutes = timeToMinutes(berlinTime(start));
  // The end is exclusive: midnight belongs to the previous day's window.
  let endMinutes = timeToMinutes(berlinTime(end));
  let lastDay = berlinDay(end);
  if (endMinutes === 0) {
    lastDay = berlinDay(new Date(end.getTime() - 1));
    endMinutes = MINUTES_PER_DAY;
  }

  const slotCovers = (slot: AvailabilitySlotLike, from: number, to: number): boolean =>
    timeToMinutes(slot.start_time) <= from && to <= timeToMinutes(slot.end_time);

  if (startDay.utc === lastDay.utc) {
    return slots.some(
      (slot) => slot.day_of_week === startDay.weekday && slotCovers(slot, startMinutes, endMinutes)
    );
  }

  const weekdays: number[] = [];
  for (let utc = startDay.utc; utc <= lastDay.utc; utc += DAY_MS) {
    weekdays.push(new Date(utc).getUTCDay());
  }

  return weekdays.every((weekday, index) => {
    const daySlots = slots.filter((slot) => slot.day_of_week === weekday);
    if (daySlots.length === 0) return false;
    if (index === 0) return daySlots.some((slot) => slotCovers(slot, startMinutes, startMinutes));
    if (index === weekdays.length - 1) {
      return daySlots.some((slot) => slotCovers(slot, endMinutes, endMinutes));
    }
    return true;
  });
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTES_PER_DAY = 24 * 60;

function timeToMinutes(value: string): number {
  const [hours = '0', minutes = '0'] = value.split(':');
  return Number.parseInt(hours, 10) * 60 + Number.parseInt(minutes, 10);
}

function berlinDay(date: Date): BerlinDay {
  const parts = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value);
  const utc = Date.UTC(part('year'), part('month') - 1, part('day'));
  return { weekday: new Date(utc).getUTCDay(), utc };
}

function berlinTime(date: Date): string {
  return new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}
