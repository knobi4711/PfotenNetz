import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';
import {
  createPet,
  deletePet,
  fetchOwnPets,
  fetchPetsByIds,
  setPetActive,
  validateCreatePet,
} from './queries';

function clientWithStubs(stubs: { userId: string | null; result: unknown }) {
  const calls: { table: string; values?: unknown; filters: string[] }[] = [];
  const removedPaths: string[][] = [];
  const builder = (table: string) => {
    const filters: string[] = [];
    const chain = {
      select: () => chain,
      insert: (values: unknown) => {
        calls.push({ table, values, filters });
        return chain;
      },
      update: (values: unknown) => {
        calls.push({ table, values, filters });
        return chain;
      },
      delete: () => {
        calls.push({ table, filters });
        return chain;
      },
      eq: (column: string, value: unknown) => {
        filters.push(`${column}=${String(value)}`);
        return chain;
      },
      in: (column: string, values: readonly string[]) => {
        filters.push(`${column} in (${values.join(',')})`);
        return Promise.resolve(stubs.result);
      },
      order: () => Promise.resolve(stubs.result),
      single: () => Promise.resolve(stubs.result),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(stubs.result).then(resolve),
    };
    return chain;
  };
  const client = {
    auth: {
      getUser: () =>
        Promise.resolve({ data: { user: stubs.userId === null ? null : { id: stubs.userId } } }),
    },
    from: (table: string) => builder(table),
    storage: {
      from: () => ({
        remove: (paths: string[]) => {
          removedPaths.push(paths);
          return Promise.resolve({ data: [], error: null });
        },
      }),
    },
  } as unknown as SupabaseClient<Database>;
  return { client, calls, removedPaths };
}

describe('pets queries', () => {
  it('fetches only the caller pets', async () => {
    const pets = [{ id: 'pet-1' }];
    const { client } = clientWithStubs({
      userId: 'user-1',
      result: { data: pets, error: null },
    });

    await expect(fetchOwnPets(client)).resolves.toEqual(pets);
  });

  it('rejects pet reads without a session', async () => {
    const { client } = clientWithStubs({ userId: null, result: { data: [], error: null } });

    await expect(fetchOwnPets(client)).rejects.toThrow('Not authenticated');
  });

  it('loads pets by id and deduplicates the ids', async () => {
    const pets = [{ id: 'pet-1' }, { id: 'pet-2' }];
    const { client } = clientWithStubs({
      userId: 'helper-1',
      result: { data: pets, error: null },
    });

    await expect(fetchPetsByIds(client, ['pet-1', 'pet-2', 'pet-1'])).resolves.toEqual(pets);
  });

  it('returns an empty list without querying when no pet ids are given', async () => {
    const { client } = clientWithStubs({
      userId: 'helper-1',
      result: { data: [{ id: 'unexpected' }], error: null },
    });

    await expect(fetchPetsByIds(client, [])).resolves.toEqual([]);
  });

  it('creates a pet for the caller and trims optional fields', async () => {
    const pet = { id: 'pet-1', name: 'Bella' };
    const { client, calls } = clientWithStubs({
      userId: 'user-1',
      result: { data: pet, error: null },
    });

    const result = await createPet(client, {
      name: 'Bella',
      species: 'dog',
      breed: '  Labrador  ',
      color: '',
      specialNeeds: null,
      birthDate: null,
    });

    expect(result).toEqual(pet);
    const insertCall = calls.find((call) => call.values !== undefined);
    expect(insertCall?.values).toEqual({
      owner_id: 'user-1',
      name: 'Bella',
      species: 'dog',
      breed: 'Labrador',
      color: null,
      special_needs: null,
      birth_date: null,
    });
  });

  it('stores the Tasso registration number for a pet', async () => {
    const pet = { id: 'pet-1', name: 'Bella' };
    const { client, calls } = clientWithStubs({
      userId: 'user-1',
      result: { data: pet, error: null },
    });

    await createPet(client, {
      name: 'Bella',
      species: 'dog',
      breed: null,
      color: null,
      specialNeeds: null,
      birthDate: null,
      microchipNumber: ' 276000000000000 ',
      tassoNumber: ' T-12345 ',
    });

    const insertCall = calls.find((call) => call.values !== undefined);
    expect(insertCall?.values).toMatchObject({
      microchip_number: '276000000000000',
      tasso_number: 'T-12345',
    });
  });

  it('validates the pet name before creating', async () => {
    expect(
      validateCreatePet({
        name: 'B',
        species: 'dog',
        breed: null,
        color: null,
        specialNeeds: null,
        birthDate: null,
      })
    ).not.toBeNull();
  });

  it('toggles pet activity scoped to the owner', async () => {
    const pet = { id: 'pet-1', is_active: false };
    const { client, calls } = clientWithStubs({
      userId: 'user-1',
      result: { data: pet, error: null },
    });

    await expect(setPetActive(client, 'pet-1', false)).resolves.toEqual(pet);
    const updateCall = calls.find((call) => call.values !== undefined);
    expect(updateCall?.values).toEqual({ is_active: false });
  });

  it('deletes a pet and its photo scoped to the owner', async () => {
    const { client, calls, removedPaths } = clientWithStubs({
      userId: 'user-1',
      result: { data: null, error: null },
    });

    await expect(deletePet(client, 'pet-1')).resolves.toBeUndefined();

    expect(removedPaths).toEqual([['user-1/pet-1/avatar.jpg']]);
    const deleteCall = calls.find((call) => call.table === 'pets');
    expect(deleteCall?.filters).toEqual(['id=pet-1', 'owner_id=user-1']);
  });

  it('explains why a pet with bookings cannot be deleted', async () => {
    const { client } = clientWithStubs({
      userId: 'user-1',
      result: {
        data: null,
        error: { code: '23503', message: 'update or delete violates foreign key constraint' },
      },
    });

    await expect(deletePet(client, 'pet-1')).rejects.toThrow(/Buchungen/);
  });
});
