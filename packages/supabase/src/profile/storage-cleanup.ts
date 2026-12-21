import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

const PAGE_SIZE = 100;

/**
 * Lists every object below `prefix` (recursively) and returns full object paths.
 * `storage.list` only returns the immediate children; folders have `id === null`.
 */
async function collectObjectPaths(
  client: SupabaseClient<Database>,
  bucket: string,
  prefix: string
): Promise<string[]> {
  const files: string[] = [];
  const folders = [prefix];

  while (folders.length > 0) {
    const folder = folders.pop();
    if (folder === undefined) continue;
    let offset = 0;

    while (true) {
      const { data, error } = await client.storage.from(bucket).list(folder, {
        limit: PAGE_SIZE,
        offset,
        sortBy: { column: 'name', order: 'asc' },
      });
      if (error) throw error;
      const entries = data ?? [];

      for (const entry of entries) {
        const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
        if (entry.id === null) folders.push(path);
        else files.push(path);
      }

      if (entries.length < PAGE_SIZE) break;
      offset += entries.length;
    }
  }

  return files;
}

/** Removes all objects below a folder in batches (Storage API). */
async function removePrefix(
  client: SupabaseClient<Database>,
  bucket: string,
  prefix: string
): Promise<void> {
  const paths = await collectObjectPaths(client, bucket, prefix);
  for (let index = 0; index < paths.length; index += PAGE_SIZE) {
    const { error } = await client.storage
      .from(bucket)
      .remove(paths.slice(index, index + PAGE_SIZE));
    if (error) throw error;
  }
}

/**
 * Deletes the caller's files from every Storage bucket.
 *
 * Must run while the account (and therefore its pets, bookings, hazards and
 * sightings) still exists, because the Storage policies resolve ownership via
 * those rows. Call this before `delete_own_account`.
 */
export async function deleteOwnStorageObjects(
  client: SupabaseClient<Database>,
  userId: string
): Promise<void> {
  // Owner-id prefixed buckets (legacy avatar path included).
  await removePrefix(client, 'profile-photos', userId);
  await removePrefix(client, 'avatars', userId);
  await removePrefix(client, 'verification-docs', userId);
  await removePrefix(client, 'pet-photos', userId);

  // Chat media: {bookingId}/{senderId}/...
  const { data: bookings, error: bookingError } = await client
    .from('bookings')
    .select('id')
    .or(`seeker_id.eq.${userId},helper_id.eq.${userId}`);
  if (bookingError) throw bookingError;
  for (const booking of bookings ?? []) {
    await removePrefix(client, 'booking-chat-media', `${booking.id}/${userId}`);
  }

  // Hazard photos: {hazardId}/...
  const { data: hazards, error: hazardError } = await client
    .from('hazards')
    .select('id')
    .eq('reporter_id', userId);
  if (hazardError) throw hazardError;
  for (const hazard of hazards ?? []) {
    await removePrefix(client, 'hazard-photos', hazard.id);
  }

  // Sighting photos: {sightingId}/...
  const { data: sightings, error: sightingError } = await client
    .from('missing_pet_sightings')
    .select('id')
    .eq('reporter_id', userId);
  if (sightingError) throw sightingError;
  for (const sighting of sightings ?? []) {
    await removePrefix(client, 'missing-pet-photos', sighting.id);
  }
}
