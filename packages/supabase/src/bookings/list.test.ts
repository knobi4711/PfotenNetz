import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';
import { fetchBookingsForUser, filterBookingsByScope, type BookingWithRelations } from './queries';

interface OrderCall {
  column: string;
  ascending: boolean;
  nullsFirst?: boolean;
}

interface ListChainMock {
  select: (columns: string) => ListChainMock;
  eq: (column: string, value: string) => ListChainMock;
  in: (column: string, values: string[]) => ListChainMock;
  maybeSingle: () => Promise<{ data: unknown; error: null }>;
  order: (column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) => ListChainMock;
  then: (onfulfilled: (value: { data: unknown; error: null }) => unknown) => Promise<unknown>;
}

function createListMock(rows: Record<string, unknown>[]) {
  const fromTables: string[] = [];
  const orderCalls: OrderCall[] = [];
  const builder: ListChainMock = {
    select: (_columns: string) => builder,
    eq: (_column: string, _value: string) => builder,
    in: (_column: string, _values: string[]) => builder,
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    order: (column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) => {
      orderCalls.push({
        column,
        ascending: options?.ascending ?? true,
        ...(options?.nullsFirst === undefined ? {} : { nullsFirst: options.nullsFirst }),
      });
      return builder;
    },
    then: (onfulfilled: (value: { data: unknown; error: null }) => unknown) =>
      Promise.resolve().then(() => onfulfilled({ data: rows, error: null })),
  };
  const client = {
    from: (table: string) => {
      fromTables.push(table);
      return builder;
    },
  };
  return {
    client: client as unknown as SupabaseClient<Database>,
    fromTables,
    orderCalls,
  };
}

describe('fetchBookingsForUser', () => {
  it('loads bookings newest first without client-side user filtering (RLS scopes)', async () => {
    const rows = [
      { id: 'booking-2', booking_number: 'BK-2' },
      { id: 'booking-1', booking_number: 'BK-1' },
    ];
    const { client, fromTables, orderCalls } = createListMock(rows);

    const bookings = await fetchBookingsForUser(client);

    expect(bookings).toHaveLength(2);
    expect(bookings[0]).toMatchObject({ id: 'booking-2', meeting_address: null });
    expect(fromTables).toEqual([
      'bookings',
      'booking_private_locations',
      'private_profile_addresses',
      'booking_private_locations',
      'private_profile_addresses',
    ]);
    expect(orderCalls).toEqual([{ column: 'start_at', ascending: false, nullsFirst: false }]);
  });

  it('resolves to an empty list when there are no bookings', async () => {
    const { client } = createListMock([]);

    await expect(fetchBookingsForUser(client)).resolves.toEqual([]);
  });

  it('archives ended requests regardless of helper assignment', () => {
    const now = Date.parse('2026-10-12T12:00:00.000Z');
    const openWithoutHelper = {
      status: 'requested',
      helper_id: null,
      end_at: '2026-10-12T11:59:59.000Z',
    } as unknown as BookingWithRelations;
    const assignedRequest = {
      status: 'confirmed',
      helper_id: 'helper-1',
      end_at: '2026-10-12T11:59:59.000Z',
    } as unknown as BookingWithRelations;

    expect(filterBookingsByScope([openWithoutHelper], 'archive', now)).toHaveLength(1);
    expect(filterBookingsByScope([openWithoutHelper], 'active', now)).toHaveLength(0);
    expect(filterBookingsByScope([assignedRequest], 'archive', now)).toHaveLength(1);
    expect(filterBookingsByScope([assignedRequest], 'active', now)).toHaveLength(0);
  });

  it('moves completed and cancelled bookings to the archive after three days', () => {
    const now = Date.parse('2026-10-12T12:00:00.000Z');
    const archived = {
      status: 'completed',
      end_at: '2026-10-08T10:00:00.000Z',
      closed_at: '2026-10-08T11:59:59.000Z',
      updated_at: '2026-10-12T11:00:00.000Z',
    } as unknown as BookingWithRelations;
    const recent = {
      status: 'completed',
      end_at: '2026-10-13T12:00:00.000Z',
      closed_at: '2026-10-09T12:00:01.000Z',
      updated_at: '2026-10-12T11:00:00.000Z',
    } as unknown as BookingWithRelations;
    const cancelled = {
      status: 'cancelled',
      end_at: '2026-10-08T10:00:00.000Z',
      closed_at: '2026-10-08T12:00:00.000Z',
      cancelled_at: '2026-10-08T12:00:00.000Z',
      updated_at: '2026-10-12T11:00:00.000Z',
    } as unknown as BookingWithRelations;

    expect(filterBookingsByScope([archived], 'archive', now)).toHaveLength(1);
    expect(filterBookingsByScope([archived], 'active', now)).toHaveLength(0);
    expect(filterBookingsByScope([recent], 'active', now)).toHaveLength(1);
    expect(filterBookingsByScope([cancelled], 'archive', now)).toHaveLength(1);
  });

  it('archives flexible requests by the end of their date range', () => {
    const now = Date.parse('2026-10-12T12:00:00.000Z');
    const ended = {
      status: 'requested',
      helper_id: null,
      start_at: '2026-10-10T00:00:00.000Z',
      end_at: '2026-10-11T21:59:00.000Z',
      time_mode: 'flexible',
    } as unknown as BookingWithRelations;
    const upcoming = {
      status: 'requested',
      helper_id: null,
      start_at: '2026-10-13T00:00:00.000Z',
      end_at: '2026-10-14T21:59:00.000Z',
      time_mode: 'flexible',
    } as unknown as BookingWithRelations;

    expect(filterBookingsByScope([ended], 'active', now)).toHaveLength(0);
    expect(filterBookingsByScope([ended], 'archive', now)).toHaveLength(1);
    expect(filterBookingsByScope([upcoming], 'active', now)).toHaveLength(1);
    expect(filterBookingsByScope([upcoming], 'archive', now)).toHaveLength(0);
  });
});
