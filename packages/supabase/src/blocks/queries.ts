import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

export type UserBlock = Database['public']['Tables']['user_blocks']['Row'];
export type BlockedUser = Database['public']['Functions']['list_blocked_users']['Returns'][number];

async function requireUserId(client: SupabaseClient<Database>): Promise<string> {
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Nicht angemeldet.');
  return data.user.id;
}

function postgrestCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) return null;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : null;
}

export function validateBlockUser(userId: string): string | null {
  if (userId.trim() === '') return 'Die Nutzer-ID fehlt.';
  return null;
}

export function blockUserErrorMessage(error: unknown): string {
  const code = postgrestCode(error);
  if (code === '23505') return 'Diese Person ist bereits blockiert.';
  if (code === '23514') return 'Du kannst dich nicht selbst blockieren.';
  if (code === '42501')
    return 'Die Blockierung konnte nicht gespeichert werden. Bitte versuche es erneut.';
  return error instanceof Error ? error.message : 'Blockierung konnte nicht gespeichert werden.';
}

/** All profiles the caller has blocked, newest first. */
export async function fetchBlockedUsers(client: SupabaseClient<Database>): Promise<BlockedUser[]> {
  const { data, error } = await client.rpc('list_blocked_users');
  if (error) throw error;
  return data ?? [];
}

/** True when the caller has blocked this profile (the reverse direction stays hidden). */
export async function fetchBlockStatus(
  client: SupabaseClient<Database>,
  userId: string
): Promise<boolean> {
  const validationError = validateBlockUser(userId);
  if (validationError) throw new Error(validationError);
  const callerId = await requireUserId(client);
  if (callerId === userId) return false;
  const { data, error } = await client
    .from('user_blocks')
    .select('blocked_id')
    .eq('blocker_id', callerId)
    .eq('blocked_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data !== null;
}

/**
 * Blocks a profile for the caller. Both directions are then rejected by RLS for
 * chat, contact requests and bookings, and the profile disappears from search.
 * Blocking twice is a no-op (except for the unique constraint, which is ignored).
 */
export async function blockUser(client: SupabaseClient<Database>, userId: string): Promise<void> {
  const validationError = validateBlockUser(userId);
  if (validationError) throw new Error(validationError);
  const callerId = await requireUserId(client);
  if (callerId === userId) throw new Error('Du kannst dich nicht selbst blockieren.');
  const { error } = await client
    .from('user_blocks')
    .upsert(
      { blocker_id: callerId, blocked_id: userId },
      { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true }
    );
  if (error) throw error;
}

/** Removes the caller's block; a missing row is a no-op. */
export async function unblockUser(client: SupabaseClient<Database>, userId: string): Promise<void> {
  const validationError = validateBlockUser(userId);
  if (validationError) throw new Error(validationError);
  const callerId = await requireUserId(client);
  const { error } = await client
    .from('user_blocks')
    .delete()
    .eq('blocker_id', callerId)
    .eq('blocked_id', userId);
  if (error) throw error;
}
