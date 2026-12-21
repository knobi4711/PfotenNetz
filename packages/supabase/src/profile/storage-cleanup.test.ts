import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';
import { deleteOwnStorageObjects } from './storage-cleanup';

type Entry = { name: string; id: string | null };

function fakeClient(
  files: Record<string, Record<string, Entry[]>>,
  tables: Record<string, object[]>
) {
  const removed: string[] = [];

  const client = {
    storage: {
      from: (bucket: string) => ({
        list: async (folder: string) => ({
          data: files[bucket]?.[folder] ?? [],
          error: null,
        }),
        remove: async (paths: string[]) => {
          removed.push(...paths.map((path) => `${bucket}:${path}`));
          return { data: [], error: null };
        },
      }),
    },
    from: (table: string) => {
      const builder = {
        select: () => builder,
        or: () => builder,
        eq: () => builder,
        then: (resolve: (value: { data: object[]; error: null }) => unknown) =>
          resolve({ data: tables[table] ?? [], error: null }),
      };
      return builder;
    },
  };

  return { client: client as unknown as SupabaseClient<Database>, removed };
}

describe('deleteOwnStorageObjects', () => {
  it('removes files from every bucket used by the account', async () => {
    const { client, removed } = fakeClient(
      {
        avatars: { '': [{ name: 'u1', id: null }], u1: [{ name: 'avatar.jpg', id: 'a' }] },
        'profile-photos': {
          '': [{ name: 'u1', id: null }],
          u1: [{ name: 'avatar.jpg', id: 'ap' }],
        },
        'verification-docs': { u1: [{ name: 'id.pdf', id: 'v' }] },
        'pet-photos': {
          '': [{ name: 'u1', id: null }],
          u1: [{ name: 'pet-1', id: null }],
          'u1/pet-1': [{ name: 'avatar.jpg', id: 'p' }],
        },
        'booking-chat-media': {
          'booking-1/u1': [{ name: 'image-1.jpg', id: 'c' }],
        },
        'hazard-photos': {
          'hazard-1': [{ name: 'report.jpg', id: 'h' }],
        },
        'missing-pet-photos': {
          'sighting-1': [{ name: 'sighting.jpg', id: 's' }],
        },
      },
      {
        bookings: [{ id: 'booking-1' }],
        hazards: [{ id: 'hazard-1' }],
        missing_pet_sightings: [{ id: 'sighting-1' }],
      }
    );

    await deleteOwnStorageObjects(client, 'u1');

    expect(removed).toEqual(
      expect.arrayContaining([
        'profile-photos:u1/avatar.jpg',
        'avatars:u1/avatar.jpg',
        'verification-docs:u1/id.pdf',
        'pet-photos:u1/pet-1/avatar.jpg',
        'booking-chat-media:booking-1/u1/image-1.jpg',
        'hazard-photos:hazard-1/report.jpg',
        'missing-pet-photos:sighting-1/sighting.jpg',
      ])
    );
    expect(removed).toHaveLength(7);
  });

  it('does nothing when the account has no files', async () => {
    const { client, removed } = fakeClient({}, {});
    await deleteOwnStorageObjects(client, 'u1');
    expect(removed).toEqual([]);
  });
});
