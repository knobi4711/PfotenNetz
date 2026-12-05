import type { SupabaseClient } from '@supabase/supabase-js';
import {
  KIEZ_RADIUS_OPTIONS,
  type KiezRadius,
  type NotificationPreferences,
} from '@pfotennetz/shared';
import type { Database } from '../types/database';
import { deleteOwnStorageObjects } from './storage-cleanup';

export { KIEZ_RADIUS_OPTIONS };
export type { KiezRadius, NotificationPreferences };

export type Profile = Database['public']['Tables']['profiles']['Row'] & {
  private_address?: string | null;
};

export interface UpdateOwnProfileInput {
  displayName: string;
  phone: string | null;
  postalCode: string;
  privateAddress: string;
  profileBio?: string | null;
  kiezRadiusKm: KiezRadius;
  notificationPrefs?: NotificationPreferences;
}

async function requireUserId(client: SupabaseClient<Database>): Promise<string> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (user === null) throw new Error('Not authenticated');
  return user.id;
}

export function validateUpdateOwnProfile(input: UpdateOwnProfileInput): string | null {
  if (input.displayName.trim().length < 2) {
    return 'Bitte gib einen Namen mit mindestens zwei Zeichen ein.';
  }
  if (!/^\d{5}$/.test(input.postalCode?.trim() ?? '')) {
    return 'Bitte gib eine gültige fünfstellige Postleitzahl ein.';
  }
  if (input.privateAddress.trim().length < 5 || input.privateAddress.trim().length > 300) {
    return 'Bitte gib eine vollständige Adresse mit 5 bis 300 Zeichen ein.';
  }
  if (input.phone !== null && input.phone !== '' && input.phone.trim().length < 3) {
    return 'Bitte gib eine gültige Telefonnummer ein oder lasse das Feld leer.';
  }
  if (input.profileBio !== undefined && input.profileBio !== null && input.profileBio.length > 500)
    return 'Die Kurzvorstellung darf höchstens 500 Zeichen enthalten.';
  return null;
}

/** Loads the caller's own profile (created at signup by the auth trigger). */
export async function fetchOwnProfile(client: SupabaseClient<Database>): Promise<Profile | null> {
  const userId = await requireUserId(client);
  const { data, error } = await client.from('profiles').select('*').eq('id', userId).maybeSingle();

  if (error) throw error;
  if (data === null) return null;
  const { data: privateAddress, error: addressError } = await client
    .from('private_profile_addresses')
    .select('exact_address')
    .eq('profile_id', userId)
    .maybeSingle();
  if (addressError) throw addressError;
  return { ...data, private_address: privateAddress?.exact_address ?? null };
}

/**
 * Permanently deletes the authenticated user's account, including the files in
 * Storage. The files have to go first: the storage policies resolve ownership
 * through pets, bookings, hazards and sightings, which the RPC removes.
 */
export async function deleteOwnAccount(client: SupabaseClient<Database>): Promise<void> {
  const userId = await requireUserId(client);
  try {
    await deleteOwnStorageObjects(client, userId);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Die zugehörigen Dateien konnten nicht gelöscht werden: ${message}. Bitte versuche es erneut oder fordere die Löschung per E-Mail an.`
    );
  }
  const { error } = await client.rpc('delete_own_account');
  if (error) throw error;
}

/**
 * Updates the caller's own editable profile fields.
 * Only display_name, phone and kiez_radius_km are writable from the app;
 * role, trust_level, email and all server-managed fields stay untouched.
 */
export async function updateOwnProfile(
  client: SupabaseClient<Database>,
  input: UpdateOwnProfileInput
): Promise<Profile> {
  const validationError = validateUpdateOwnProfile(input);
  if (validationError !== null) throw new Error(validationError);

  const userId = await requireUserId(client);
  const phone = input.phone === null || input.phone.trim() === '' ? null : input.phone.trim();
  const newDisplayName = input.displayName.trim();

  // Der Anzeigename ist server-managed (Name = Identität). `rename_own_profile`
  // ist deshalb die einzige Stelle, die ihn setzt; es prüft auch, wie oft das
  // Konto ihn ändern darf. Telefonnummer ist frei editierbar.
  const { data: renamedProfile, error: renameError } = await client.rpc('rename_own_profile', {
    p_display_name: newDisplayName,
  });
  if (renameError) throw renameError;
  void renamedProfile;

  const { error: phoneError } = await client.from('profiles').update({ phone }).eq('id', userId);
  if (phoneError) throw phoneError;

  const { error: addressError } = await client.rpc('save_own_private_address', {
    p_address: input.privateAddress.trim(),
    p_postal_code: input.postalCode.trim(),
  });
  if (addressError) throw addressError;

  const { data, error } = await client
    .from('profiles')
    .update({
      postal_code: input.postalCode.trim(),
      ...(input.profileBio !== undefined ? { profile_bio: input.profileBio?.trim() || null } : {}),
      kiez_radius_km: input.kiezRadiusKm,
      ...(input.notificationPrefs ? { notification_prefs: input.notificationPrefs } : {}),
    })
    .eq('id', userId)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function uploadOwnAvatar(
  client: SupabaseClient<Database>,
  fileData: ArrayBuffer,
  contentType = 'image/jpeg'
): Promise<Profile> {
  const userId = await requireUserId(client);
  const path = `${userId}/avatar.jpg`;
  const upload = await client.storage
    .from('avatars')
    .upload(path, fileData, { contentType, upsert: true });
  if (upload.error) throw upload.error;
  const { data, error } = await client
    .from('profiles')
    .update({ avatar_url: path })
    .eq('id', userId)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}
