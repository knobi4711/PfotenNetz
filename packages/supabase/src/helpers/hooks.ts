import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { getSupabaseClient } from '../client/createClient';
import { helperKeys } from './keys';
import {
  addFavoriteHelper,
  fetchFavoriteHelpers,
  fetchHelperDetail,
  fetchHelperSearchOrigin,
  fetchNearbyHelpers,
  removeFavoriteHelper,
  type FavoriteHelper,
  type HelperDetail,
  type HelperSearchOrigin,
  type NearbyHelper,
  type NearbyHelperSearch,
} from './queries';

/** The caller's own pet home location for centering the neighbourhood map. */
export function useHelperSearchOrigin(): UseQueryResult<HelperSearchOrigin | null, Error> {
  const client = getSupabaseClient();
  return useQuery({
    queryKey: helperKeys.origin,
    queryFn: () => fetchHelperSearchOrigin(client),
  });
}

export function useNearbyHelpers(
  search: NearbyHelperSearch | null
): UseQueryResult<NearbyHelper[], Error> {
  const client = getSupabaseClient();
  return useQuery({
    queryKey:
      search === null ? [...helperKeys.all, 'nearby', 'disabled'] : helperKeys.nearby(search),
    queryFn: () => {
      if (search === null) throw new Error('Standort ist erforderlich.');
      return fetchNearbyHelpers(client, search);
    },
    enabled: search !== null,
  });
}

export function useHelperDetail(helperId: string | null): UseQueryResult<HelperDetail, Error> {
  const client = getSupabaseClient();
  return useQuery({
    queryKey:
      helperId === null ? [...helperKeys.all, 'detail', 'disabled'] : helperKeys.detail(helperId),
    queryFn: () => {
      if (helperId === null) throw new Error('Helper-ID fehlt.');
      return fetchHelperDetail(client, helperId);
    },
    enabled: helperId !== null,
  });
}

/** The caller's saved helper favorites, newest first. */
export function useFavoriteHelpers(): UseQueryResult<FavoriteHelper[], Error> {
  const client = getSupabaseClient();
  return useQuery({
    queryKey: helperKeys.favorites,
    queryFn: () => fetchFavoriteHelpers(client),
  });
}

export interface ToggleHelperFavoriteInput {
  helperId: string;
  favorite: boolean;
}

/**
 * Adds or removes one helper. The star derives its state from the favorites
 * query, so invalidating that query is the single source of truth.
 */
export function useToggleHelperFavorite() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ helperId, favorite }: ToggleHelperFavoriteInput) =>
      favorite ? addFavoriteHelper(client, helperId) : removeFavoriteHelper(client, helperId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: helperKeys.favorites });
    },
  });
}
