import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { getSupabaseClient } from '../client/createClient';
import { verificationKeys } from './keys';
import { statsKeys } from '../stats/keys';
import {
  createVerificationFileUrl,
  decideHelperApplication,
  fetchBookingIdentityStatus,
  fetchOwnVerifications,
  fetchAdminHelperVerifications,
  recordBookingIdentityCheck,
  removeVerificationFile,
  requestHelperStatus,
  reviewHelperVerification,
  updateOwnLocation,
  uploadVerificationFile,
  type Verification,
  type VerificationFile,
} from './queries';

export function useOwnVerifications(): UseQueryResult<Verification[], Error> {
  const client = getSupabaseClient();
  return useQuery({
    queryKey: verificationKeys.own,
    queryFn: () => fetchOwnVerifications(client),
  });
}

export function useAdminHelperVerifications() {
  const client = getSupabaseClient();
  return useQuery({
    queryKey: verificationKeys.admin,
    queryFn: () => fetchAdminHelperVerifications(client),
  });
}

/** Entscheidet den ganzen Antrag (alle offenen Nachweise) in einem Schritt. */
export function useDecideHelperApplication() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      userId: string;
      status: 'approved' | 'rejected';
      rejectionReason?: string | null;
    }) => decideHelperApplication(client, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: verificationKeys.admin });
      void queryClient.invalidateQueries({ queryKey: verificationKeys.own });
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['helpers'] });
      void queryClient.invalidateQueries({ queryKey: statsKeys.nearbyHelpers });
    },
  });
}

/** Prüfstand der Identität einer Betreuung (Live-Check). */
export function useBookingIdentityStatus(bookingId: string | null) {
  const client = getSupabaseClient();
  return useQuery({
    queryKey: verificationKeys.identityCheck(bookingId ?? 'none'),
    queryFn: () => fetchBookingIdentityStatus(client, bookingId as string),
    enabled: bookingId !== null,
  });
}

export function useRecordIdentityCheck() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { bookingId: string; confirmed: boolean; note?: string | null }) =>
      recordBookingIdentityCheck(client, input),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: verificationKeys.identityCheck(variables.bookingId),
      });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['helpers'] });
      // Der Live-Check vergibt (oder entzieht) das Vertrauensmerkmal, also auch
      // die Bürgschaftsansicht aktualisieren.
      void queryClient.invalidateQueries({ queryKey: ['trust'] });
    },
  });
}

export function useReviewHelperVerification() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      verificationId: string;
      status: 'approved' | 'rejected';
      rejectionReason?: string | null;
    }) => reviewHelperVerification(client, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: verificationKeys.admin });
      void queryClient.invalidateQueries({ queryKey: verificationKeys.own });
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['helpers'] });
      void queryClient.invalidateQueries({ queryKey: statsKeys.nearbyHelpers });
    },
  });
}

export function useRequestHelperStatus() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => requestHelperStatus(client),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: verificationKeys.own });
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
  });
}

export function useUploadVerificationFile() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { verificationId: string; file: VerificationFile }) =>
      uploadVerificationFile(client, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: verificationKeys.own });
      void queryClient.invalidateQueries({ queryKey: verificationKeys.admin });
    },
  });
}

export function useRemoveVerificationFile() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { verificationId: string; path: string }) =>
      removeVerificationFile(client, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: verificationKeys.own });
      void queryClient.invalidateQueries({ queryKey: verificationKeys.admin });
    },
  });
}

/** Signierten Link zu einem eigenen/zu prüfenden Nachweis erzeugen. */
export function useVerificationFileUrl() {
  const client = getSupabaseClient();
  return useMutation({
    mutationFn: (path: string) => createVerificationFileUrl(client, path),
  });
}

export function useUpdateOwnLocation() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { latitude: number; longitude: number; homePlace?: string | null }) =>
      updateOwnLocation(client, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['helpers'] });
      void queryClient.invalidateQueries({ queryKey: statsKeys.nearbyHelpers });
    },
  });
}
