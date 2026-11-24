import { describe, expect, it } from 'vitest';
import {
  CALENDAR_BLOCK_MAX_NOTE_LENGTH,
  blocksByDay,
  blocksForDay,
  buildCalendarBlocks,
  buildCareCalendar,
  counterpartRoleLabel,
  dayKeysBetween,
  entriesByDay,
  entriesForDay,
  monthTitle,
  monthViewDays,
  shiftMonth,
  toDayKey,
  validateCalendarBlockInput,
  type CalendarBookingLike,
} from './index';

function booking(overrides: Partial<CalendarBookingLike> = {}): CalendarBookingLike {
  return {
    id: 'booking-1',
    booking_number: 'BK-20261124-AAAA',
    booking_group_id: null,
    booking_group_position: 0,
    type: 'walk',
    status: 'confirmed',
    seeker_id: 'seeker',
    helper_id: 'helper',
    start_at: '2026-11-24T10:00:00+01:00',
    end_at: '2026-11-24T12:00:00+01:00',
    time_mode: 'fixed',
    pet: { name: 'Bello' },
    seekerProfile: { display_name: 'Sina', phone: '+49 170 1111111' },
    helperProfile: { display_name: 'Hannes', phone: '+49 170 2222222' },
    ...overrides,
  };
}

describe('calendar days', () => {
  it('formats local day keys', () => {
    expect(toDayKey(new Date(2026, 10, 3))).toBe('2026-11-03');
  });

  it('builds a Monday-first grid for the requested month', () => {
    const days = monthViewDays(2026, 10); // November 2026 starts on a Sunday
    expect(days.length % 7).toBe(0);
    expect(days[0]?.key).toBe('2026-10-26');
    expect(days[0]?.inMonth).toBe(false);
    expect(days[6]?.key).toBe('2026-11-01');
    expect(days[6]?.inMonth).toBe(true);
    expect(days.some((day) => day.key === '2026-11-30' && day.inMonth)).toBe(true);
  });

  it('handles a February that starts on Monday', () => {
    const days = monthViewDays(2027, 1);
    expect(days[0]?.key).toBe('2027-02-01');
    expect(days.length).toBe(28);
  });

  it('shifts months across year boundaries', () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, monthIndex: 0 });
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, monthIndex: 11 });
    expect(monthTitle(2026, 10)).toBe('November 2026');
  });
});

describe('dayKeysBetween', () => {
  it('returns nothing without a start', () => {
    expect(dayKeysBetween(null, null)).toEqual([]);
  });

  it('marks every day of a multi-day care window', () => {
    expect(dayKeysBetween('2026-11-24T09:00:00+01:00', '2026-11-26T18:00:00+01:00')).toEqual([
      '2026-11-24',
      '2026-11-25',
      '2026-11-26',
    ]);
  });

  it('does not mark the following day when the window ends at midnight', () => {
    expect(dayKeysBetween('2026-11-24T09:00:00+01:00', '2026-11-25T00:00:00+01:00')).toEqual([
      '2026-11-24',
    ]);
  });

  it('caps very long windows', () => {
    expect(dayKeysBetween('2026-01-01T09:00:00+01:00', '2026-12-31T18:00:00+01:00', 3)).toEqual([
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
    ]);
  });
});

describe('buildCareCalendar', () => {
  it('returns nothing without a signed-in user', () => {
    expect(buildCareCalendar([booking()], null)).toEqual([]);
  });

  it('ignores bookings the user does not participate in', () => {
    const stranger = booking({ seeker_id: 'other', helper_id: 'another' });
    expect(buildCareCalendar([stranger], 'helper')).toEqual([]);
  });

  it('maps the helper view with the seeker as counterpart', () => {
    const [entry] = buildCareCalendar([booking()], 'helper');
    expect(entry?.role).toBe('helper');
    expect(entry?.counterpartName).toBe('Sina');
    expect(entry?.counterpartPhone).toBe('+49 170 1111111');
    expect(entry?.dayKeys).toEqual(['2026-11-24']);
  });

  it('maps the seeker view with the helper as counterpart', () => {
    const [entry] = buildCareCalendar([booking()], 'seeker');
    expect(entry?.role).toBe('seeker');
    expect(entry?.counterpartName).toBe('Hannes');
    expect(entry?.counterpartPhone).toBe('+49 170 2222222');
  });

  it('collapses multi-pet requests into one entry', () => {
    const group = 'group-1';
    const entries = buildCareCalendar(
      [
        booking({ id: 'b1', booking_group_id: group, booking_group_position: 0 }),
        booking({
          id: 'b2',
          booking_group_id: group,
          booking_group_position: 1,
          pet: { name: 'Luna' },
        }),
      ],
      'seeker'
    );
    expect(entries).toHaveLength(1);
    expect(entries[0]?.id).toBe(group);
    expect(entries[0]?.bookingId).toBe('b1');
    expect(entries[0]?.petNames).toEqual(['Bello', 'Luna']);
  });

  it('hides cancelled and disputed bookings unless requested', () => {
    const bookings = [
      booking({ id: 'c', status: 'cancelled' }),
      booking({ id: 'd', status: 'disputed' }),
      booking({ id: 'e' }),
    ];
    expect(buildCareCalendar(bookings, 'seeker').map((entry) => entry.bookingId)).toEqual(['e']);
    expect(
      buildCareCalendar(bookings, 'seeker', { includeCancelled: true }).map(
        (entry) => entry.bookingId
      )
    ).toHaveLength(3);
  });

  it('keeps the counterpart phone hidden until the care is accepted', () => {
    const [entry] = buildCareCalendar([booking({ status: 'requested' })], 'seeker');
    expect(entry?.counterpartName).toBe('Hannes');
    expect(entry?.counterpartPhone).toBeNull();
  });

  it('reveals the counterpart phone once the care is accepted', () => {
    const [entry] = buildCareCalendar([booking({ status: 'awaiting_seeker' })], 'seeker');
    expect(entry?.counterpartPhone).toBe('+49 170 2222222');
  });

  it('keeps a request without an assigned helper visible to the seeker', () => {
    const [entry] = buildCareCalendar(
      [booking({ helper_id: null, helperProfile: null, status: 'requested' })],
      'seeker'
    );
    expect(entry?.counterpartName).toBeNull();
    expect(entry?.counterpartPhone).toBeNull();
  });

  it('sorts by start with undated entries last', () => {
    const entries = buildCareCalendar(
      [
        booking({ id: 'late', start_at: '2026-12-01T10:00:00+01:00' }),
        booking({ id: 'undated', start_at: null, end_at: null }),
        booking({ id: 'early', start_at: '2026-11-01T10:00:00+01:00' }),
      ],
      'seeker'
    );
    expect(entries.map((entry) => entry.bookingId)).toEqual(['early', 'late', 'undated']);
  });
});

