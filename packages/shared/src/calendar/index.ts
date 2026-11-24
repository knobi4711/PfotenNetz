import { BOOKING_TYPE_LABELS } from '../constants/app';

/**
 * Internal care calendar shared by the mobile app and the web dashboard.
 *
 * The calendar is derived entirely from bookings: there is no separate
 * calendar table. Every participant therefore sees the care assignments they
 * are involved in automatically, in their own role (helper or seeker).
 */

export const CALENDAR_MONTH_LABELS = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
] as const;

/** German week starts on Monday. */
export const CALENDAR_WEEKDAY_LABELS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;

export type CalendarRole = 'helper' | 'seeker';

export const calendarRoleLabels: Record<CalendarRole, string> = {
  helper: 'Ich helfe',
  seeker: 'Ich suche',
};

/**
 * Phone numbers are shared once the counterpart has actively engaged in the
 * care (accepted or later). A still unanswered request stays in the chat.
 */
export const CALENDAR_CONTACT_VISIBLE_STATUSES = [
  'awaiting_seeker',
  'confirmed',
  'in_progress',
  'completed',
] as const;

export function calendarContactVisible(status: string): boolean {
  return (CALENDAR_CONTACT_VISIBLE_STATUSES as readonly string[]).includes(status);
}

export const CALENDAR_INCLUDE_CANCELLED_HINT =
  'Stornierte und strittige Betreuungen erscheinen nicht im Kalender.';

