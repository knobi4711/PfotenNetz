import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';
import { createCalendarBlock, deleteCalendarBlock, fetchOwnCalendarBlocks } from './queries';

function clientWithStubs(stubs: {
  userId?: string;
  blocks?: unknown[];
  inserted?: unknown[];
  deleted?: unknown[];
}) {
  const inserts: unknown[] = [];
  const deletes: string[] = [];
  const orders: Array<{ column: string; ascending: boolean }> = [];
  const client = {
    auth: {
      getUser: () =>
        Promise.resolve({
          data: { user: stubs.userId === undefined ? null : { id: stubs.userId } },
        }),
    },
    from: (table: string) => {
      expect(table).toBe('calendar_blocks');
      return {
        select: () => ({
          eq: () => ({
            order: (column: string, options: { ascending: boolean }) => {
              orders.push({ column, ascending: options.ascending });
              return Promise.resolve({ data: stubs.blocks ?? [], error: null });
            },
          }),
        }),
        insert: (values: unknown) => {
          inserts.push(values);
          stubs.inserted?.push(values);
          return {
            select: () => ({
              single: () =>
                Promise.resolve({
                  data: { id: 'block-new', ...(values as object) },
                  error: null,
                }),
            }),
          };
        },
        delete: () => {
          const chain = {
            eq: (column: string, value: string) => {
              if (column === 'id') deletes.push(value);
              stubs.deleted?.push({ column, value });
              return chain;
            },
            then: (resolve: (value: { error: null }) => unknown) =>
              Promise.resolve({ error: null }).then(resolve),
          };
          return chain;
        },
      };
    },
  } as unknown as SupabaseClient<Database>;
  return { client, inserts, deletes, orders };
}

describe('calendar block queries', () => {
  it('loads only the caller blocks, earliest first', async () => {
    const { client, orders } = clientWithStubs({
      userId: 'user-1',
      blocks: [{ id: 'block-1' }],
    });
    await expect(fetchOwnCalendarBlocks(client)).resolves.toEqual([{ id: 'block-1' }]);
    expect(orders).toEqual([{ column: 'start_at', ascending: true }]);
  });

  it('requires authentication', async () => {
    const { client } = clientWithStubs({});
    await expect(fetchOwnCalendarBlocks(client)).rejects.toThrow('Not authenticated');
  });

  it('creates a block without a reason and stores no note', async () => {
    const { client, inserts } = clientWithStubs({ userId: 'user-1' });
    const block = await createCalendarBlock(client, {
      startAt: '2026-11-24T09:00:00.000Z',
      endAt: '2026-11-24T18:00:00.000Z',
      note: '   ',
    });
    expect(inserts[0]).toEqual({
      profile_id: 'user-1',
      start_at: '2026-11-24T09:00:00.000Z',
      end_at: '2026-11-24T18:00:00.000Z',
      note: null,
    });
    expect(block).toMatchObject({ profile_id: 'user-1', note: null });
  });

  it('keeps an optional note', async () => {
    const { client, inserts } = clientWithStubs({ userId: 'user-1' });
    await createCalendarBlock(client, {
      startAt: '2026-11-24T09:00:00.000Z',
      endAt: '2026-11-24T18:00:00.000Z',
      note: 'Urlaub',
    });
    expect(inserts[0]).toMatchObject({ note: 'Urlaub' });
  });

  it('rejects an invalid range before inserting', async () => {
    const { client, inserts } = clientWithStubs({ userId: 'user-1' });
    await expect(
      createCalendarBlock(client, {
        startAt: '2026-11-24T18:00:00.000Z',
        endAt: '2026-11-24T09:00:00.000Z',
      })
    ).rejects.toThrow('Das Ende muss nach dem Beginn liegen.');
    expect(inserts).toHaveLength(0);
  });

  it('deletes by id and profile', async () => {
    const deleted: Array<{ column: string; value: string }> = [];
    const { client } = clientWithStubs({ userId: 'user-1', deleted });
    await deleteCalendarBlock(client, 'block-1');
    expect(deleted).toEqual([
      { column: 'id', value: 'block-1' },
      { column: 'profile_id', value: 'user-1' },
    ]);
  });
});
