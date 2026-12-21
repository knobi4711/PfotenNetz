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

/** Bucket for profile photos (private, owner resolved via the first path segment). */
export const PROFILE_PHOTO_BUCKET = 'profile-photos';
/** Public legacy bucket that holds photos uploaded before the switch. */
const LEGACY_PROFILE_PHOTO_BUCKET = 'avatars';

/**
 * Signed URLs for profile photos.
 *
 * The expiry is rounded up to a fixed window instead of "now + 1h". Supabase
 * derives the token from (path, expiresAt), so equal windows produce equal
 * URLs. React Query can then treat the result as stable data and re-renders no
 * longer mint a new signature on every render.
 */
const PROFILE_PHOTO_URL_WINDOW_SECONDS = 3600;
const PROFILE_PHOTO_URL_WINDOW_MS = PROFILE_PHOTO_URL_WINDOW_SECONDS * 1000;

export async function uploadOwnAvatar(
  client: SupabaseClient<Database>,
  fileData: ArrayBuffer,
  contentType = 'image/jpeg'
): Promise<Profile> {
  const userId = await requireUserId(client);
  const path = `${userId}/avatar.jpg`;
  const upload = await client.storage
    .from(PROFILE_PHOTO_BUCKET)
    .upload(path, fileData, { contentType, upsert: true });
  if (upload.error) throw upload.error;
  // `avatar_updated_at` versions the signed URL. Without it every photo keeps
  // the same URL (`{user}/avatar.jpg`), and devices keep showing the cached old
  // picture even though the upload succeeded.
  const { data, error } = await client
    .from('profiles')
    .update({ avatar_url: path, avatar_updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export interface ProfilePhotoSource {
  /** Stored path in `profile-photos`, e.g. "user-id/avatar.jpg". */
  path: string | null | undefined;
  /**
   * When the photo was last replaced (`avatar_updated_at`). Part of the signed
   * URL, so a new upload produces a new URL and no client cache can serve the
   * previous picture.
   */
  version?: string | null | undefined;
}

/**
 * Resolves the display URL for a stored profile photo path.
 *
 * Profile photos live in the private `profile-photos` bucket and are shown via
 * signed URLs. Photos uploaded before the bucket switch still exist only in the
 * public `avatars` bucket; they keep working through the public URL fallback.
 */
export async function resolveProfilePhotoUrl(
  client: SupabaseClient<Database>,
  avatarPath: string | null | undefined,
  version?: string | null
): Promise<string | null> {
  if (avatarPath === null || avatarPath === undefined || avatarPath.trim() === '') return null;
  const urls = await resolveProfilePhotoUrls(client, [
    { path: avatarPath, version: version ?? null },
  ]);
  return urls[avatarPath] ?? null;
}

/** Fixed expiry for the current signing window (see `PROFILE_PHOTO_URL_WINDOW_MS`). */
function profilePhotoWindowEndsAt(nowMs: number): number {
  return Math.ceil(nowMs / PROFILE_PHOTO_URL_WINDOW_MS) * PROFILE_PHOTO_URL_WINDOW_MS;
}

/**
 * Appends the photo version to a signed URL.
 *
 * The signed token only covers the object path, so an extra query parameter is
 * ignored by Storage but makes the URL unique per upload. Image caches (the
 * React Native/Expo cache and the CDN) key on the full URL, so a replaced photo
 * is fetched fresh instead of showing the previous device-cached image.
 */
function withPhotoVersion(url: string, version: string | null | undefined): string {
  if (!version) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}v=${encodeURIComponent(version)}`;
}

/**
 * Resolves display URLs for many profile photo paths at once (helper search,
 * community, marketplace). Unknown or legacy-only paths fall back to the public
 * `avatars` bucket, exactly like `resolveProfilePhotoUrl`.
 */
export async function resolveProfilePhotoUrls(
  client: SupabaseClient<Database>,
  photos: readonly ProfilePhotoSource[]
): Promise<Record<string, string>> {
  const versions = new Map<string, string | null>();
  for (const photo of photos) {
    if (!photo.path || photo.path.trim() === '') continue;
    const existing = versions.get(photo.path);
    if (existing === undefined || (existing === null && photo.version)) {
      versions.set(photo.path, photo.version ?? null);
    }
  }
  const paths = [...versions.keys()];
  if (paths.length === 0) return {};

  const nowMs = Date.now();
  const expiresIn = Math.max(Math.ceil((profilePhotoWindowEndsAt(nowMs) - nowMs) / 1000), 60);
  const signed =
    paths.length === 1
      ? await client.storage
          .from(PROFILE_PHOTO_BUCKET)
          .createSignedUrl(paths[0]!, expiresIn)
          .then((result) =>
            result.error === null
              ? { data: [{ path: paths[0]!, signedUrl: result.data.signedUrl }], error: null }
              : { data: [], error: result.error }
          )
      : await client.storage.from(PROFILE_PHOTO_BUCKET).createSignedUrls(paths, expiresIn);
  const urls: Record<string, string> = {};
  for (const path of paths) {
    const entry = signed.data?.find((candidate) => candidate.path === path);
    const base =
      signed.error === null && entry?.signedUrl
        ? entry.signedUrl
        : client.storage.from(LEGACY_PROFILE_PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
    urls[path] = withPhotoVersion(base, versions.get(path));
  }
  return urls;
}
