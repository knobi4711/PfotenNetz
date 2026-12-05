import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { getSupabaseClient } from '../client/createClient';
import { trustKeys } from './keys';
import { profileKeys } from '../profile/keys';
import { helperKeys } from '../helpers/keys';
import { statsKeys } from '../stats/keys';
import {
  disableHelperMode,
  enableHelperMode,
  fetchCommunityVerifications,
  fetchMyVouches,
  revokeVouch,
  vouchForHelper,
  type CommunityVerification,
  type Vouch,
} from './queries';

function invalidateTrustRelated(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: trustKeys.all });
  void queryClient.invalidateQueries({ queryKey: profileKeys.own });
  void queryClient.invalidateQueries({ queryKey: helperKeys.all });
  void queryClient.invalidateQueries({ queryKey: statsKeys.nearbyHelpers });
}

/** Bereitet die Person darauf vor, als Helfer:in zu erscheinen. */
export function useEnableHelperMode() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => enableHelperMode(client),
    onSuccess: () => invalidateTrustRelated(queryClient),
  });
}

export function useDisableHelperMode() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => disableHelperMode(client),
    onSuccess: () => invalidateTrustRelated(queryClient),
  });
}

export function useMyVouches(): UseQueryResult<Vouch[], Error> {
  const client = getSupabaseClient();
  return useQuery({
    queryKey: trustKeys.vouches,
    queryFn: () => fetchMyVouches(client),
  });
}

export function useVouchForHelper() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { helperId: string; note?: string | null }) =>
      vouchForHelper(client, input),
    onSuccess: () => invalidateTrustRelated(queryClient),
  });
}

export function useRevokeVouch() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { vouchId: string; reason?: string | null }) => revokeVouch(client, input),
    onSuccess: () => invalidateTrustRelated(queryClient),
  });
}

export function useCommunityVerifications(): UseQueryResult<CommunityVerification[], Error> {
  const client = getSupabaseClient();
  return useQuery({
    queryKey: trustKeys.community,
    queryFn: () => fetchCommunityVerifications(client),
  });
}
