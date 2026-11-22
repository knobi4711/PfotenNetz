import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';
import {
  addFavoriteHelper,
  favoriteHelperErrorMessage,
  fetchFavoriteHelpers,
  removeFavoriteHelper,
} from './queries';

interface StubCall {
  table: string;
  method: 'select' | 'upsert' | 'delete';
  values?: unknown;
  options?: unknown;
  filters: string[];
}

function clientWithStubs(result: unknown, tableResult: unknown = { error: null }) {
  const calls: StubCall[] = [];
  const rpc = (name: string) => {
    calls.push({ table: `rpc:${name}`, method: 'select', filters: [] });
    return Promise.resolve(result);
  };
  const builder = (table: string) => {
    const filters: string[] = [];
    const chain = {
      upsert: (values: unknown, options: unknown) => {
        calls.push({ table, method: 'upsert', values, options, filters });
        return Object.assign(Promise.resolve(tableResult), chain);
      },
      delete: () => {
        calls.push({ table, method: 'delete', filters });
        return Object.assign(Promise.resolve(tableResult), chain);
      },
      eq: (column: string, value: unknown) => {
        filters.push(`${column}=${String(value)}`);
        return Object.assign(Promise.resolve(tableResult), chain);
      },
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(tableResult).then(resolve),
    };
    return chain;
  };
  const client = {
    rpc,
    from: (table: string) => builder(table),
  } as unknown as SupabaseClient<Database>;
  return { client, calls };
}

describe('helper favorites', () => {
  it('loads the caller favorites via the privacy-preserving RPC', async () => {
    const favorites = [{ helper_id: 'helper-1', distance_km: 1.2 }];
    const { client, calls } = clientWithStubs({ data: favorites, error: null });

    await expect(fetchFavoriteHelpers(client)).resolves.toEqual(favorites);
    expect(calls).toContainEqual({
      table: 'rpc:list_favorite_helpers',
      method: 'select',
      filters: [],
    });
  });

  it('returns an empty list when no favorites exist', async () => {
    const { client } = clientWithStubs({ data: null, error: null });
    await expect(fetchFavoriteHelpers(client)).resolves.toEqual([]);
  });

  it('does not save the caller id manually; the database defaults it', async () => {
    const { client, calls } = clientWithStubs(null, { error: null });

    await expect(addFavoriteHelper(client, 'helper-1')).resolves.toBeUndefined();
    expect(calls).toContainEqual({
      table: 'helper_favorites',
      method: 'upsert',
      values: { helper_id: 'helper-1' },
      options: { onConflict: 'seeker_id,helper_id', ignoreDuplicates: true },
      filters: [],
    });
  });

  it('removes only the selected helper; RLS limits the row to the caller', async () => {
    const { client, calls } = clientWithStubs(null, { error: null });

    await expect(removeFavoriteHelper(client, 'helper-1')).resolves.toBeUndefined();
    expect(calls).toContainEqual({
      table: 'helper_favorites',
      method: 'delete',
      filters: ['helper_id=helper-1'],
    });
  });

  it('rejects empty helper ids before touching the database', async () => {
    const { client } = clientWithStubs(null);
    await expect(addFavoriteHelper(client, '  ')).rejects.toThrow('Helper-ID fehlt.');
    await expect(removeFavoriteHelper(client, '')).rejects.toThrow('Helper-ID fehlt.');
  });

  it('explains when the remote favorites migration is missing', () => {
    expect(
      favoriteHelperErrorMessage(
        new Error('Could not find the function public.list_favorite_helpers in the schema cache')
      )
    ).toContain('Remote-Migrationen');
    expect(
      favoriteHelperErrorMessage({
        message: 'relation "public.helper_favorites" does not exist',
        code: '42P01',
      })
    ).toContain('Remote-Migrationen');
    expect(favoriteHelperErrorMessage(new Error('Netzwerkfehler'))).toBe('Netzwerkfehler');
  });
});