describe('day lookups', () => {
  it('finds entries for one day and builds the month map', () => {
    const entries = buildCareCalendar(
      [
        booking({
          id: 'a',
          start_at: '2026-11-24T09:00:00+01:00',
          end_at: '2026-11-25T18:00:00+01:00',
        }),
        booking({
          id: 'b',
          start_at: '2026-11-26T09:00:00+01:00',
          end_at: '2026-11-26T10:00:00+01:00',
        }),
      ],
      'seeker'
    );
    expect(entriesForDay(entries, '2026-11-24').map((entry) => entry.bookingId)).toEqual(['a']);
    expect(entriesForDay(entries, '2026-11-25').map((entry) => entry.bookingId)).toEqual(['a']);
    const map = entriesByDay(entries);
    expect(map.get('2026-11-26')?.map((entry) => entry.bookingId)).toEqual(['b']);
  });

  it('labels the counterpart role from the user perspective', () => {
    expect(counterpartRoleLabel('helper')).toBe('Suchende:r');
    expect(counterpartRoleLabel('seeker')).toBe('Helfende:r');
  });
});

describe('calendar blocks', () => {
  it('requires a start and an end', () => {
    expect(validateCalendarBlockInput({ startAt: null, endAt: null })).toContain('Beginn');
    expect(
      validateCalendarBlockInput({
        startAt: '2026-11-24T09:00:00+01:00',
        endAt: null,
      })
    ).toContain('Beginn');
  });

  it('requires the end to be after the start', () => {
    expect(
      validateCalendarBlockInput({
        startAt: '2026-11-24T12:00:00+01:00',
        endAt: '2026-11-24T12:00:00+01:00',
      })
    ).toBe('Das Ende muss nach dem Beginn liegen.');
  });

  it('accepts a block without a reason', () => {
    expect(
      validateCalendarBlockInput({
        startAt: '2026-11-24T09:00:00+01:00',
        endAt: '2026-11-24T18:00:00+01:00',
        note: null,
      })
    ).toBeNull();
  });

  it('limits the optional note length', () => {
    expect(
      validateCalendarBlockInput({
        startAt: '2026-11-24T09:00:00+01:00',
        endAt: '2026-11-24T18:00:00+01:00',
        note: 'x'.repeat(CALENDAR_BLOCK_MAX_NOTE_LENGTH + 1),
      })
    ).toContain('Notiz');
  });

  it('expands blocks to every touched day', () => {
    const [block] = buildCalendarBlocks([
      {
        id: 'block-1',
        start_at: '2026-11-24T00:00:00+01:00',
        end_at: '2026-11-26T23:59:00+01:00',
        note: 'Urlaub',
      },
    ]);
    expect(block?.dayKeys).toEqual(['2026-11-24', '2026-11-25', '2026-11-26']);
  });

  it('sorts blocks by start and looks them up per day', () => {
    const blocks = buildCalendarBlocks([
      {
        id: 'late',
        start_at: '2026-11-26T09:00:00+01:00',
        end_at: '2026-11-26T10:00:00+01:00',
        note: null,
      },
      {
        id: 'early',
        start_at: '2026-11-24T09:00:00+01:00',
        end_at: '2026-11-24T10:00:00+01:00',
        note: null,
      },
    ]);
    expect(blocks.map((block) => block.id)).toEqual(['early', 'late']);
    expect(blocksForDay(blocks, '2026-11-24').map((block) => block.id)).toEqual(['early']);
    expect(
      blocksByDay(blocks)
        .get('2026-11-26')
        ?.map((block) => block.id)
    ).toEqual(['late']);
  });
});