/** German booking type label with a safe fallback for unknown values. */
export function calendarBookingTypeLabel(type: string): string {
  const labels: Record<string, string> = BOOKING_TYPE_LABELS;
  return labels[type] ?? type;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Local (not UTC) day key in the form `YYYY-MM-DD`. */
export function toDayKey(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function isLocalMidnight(date: Date): boolean {
  return (
    date.getHours() === 0 &&
    date.getMinutes() === 0 &&
    date.getSeconds() === 0 &&
    date.getMilliseconds() === 0
  );
}

export interface CalendarDay {
  /** Local day key `YYYY-MM-DD`. */
  key: string;
  /** Local midnight of the day. */
  date: Date;
  /** False for the leading/trailing days that complete the week grid. */
  inMonth: boolean;
}

/**
 * Builds a Monday-first month grid. The returned length is always a multiple
 * of seven and contains every day of the requested month.
 */
export function monthViewDays(year: number, monthIndex: number): CalendarDay[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  // getDay(): 0 = Sunday. Shift so Monday is 0.
  const leadingDays = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((leadingDays + daysInMonth) / 7) * 7;

  return Array.from({ length: totalCells }, (_, index) => {
    const date = new Date(year, monthIndex, 1 - leadingDays + index);
    return {
      key: toDayKey(date),
      date,
      inMonth: date.getMonth() === monthIndex && date.getFullYear() === year,
    };
  });
}

/** Moves a year/month pair by whole months without overflowing the day. */
export function shiftMonth(
  year: number,
  monthIndex: number,
  delta: number
): { year: number; monthIndex: number } {
  const shifted = new Date(year, monthIndex + delta, 1);
  return { year: shifted.getFullYear(), monthIndex: shifted.getMonth() };
}

export function monthTitle(year: number, monthIndex: number): string {
  return `${CALENDAR_MONTH_LABELS[monthIndex] ?? ''} ${year}`.trim();
}

/**
 * All local calendar days touched by a care window. `end_at` is exclusive, so
 * a window ending exactly at local midnight does not mark the following day.
 */
export function dayKeysBetween(
  startAt: string | null,
  endAt: string | null,
  maxDays = 90
): string[] {
  if (startAt === null) return [];
  const start = new Date(startAt);
  if (!Number.isFinite(start.getTime())) return [];

  const parsedEnd = endAt === null ? start : new Date(endAt);
  const end = Number.isFinite(parsedEnd.getTime()) ? parsedEnd : start;
  const inclusiveEnd =
    end.getTime() > start.getTime() && isLocalMidnight(end) ? new Date(end.getTime() - 1) : end;

  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const last = new Date(
    inclusiveEnd.getFullYear(),
    inclusiveEnd.getMonth(),
    inclusiveEnd.getDate()
  );
  const keys: string[] = [];

  while (cursor.getTime() <= last.getTime() && keys.length < maxDays) {
    keys.push(toDayKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return keys;
}

/** Minimal booking shape the calendar needs. Matches `BookingWithRelations`. */
export interface CalendarBookingLike {
  id: string;
  booking_number: string;
  booking_group_id?: string | null;
  booking_group_position?: number;
  type: string;
  status: string;
  seeker_id: string;
  helper_id: string | null;
  start_at: string | null;
  end_at: string | null;
  time_mode: string;
  pet: { name: string } | null;
  seekerProfile: { display_name: string; phone?: string | null } | null;
  helperProfile: { display_name: string; phone?: string | null } | null;
}

export interface CareCalendarEntry {
  /** Calendar entry id: the request group (or the single booking). */
  id: string;
  /** Booking opened when the entry is selected. */
  bookingId: string;
  bookingNumber: string;
  role: CalendarRole;
  type: string;
  status: string;
  startAt: string | null;
  endAt: string | null;
  timeMode: string;
  petNames: string[];
  counterpartName: string | null;
  /** Only populated once the database reveals the counterpart's profile. */
  counterpartPhone: string | null;
  /** Every local day the care window covers. */
  dayKeys: string[];
}

export interface CareCalendarOptions {
  /** Cancelled/disputed requests are not care and are hidden by default. */
  includeCancelled?: boolean;
  /** Safety cap for very long vacation windows. */
  maxSpanDays?: number;
}

function startValue(entry: CareCalendarEntry): number {
  if (entry.startAt === null) return Number.POSITIVE_INFINITY;
  const value = new Date(entry.startAt).getTime();
  return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
}

/**
 * Derives one calendar entry per care request from the bookings the current
 * user participates in. Multi-pet requests are collapsed into one entry with
 * all pet names, and the counterpart's name/phone is attached for the role the
 * current user has in that request.
 */
export function buildCareCalendar(
  bookings: CalendarBookingLike[],
  currentUserId: string | null,
  options: CareCalendarOptions = {}
): CareCalendarEntry[] {
  if (currentUserId === null) return [];

  const includeCancelled = options.includeCancelled ?? false;
  const maxSpanDays = options.maxSpanDays ?? 90;
  const groups = new Map<string, CalendarBookingLike[]>();

  for (const booking of bookings) {
    if (booking.seeker_id !== currentUserId && booking.helper_id !== currentUserId) continue;
    if (!includeCancelled && (booking.status === 'cancelled' || booking.status === 'disputed')) {
      continue;
    }
    const key = booking.booking_group_id ?? booking.id;
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [booking]);
    else group.push(booking);
  }

  const entries = [...groups.entries()].map(([id, group]): CareCalendarEntry => {
    const sorted = [...group].sort(
      (left, right) => (left.booking_group_position ?? 0) - (right.booking_group_position ?? 0)
    );
    const primary = sorted[0]!;
    const role: CalendarRole = primary.helper_id === currentUserId ? 'helper' : 'seeker';
    const counterpart = role === 'helper' ? primary.seekerProfile : primary.helperProfile;
    const petNames: string[] = [];
    for (const booking of sorted) {
      const name = booking.pet?.name?.trim();
      if (name !== undefined && name !== '' && !petNames.includes(name)) petNames.push(name);
    }

    return {
      id,
      bookingId: primary.id,
      bookingNumber: primary.booking_number,
      role,
      type: primary.type,
      status: primary.status,
      startAt: primary.start_at,
      endAt: primary.end_at,
      timeMode: primary.time_mode,
      petNames,
      counterpartName: counterpart?.display_name ?? null,
      counterpartPhone: calendarContactVisible(primary.status)
        ? counterpart?.phone?.trim() || null
        : null,
      dayKeys: dayKeysBetween(primary.start_at, primary.end_at, maxSpanDays),
    };
  });

  return entries.sort((left, right) => {
    const byStart = startValue(left) - startValue(right);
    if (byStart !== 0) return byStart;
    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  });
}

/** Entries covering the given local day, already in start order. */
export function entriesForDay(entries: CareCalendarEntry[], dayKey: string): CareCalendarEntry[] {
  return entries.filter((entry) => entry.dayKeys.includes(dayKey));
}

/** Convenience map for month cells: day key -> entries on that day. */
export function entriesByDay(entries: CareCalendarEntry[]): Map<string, CareCalendarEntry[]> {
  const map = new Map<string, CareCalendarEntry[]>();
  for (const entry of entries) {
    for (const dayKey of entry.dayKeys) {
      const dayEntries = map.get(dayKey);
      if (dayEntries === undefined) map.set(dayKey, [entry]);
      else if (!dayEntries.includes(entry)) dayEntries.push(entry);
    }
  }
  return map;
}

/** Human readable role of the counterpart for the current user's role. */
export function counterpartRoleLabel(role: CalendarRole): string {
  return role === 'helper' ? 'Suchende:r' : 'Helfende:r';
}

/**
 * Blocked times keep a user unavailable without requiring a reason. The note
 * is optional and purely informational.
 */
export const CALENDAR_BLOCK_MAX_NOTE_LENGTH = 200;

export interface CalendarBlockInput {
  startAt: string | null;
  endAt: string | null;
  note?: string | null;
}

/** Validates a block form. Returns a German error message or `null`. */
export function validateCalendarBlockInput(input: CalendarBlockInput): string | null {
  if (input.startAt === null || input.endAt === null) {
    return 'Bitte wähle Beginn und Ende der Blockierung.';
  }
  const start = new Date(input.startAt).getTime();
  const end = new Date(input.endAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return 'Bitte wähle einen gültigen Zeitraum.';
  }
  if (end <= start) {
    return 'Das Ende muss nach dem Beginn liegen.';
  }
  if (input.note !== undefined && input.note !== null) {
    if (input.note.length > CALENDAR_BLOCK_MAX_NOTE_LENGTH) {
      return `Die Notiz darf höchstens ${CALENDAR_BLOCK_MAX_NOTE_LENGTH} Zeichen enthalten.`;
    }
  }
  return null;
}

/** Minimal block shape the calendar needs. Matches the `calendar_blocks` row. */
export interface CalendarBlockLike {
  id: string;
  start_at: string;
  end_at: string;
  note: string | null;
}

export interface CalendarBlockEntry {
  id: string;
  startAt: string;
  endAt: string;
  note: string | null;
  dayKeys: string[];
}

function blockStartValue(entry: CalendarBlockEntry): number {
  const value = new Date(entry.startAt).getTime();
  return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
}

/** Expands stored blocks into one entry with every touched local day. */
export function buildCalendarBlocks(
  blocks: CalendarBlockLike[],
  maxSpanDays = 90
): CalendarBlockEntry[] {
  return blocks
    .map((block) => ({
      id: block.id,
      startAt: block.start_at,
      endAt: block.end_at,
      note: block.note,
      dayKeys: dayKeysBetween(block.start_at, block.end_at, maxSpanDays),
    }))
    .sort((left, right) => {
      const byStart = blockStartValue(left) - blockStartValue(right);
      if (byStart !== 0) return byStart;
      return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
    });
}

export function blocksForDay(blocks: CalendarBlockEntry[], dayKey: string): CalendarBlockEntry[] {
  return blocks.filter((block) => block.dayKeys.includes(dayKey));
}

export function blocksByDay(blocks: CalendarBlockEntry[]): Map<string, CalendarBlockEntry[]> {
  const map = new Map<string, CalendarBlockEntry[]>();
  for (const block of blocks) {
    for (const dayKey of block.dayKeys) {
      const dayBlocks = map.get(dayKey);
      if (dayBlocks === undefined) map.set(dayKey, [block]);
      else if (!dayBlocks.includes(block)) dayBlocks.push(block);
    }
  }
  return map;
}
