import type { SupabaseClient } from '@supabase/supabase-js';
import { validateCalendarBlockInput } from '@pfotennetz/shared';
import type { Database } from '../types/database';

export type CalendarBlock = Database['public']['Tables']['calendar_blocks']['Row'];

export interface CreateCalendarBlockInput {
  startAt: string;
  endAt: string;
  /** Optional and never required – blocking works without a reason. */
  note?: string | null;
}

async function requireUserId(client: SupabaseClient<Database>): Promise<string> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (user === null) throw new Error('Not authenticated');
  return user.id;
}

/** The caller's blocked times, earliest first. */
export async function fetchOwnCalendarBlocks(
  client: SupabaseClient<Database>
): Promise<CalendarBlock[]> {
  const userId = await requireUserId(client);
  const { data, error } = await client
    .from('calendar_blocks')
    .select('*')
    .eq('profile_id', userId)
    .order('start_at', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function createCalendarBlock(
  client: SupabaseClient<Database>,
  input: CreateCalendarBlockInput
): Promise<CalendarBlock> {
  const note = input.note?.trim() ?? '';
  const validationError = validateCalendarBlockInput({
    startAt: input.startAt,
    endAt: input.endAt,
    note,
  });
  if (validationError !== null) throw new Error(validationError);

  const userId = await requireUserId(client);
  const { data, error } = await client
    .from('calendar_blocks')
    .insert({
      profile_id: userId,
      start_at: input.startAt,
      end_at: input.endAt,
      note: note === '' ? null : note,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteCalendarBlock(
  client: SupabaseClient<Database>,
  id: string
): Promise<void> {
  const userId = await requireUserId(client);
  const { error } = await client
    .from('calendar_blocks')
    .delete()
    .eq('id', id)
    .eq('profile_id', userId);
  if (error) throw error;
}
