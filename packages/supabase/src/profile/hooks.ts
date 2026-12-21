import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { getSupabaseClient } from '../client/createClient';
import { profileKeys } from './keys';
import { statsKeys } from '../stats/keys';
import {
  fetchOwnProfile,
  deleteOwnAccount,
  updateOwnProfile,
  uploadOwnAvatar,
  resolveProfilePhotoUrl,
  resolveProfilePhotoUrls,
  type Profile,
  type UpdateOwnProfileInput,
} from './queries';

/** The caller's own profile. */
export function useOwnProfile(options?: {
  enabled?: boolean;
}): UseQueryResult<Profile | null, Error> {
  const client = getSupabaseClient();
  return useQuery({
    queryKey: profileKeys.own,
    queryFn: () => fetchOwnProfile(client),
    enabled: options?.enabled ?? true,
  });
}
/** Updates the caller's own editable profile fields. */
export function useUpdateOwnProfile() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateOwnProfileInput) => updateOwnProfile(client, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: profileKeys.own });
      void queryClient.invalidateQueries({ queryKey: statsKeys.nearbyHelpers });
    },
  });
}

export function useDeleteOwnAccount() {
  const client = getSupabaseClient();
  return useMutation({ mutationFn: () => deleteOwnAccount(client) });
}

export function useUploadOwnAvatar() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { fileData: ArrayBuffer; contentType?: string }) =>
      uploadOwnAvatar(client, input.fileData, input.contentType),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: profileKeys.own });
      // Avatar-Bilder stecken auch in der Helfersuche, Community und Bewertungen.
      void queryClient.invalidateQueries({ queryKey: statsKeys.nearbyHelpers });
    },
  });
}

/** Signed display URL for any profile photo path (see `resolveProfilePhotoUrl`). */
export function useProfilePhotoUrl(avatarPath: string | null | undefined, version?: string | null) {
  const client = getSupabaseClient();
  return useQuery({
    queryKey: ['profile-photo-url', avatarPath ?? '', version ?? ''],
    queryFn: () => resolveProfilePhotoUrl(client, avatarPath, version ?? null),
    enabled: avatarPath !== null && avatarPath !== undefined && avatarPath !== '',
    staleTime: 30 * 60 * 1000,
  });
}

/**
 * Signed display URLs for many profile photos at once, keyed by stored path.
 * One request per list instead of one per card. Pass `version` (the photo's
 * `avatar_updated_at`) so a replaced photo bypasses image caches.
 */
export function useProfilePhotoUrls(
  photos: readonly { path: string | null | undefined; version?: string | null | undefined }[]
) {
  const client = getSupabaseClient();
  const normalized = photos
    .filter((photo): photo is { path: string; version?: string | null | undefined } => !!photo.path)
    .map((photo) => `${photo.path}@${photo.version ?? ''}`)
    .sort();
  return useQuery({
    queryKey: ['profile-photo-urls', normalized],
    queryFn: () => resolveProfilePhotoUrls(client, photos),
    enabled: normalized.length > 0,
    staleTime: 30 * 60 * 1000,
  });
}
