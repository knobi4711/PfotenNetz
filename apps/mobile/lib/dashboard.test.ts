import { describe, expect, it } from 'vitest';
import type { BookingWithRelations } from '@pfotennetz/supabase';
import {
  canHideMoreDashboardSections,
  dashboardSectionIds,
  defaultDashboardOrder,
  highlightHeadings,
  moveDashboardSection,
  normalizeDashboardHidden,
  normalizeDashboardOrder,
  selectBookingPreview,
  selectHighlightedBooking,
  toggleDashboardSectionHidden,
  visibleDashboardSections,
  type DashboardSectionId,
} from './dashboard';

const NOW = new Date('2026-09-22T08:00:00.000Z');

function booking(
  id: string,
  status: string,
  start_at: string,
  end_at?: string
): BookingWithRelations {
  return {
    id,
    status,
    start_at,
    end_at: end_at ?? new Date(new Date(start_at).getTime() + 60 * 60 * 1000).toISOString(),
    booking_number: `BK-${id}`,
    type: 'walk',
    pet: { id: 'pet-1', name: 'Bella', species: 'dog' },
    seekerProfile: null,
    helperProfile: null,
  } as unknown as BookingWithRelations;
}

describe('selectHighlightedBooking', () => {
  it('prefers in_progress over confirmed and requested', () => {
    const list = [
      booking('c1', 'confirmed', '2026-09-23T10:00:00.000Z'),
      booking('p1', 'in_progress', '2026-09-22T07:00:00.000Z'),
      booking('r1', 'requested', '2026-09-24T10:00:00.000Z'),
    ];
    const result = selectHighlightedBooking(list, NOW);
    expect(result?.booking.id).toBe('p1');
    expect(result?.kind).toBe('current');
    expect(highlightHeadings[result?.kind ?? 'current']).toBe('Aktuelle Betreuung');
  });

  it('selects the earliest future confirmed booking', () => {
    const list = [
      booking('c2', 'confirmed', '2026-09-26T10:00:00.000Z'),
      booking('c1', 'confirmed', '2026-09-23T10:00:00.000Z'),
    ];
    const result = selectHighlightedBooking(list, NOW);
    expect(result?.booking.id).toBe('c1');
    expect(result?.kind).toBe('upcoming');
    expect(highlightHeadings[result?.kind ?? 'upcoming']).toBe('Nächste Betreuung');
  });

  it('treats a confirmed booking with a running care window as current', () => {
    const list = [
      booking('running', 'confirmed', '2026-09-22T07:00:00.000Z', '2026-09-22T12:00:00.000Z'),
      booking('later', 'confirmed', '2026-09-23T10:00:00.000Z'),
    ];
    const result = selectHighlightedBooking(list, NOW);
    expect(result?.booking.id).toBe('running');
    expect(result?.kind).toBe('current');
  });

  it('treats a requested booking that already started but has not ended as open', () => {
    const list = [
      booking('open', 'requested', '2026-09-22T07:00:00.000Z', '2026-09-25T12:00:00.000Z'),
    ];
    const result = selectHighlightedBooking(list, NOW);
    expect(result?.booking.id).toBe('open');
    expect(result?.kind).toBe('open');
  });

  it('falls back to requested with the "Offene Anfrage" heading', () => {
    const list = [booking('r1', 'requested', '2026-09-24T10:00:00.000Z')];
    const result = selectHighlightedBooking(list, NOW);
    expect(result?.booking.id).toBe('r1');
    expect(result?.kind).toBe('open');
    expect(highlightHeadings[result?.kind ?? 'open']).toBe('Offene Anfrage');
  });

  it('ignores past bookings', () => {
    const list = [
      booking('c1', 'confirmed', '2026-09-20T10:00:00.000Z'),
      booking('r1', 'requested', '2026-09-21T10:00:00.000Z'),
    ];
    expect(selectHighlightedBooking(list, NOW)).toBeNull();
  });

  it('never highlights completed, cancelled or disputed bookings', () => {
    const list = [
      booking('done', 'completed', '2026-09-30T10:00:00.000Z'),
      booking('cancel', 'cancelled', '2026-09-30T10:00:00.000Z'),
      booking('dispute', 'disputed', '2026-09-30T10:00:00.000Z'),
    ];
    expect(selectHighlightedBooking(list, NOW)).toBeNull();
  });

  it('returns null for an empty list', () => {
    expect(selectHighlightedBooking([], NOW)).toBeNull();
  });

  it('does not mutate the input array', () => {
    const list = [
      booking('c2', 'confirmed', '2026-09-26T10:00:00.000Z'),
      booking('c1', 'confirmed', '2026-09-23T10:00:00.000Z'),
    ];
    const before = list.map((b) => b.id);
    selectHighlightedBooking(list, NOW);
    expect(list.map((b) => b.id)).toEqual(before);
  });
});

