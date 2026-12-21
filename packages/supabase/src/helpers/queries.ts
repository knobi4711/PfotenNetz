import type { SupabaseClient } from '@supabase/supabase-js';
import { MAX_HELPER_SEARCH_RADIUS_KM, MIN_HELPER_SEARCH_RADIUS_KM } from '@pfotennetz/shared';
import type { Database } from '../types/database';
import type { BookingType } from '../bookings/creation';

export type NearbyHelper =
  Database['public']['Functions']['find_nearby_helpers']['Returns'][number];

export interface NearbyHelperSearch {
  latitude: number;
  longitude: number;
  radiusKm: number;
  limit?: number | undefined;
  bookingType?: BookingType | null | undefined;
  petSpecies?: string | null | undefined;
  dayOfWeek?: number | null | undefined;
}

/** The caller's own stored pet home location, used to center the helper map. */
export interface HelperSearchOrigin {
  latitude: number;
  longitude: number;
}

export function nearbyHelperErrorMessage(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String(error.message)
        : String(error);
  if (
    (message.includes('find_nearby_helpers') || message.includes('helper_search_origin')) &&
    message.includes('schema cache')
  ) {
    return 'Die Helfersuche ist auf dem Server noch nicht aktualisiert. Bitte die Remote-Migrationen anwenden.';
  }
  return message;
}

export function validateNearbyHelperSearch(input: NearbyHelperSearch): string | null {
  if (!Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90) {
    return 'Ungültiger Breitengrad.';
  }
  if (!Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180) {
    return 'Ungültiger Längengrad.';
  }
  if (
    !Number.isFinite(input.radiusKm) ||
    input.radiusKm < MIN_HELPER_SEARCH_RADIUS_KM ||
    input.radiusKm > MAX_HELPER_SEARCH_RADIUS_KM
  ) {
    return `Der Suchradius muss zwischen ${MIN_HELPER_SEARCH_RADIUS_KM.toLocaleString('de-DE')} und ${MAX_HELPER_SEARCH_RADIUS_KM.toLocaleString('de-DE')} km liegen.`;
  }
  if (
    input.limit !== undefined &&
    (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 50)
  ) {
    return 'Das Ergebnislimit muss zwischen 1 und 50 liegen.';
  }
  if (
    input.dayOfWeek !== undefined &&
    input.dayOfWeek !== null &&
    (!Number.isInteger(input.dayOfWeek) || input.dayOfWeek < 0 || input.dayOfWeek > 6)
  )
    return 'Ungültiger Wochentag.';
  return null;
}

/** The caller's own pet home location; null when none has been stored yet. */
export async function fetchHelperSearchOrigin(
  client: SupabaseClient<Database>
): Promise<HelperSearchOrigin | null> {
  const { data, error } = await client.rpc('helper_search_origin').maybeSingle();
  if (error) throw error;
  if (data === null) return null;
  return { latitude: Number(data.latitude), longitude: Number(data.longitude) };
}

/** Calls the authenticated, privacy-preserving nearby-helper RPC. */
export async function fetchNearbyHelpers(
  client: SupabaseClient<Database>,
  input: NearbyHelperSearch
): Promise<NearbyHelper[]> {
  const validationError = validateNearbyHelperSearch(input);
  if (validationError !== null) throw new Error(validationError);

  const { data, error } = await client.rpc('find_nearby_helpers', {
    p_latitude: input.latitude,
    p_longitude: input.longitude,
    p_radius_km: input.radiusKm,
    p_limit: input.limit ?? 20,
    ...(input.bookingType !== undefined && input.bookingType !== null
      ? { p_booking_type: input.bookingType }
      : {}),
    ...(input.petSpecies !== undefined && input.petSpecies !== null
      ? { p_pet_species: input.petSpecies }
      : {}),
    ...(input.dayOfWeek !== undefined && input.dayOfWeek !== null
      ? { p_day_of_week: input.dayOfWeek }
      : {}),
  });

  if (error) throw error;
  return data ?? [];
}

export interface HelperSlot {
  day_of_week: number;
  start_time: string;
  end_time: string;
  booking_types: string[];
  max_distance_km: number;
  pet_species?: string[];
}

export interface HelperDetail {
  helper_id: string;
  display_name: string;
  avatar_url: string | null;
  /** Zeitpunkt des letzten Foto-Wechsels; versioniert die signierte URL. */
  avatar_updated_at: string | null;
  trust_level: string;
  /** 'identity' | 'community' | null – Herkunft der Verifizierung. */
  verified_via: string | null;
  latitude: number;
  longitude: number;
  distance_km: number | null;
  rating: number;
  total_walks: number;
  available_days: number[];
  slots: HelperSlot[];
  /** Anzahl aktiver Community-Bürgschaften. */
  vouch_count: number;
}

/** Privacy-preserving helper detail (rounded coords, rating, active slots). */
export async function fetchHelperDetail(
  client: SupabaseClient<Database>,
  helperId: string
): Promise<HelperDetail> {
  if (helperId.trim() === '') throw new Error('Helper-ID fehlt.');
  const { data, error } = await client.rpc('get_helper_detail', { p_helper_id: helperId }).single();
  if (error) throw error;
  if (data === null) throw new Error('Helper nicht gefunden.');
  return {
    ...data,
    slots: (Array.isArray(data.slots) ? data.slots : []) as unknown as HelperSlot[],
  };
}

/** A saved helper favorite with the public helper details shown in listings. */
export type FavoriteHelper =
  Database['public']['Functions']['list_favorite_helpers']['Returns'][number];

/** Common fields shared by nearby helpers and saved favorites. */
export type HelperSummary = Pick<
  NearbyHelper | FavoriteHelper,
  | 'helper_id'
  | 'display_name'
  | 'avatar_url'
  | 'trust_level'
  | 'verified_via'
  | 'distance_km'
  | 'rating'
  | 'total_walks'
  | 'available_days'
>;

export function favoriteHelperErrorMessage(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String(error.message)
        : String(error);
  if (
    (message.includes('helper_favorites') || message.includes('list_favorite_helpers')) &&
    (message.includes('schema cache') || message.includes('does not exist'))
  ) {
    return 'Die Favoriten sind auf dem Server noch nicht aktualisiert. Bitte die Remote-Migrationen anwenden.';
  }
  return message;
}

/** Loads the caller's saved favorites, newest first (RLS: seeker only). */
export async function fetchFavoriteHelpers(
  client: SupabaseClient<Database>
): Promise<FavoriteHelper[]> {
  const { data, error } = await client.rpc('list_favorite_helpers');
  if (error) throw error;
  return data ?? [];
}

/** Saves a verified helper as a favorite for the caller (idempotent). */
export async function addFavoriteHelper(
  client: SupabaseClient<Database>,
  helperId: string
): Promise<void> {
  if (helperId.trim() === '') throw new Error('Helper-ID fehlt.');
  const { error } = await client
    .from('helper_favorites')
    .upsert({ helper_id: helperId }, { onConflict: 'seeker_id,helper_id', ignoreDuplicates: true });
  if (error) throw error;
}

/** Removes a helper from the caller's favorites; a missing row is a no-op. */
export async function removeFavoriteHelper(
  client: SupabaseClient<Database>,
  helperId: string
): Promise<void> {
  if (helperId.trim() === '') throw new Error('Helper-ID fehlt.');
  const { error } = await client.from('helper_favorites').delete().eq('helper_id', helperId);
  if (error) throw error;
}
