import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ConsentKind } from '@pfotennetz/shared';
import { getSupabaseClient } from '../client/createClient';
import {
  fetchOwnConsents,
  recordConsent,
  revokeConsent,
  type Consent,
  type RecordConsentInput,
} from './queries';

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

/**
 * Fassung eines Rechtsdokuments, die das Konto aktuell akzeptiert hat.
 * Ändert sich `LEGAL_VERSION`, liefert das eine andere Fassung als die aktuelle
 * und die Oberfläche fragt nach der Bestätigung.
 */
export function acceptedDocumentVersion(
  consents: Consent[] | undefined,
  kind: ConsentKind
): string | null {
  const active = (consents ?? []).find(
    (entry) => entry.kind === kind && entry.revoked_at === null
  );
  return active?.document_version ?? null;
}

/** Muss die Person AGB und Datenschutz in der aktuellen Fassung bestätigen? */
export function needsLegalReacceptance(
  consents: Consent[] | undefined,
  currentVersion: string
): boolean {
  if (consents === undefined) return false;
  return (
    acceptedDocumentVersion(consents, 'terms') !== currentVersion ||
    acceptedDocumentVersion(consents, 'privacy') !== currentVersion
  );
}
