import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabaseClient } from '../client/createClient';
import { fetchOwnConsents, recordConsent, revokeConsent, type RecordConsentInput } from './queries';

const consentsKey = ['consents', 'own'] as const;

export function useOwnConsents() {
  return useQuery({
    queryKey: consentsKey,
    queryFn: () => fetchOwnConsents(getSupabaseClient()),
  });
}

export function useRecordConsent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RecordConsentInput) => recordConsent(getSupabaseClient(), input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: consentsKey }),
  });
}

export function useRevokeConsent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (kind: RecordConsentInput['kind']) => revokeConsent(getSupabaseClient(), kind),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: consentsKey }),
  });
}
