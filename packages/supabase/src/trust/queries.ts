import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

export type Vouch = Database['public']['Functions']['list_my_vouches']['Returns'][number];
export type CommunityVerification =
  Database['public']['Functions']['admin_list_community_verifications']['Returns'][number];

/** Wie eine Verifizierung entstanden ist. */
export type VerifiedVia = 'identity' | 'community' | 'identity_selfie' | 'identity_live';

async function requireUserId(client: SupabaseClient<Database>): Promise<string> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (user === null) throw new Error('Not authenticated');
  return user.id;
}

/** Wird der Anzeigename beim Helfen selbst gesetzt? Dann ist Identität Pflicht. */
export async function enableHelperMode(client: SupabaseClient<Database>): Promise<void> {
  await requireUserId(client);
  const { error } = await client.rpc('enable_helper_mode');
  if (error) throw error;
}

export async function disableHelperMode(client: SupabaseClient<Database>): Promise<void> {
  await requireUserId(client);
  const { error } = await client.rpc('disable_helper_mode');
  if (error) throw error;
}

/** Alle Bürgschaften, in denen die Person bürgt oder gebürgt wird. */
export async function fetchMyVouches(client: SupabaseClient<Database>): Promise<Vouch[]> {
  await requireUserId(client);
  const { data, error } = await client.rpc('list_my_vouches');
  if (error) throw error;
  return data ?? [];
}

/** Bürgt persönlich für eine Helfer:in. Serverregeln: max. 2, mind. 30 Tage Abstand. */
export async function vouchForHelper(
  client: SupabaseClient<Database>,
  input: { helperId: string; note?: string | null }
): Promise<void> {
  if (input.helperId.trim() === '') throw new Error('Helper-ID fehlt.');
  const note = input.note?.trim() ?? '';
  const { error } = await client.rpc('vouch_for_helper', {
    p_helper_id: input.helperId,
    ...(note.length > 0 ? { p_note: note } : {}),
  });
  if (error) throw error;
}

/** Widerruft eine eigene (oder adminsetig geprüfte) Bürgschaft. */
export async function revokeVouch(
  client: SupabaseClient<Database>,
  input: { vouchId: string; reason?: string | null }
): Promise<void> {
  if (input.vouchId.trim() === '') throw new Error('Bürgschaft-ID fehlt.');
  const reason = input.reason?.trim() ?? '';
  const { error } = await client.rpc('revoke_vouch', {
    p_vouch_id: input.vouchId,
    ...(reason.length > 0 ? { p_reason: reason } : {}),
  });
  if (error) throw error;
}

/** Admin-Stichprobe: wer durch die Community verifiziert ist und durch wen. */
export async function fetchCommunityVerifications(
  client: SupabaseClient<Database>
): Promise<CommunityVerification[]> {
  const { data, error } = await client.rpc('admin_list_community_verifications');
  if (error) throw error;
  return data ?? [];
}

export function vouchErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes('schema cache') || message.includes('does not exist')) {
    return 'Das Vertrauenssystem ist auf dem Server noch nicht aktualisiert. Bitte die Remote-Migrationen anwenden.';
  }
  return message;
}

export const VERIFIED_VIA_LABELS: Record<VerifiedVia, string> = {
  identity: 'Identität geprüft',
  community: 'Von der Community bestätigt',
  identity_selfie: 'Identität vorab geprüft',
  identity_live: 'Identität bestätigt',
};

/** Label für das Badge; unterscheidet Vorprüfung, Live-Check und Community. */
export function verifiedViaLabel(
  trustLevel: string | null,
  verifiedVia: string | null
): { label: string; longLabel: string; verified: boolean } {
  if (trustLevel !== 'silver' || verifiedVia === null) {
    return {
      label: 'Nicht verifiziert',
      longLabel: 'Identität nicht geprüft',
      verified: false,
    };
  }
  if (verifiedVia === 'identity_live') {
    return {
      label: 'Identität bestätigt',
      longLabel: 'Identität beim Treffen bestätigt',
      verified: true,
    };
  }
  if (verifiedVia === 'identity_selfie' || verifiedVia === 'identity') {
    return {
      label: 'Vorab geprüft',
      longLabel: 'Identität vorab geprüft (Selfie mit Ausweis)',
      verified: true,
    };
  }
  return {
    label: 'Community-bestätigt',
    longLabel: 'Von der Community bestätigt',
    verified: true,
  };
}