describe('selectBookingPreview', () => {
  it('returns at most 3 bookings', () => {
    const list = [
      booking('r1', 'requested', '2026-09-23T10:00:00.000Z'),
      booking('r2', 'requested', '2026-09-24T10:00:00.000Z'),
      booking('r3', 'requested', '2026-09-25T10:00:00.000Z'),
      booking('r4', 'requested', '2026-09-26T10:00:00.000Z'),
      booking('r5', 'requested', '2026-09-27T10:00:00.000Z'),
    ];
    const preview = selectBookingPreview(list, { now: NOW });
    expect(preview).toHaveLength(3);
  });

  it('excludes the highlighted booking from the preview', () => {
    const list = [
      booking('c1', 'confirmed', '2026-09-23T10:00:00.000Z'),
      booking('c2', 'confirmed', '2026-09-24T10:00:00.000Z'),
    ];
    const highlighted = selectHighlightedBooking(list, NOW);
    const preview = selectBookingPreview(list, { now: NOW });
    expect(highlighted?.booking.id).toBe('c1');
    expect(preview.map((b) => b.id)).toEqual(['c2']);
  });

  it('keeps a running confirmed booking in the preview', () => {
    const list = [
      booking('current', 'in_progress', '2026-09-22T07:00:00.000Z', '2026-09-22T12:00:00.000Z'),
      booking('running', 'confirmed', '2026-09-22T07:30:00.000Z', '2026-09-22T13:00:00.000Z'),
    ];
    const preview = selectBookingPreview(list, { now: NOW });
    expect(preview.map((b) => b.id)).toEqual(['running']);
  });

  it('excludes confirmed bookings whose care window already ended', () => {
    const list = [
      booking('ended', 'confirmed', '2026-09-20T07:00:00.000Z', '2026-09-21T07:00:00.000Z'),
    ];
    expect(selectBookingPreview(list, { now: NOW })).toEqual([]);
  });

  it('returns an empty preview for an empty list', () => {
    expect(selectBookingPreview([], { now: NOW })).toEqual([]);
  });

  it('does not mutate the input array', () => {
    const list = [
      booking('r2', 'requested', '2026-09-24T10:00:00.000Z'),
      booking('r1', 'requested', '2026-09-23T10:00:00.000Z'),
    ];
    const before = list.map((b) => b.id);
    selectBookingPreview(list, { now: NOW });
    expect(list.map((b) => b.id)).toEqual(before);
  });
});

describe('dashboard section order', () => {
  it('default order contains every section exactly once', () => {
    expect([...defaultDashboardOrder].sort()).toEqual([...dashboardSectionIds].sort());
  });

  it('keeps a stored order as-is when it is complete', () => {
    const stored = [...defaultDashboardOrder].reverse();
    expect(normalizeDashboardOrder(stored)).toEqual(stored);
  });

  it('drops unknown and duplicate entries', () => {
    expect(
      normalizeDashboardOrder(['requests', 'unknown', 'requests', 42, null, 'weather'])
    ).toEqual([
      'requests',
      'weather',
      'members',
      'bookings',
      'safety',
      'community',
      'missing',
      'timebank',
    ]);
  });

  it('appends sections that are missing from older versions', () => {
    const order = normalizeDashboardOrder(['missing', 'timebank']);
    expect(order.slice(0, 2)).toEqual(['missing', 'timebank']);
    expect(order).toHaveLength(dashboardSectionIds.length);
  });

  it('falls back to the default order for malformed data', () => {
    expect(normalizeDashboardOrder(undefined)).toEqual([...defaultDashboardOrder]);
    expect(normalizeDashboardOrder({ order: ['requests'] })).toEqual([...defaultDashboardOrder]);
    expect(normalizeDashboardOrder('requests')).toEqual([...defaultDashboardOrder]);
  });

  it('moves a section down and up', () => {
    const order = [...defaultDashboardOrder];
    const down = moveDashboardSection(order, 0, 2);
    expect(down.slice(0, 3)).toEqual([order[1], order[2], order[0]]);
    const up = moveDashboardSection(order, 3, 0);
    expect(up.slice(0, 4)).toEqual([order[3], order[0], order[1], order[2]]);
  });

  it('ignores out-of-range moves and does not mutate the input', () => {
    const order = [...defaultDashboardOrder];
    const before = [...order];
    expect(moveDashboardSection(order, 0, 0)).toEqual(order);
    expect(moveDashboardSection(order, -1, 2)).toEqual(order);
    expect(moveDashboardSection(order, 2, dashboardSectionIds.length)).toEqual(order);
    expect(order).toEqual(before);
  });
});

describe('dashboard section visibility', () => {
  it('hides nothing by default', () => {
    expect(normalizeDashboardHidden(undefined)).toEqual([]);
    expect(normalizeDashboardHidden(null)).toEqual([]);
  });

  it('keeps known hidden sections in the canonical order', () => {
    expect(normalizeDashboardHidden(['requests', 'unknown', 'weather', 'requests', 42])).toEqual([
      'weather',
      'requests',
    ]);
  });

  it('falls back to nothing hidden for malformed data', () => {
    expect(normalizeDashboardHidden({ hidden: ['weather'] })).toEqual([]);
    expect(normalizeDashboardHidden('weather')).toEqual([]);
  });

  it('hides and shows a section again', () => {
    const hidden = toggleDashboardSectionHidden([], 'weather');
    expect(hidden).toEqual(['weather']);
    expect(toggleDashboardSectionHidden(hidden, 'weather')).toEqual([]);
  });

  it('keeps at least one section visible', () => {
    const allButOne = dashboardSectionIds.filter((id) => id !== 'requests');
    expect(canHideMoreDashboardSections(allButOne)).toBe(false);
    expect(toggleDashboardSectionHidden(allButOne, 'requests')).toEqual([...allButOne]);
    expect(canHideMoreDashboardSections([])).toBe(true);
  });

  it('does not mutate the input', () => {
    const hidden: DashboardSectionId[] = ['weather'];
    toggleDashboardSectionHidden(hidden, 'weather');
    toggleDashboardSectionHidden(hidden, 'requests');
    expect(hidden).toEqual(['weather']);
  });

  it('renders the visible sections in the user order', () => {
    const order = [...defaultDashboardOrder].reverse();
    const visible = visibleDashboardSections(order, ['weather', 'requests']);
    expect(visible).toEqual(order.filter((id) => id !== 'weather' && id !== 'requests'));
    expect(visibleDashboardSections(order, [])).toEqual(order);
  });
});
