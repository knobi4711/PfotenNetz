import type { SupabaseClient } from '@supabase/supabase-js';
import type { ConsentKind } from '@pfotennetz/shared';
import type { Database } from '../types/database';

export type Consent = Database['public']['Tables']['consents']['Row'];

export interface RecordConsentInput {
  kind: ConsentKind;
  documentVersion: string;
  source?: 'registration' | 'app' | 'web' | 'admin';
}

/** Alle Einwilligungen der angemeldeten Person, jüngste zuerst. */
export async function fetchOwnConsents(client: SupabaseClient<Database>): Promise<Consent[]> {
  const { data, error } = await client
    .from('consents')
    .select('*')
    .order('granted_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/**
 * Hält eine Einwilligung fest. Existiert bereits eine aktive Einwilligung
 * derselben Art, bleibt sie unangetastet: die Datenbank erlaubt nur eine
 * aktive Zeile pro Art. Eine neue Fassung ersetzt die alte — hier wird die
 * bisherige zuerst widerrufen, damit die Bestätigung der aktuellen AGB-Fassung
 * tatsächlich gespeichert wird (Art. 7 Abs. 1 DSGVO).
 */
export async function recordConsent(
  client: SupabaseClient<Database>,
  input: RecordConsentInput
): Promise<void> {
  const { data: active, error: readError } = await client
    .from('consents')
    .select('id, document_version')
    .eq('kind', input.kind)
    .is('revoked_at', null);
  if (readError) throw readError;

  const sameVersion = (active ?? []).some(
    (entry) => entry.document_version === input.documentVersion
  );
  if (sameVersion) return;

  if (active !== undefined && active.length > 0) {
    const { error: revokeError } = await client
      .from('consents')
      .update({ revoked_at: new Date().toISOString() })
      .eq('kind', input.kind)
      .is('revoked_at', null);
    if (revokeError) throw revokeError;
  }

  const { error } = await client.from('consents').insert({
    kind: input.kind,
    document_version: input.documentVersion,
    source: input.source ?? 'app',
  });
  if (!error) return;
  // 23505 = es gibt bereits eine aktive Einwilligung dieser Art (Rennen).
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
    return;
  }
  throw error;
}

/** Widerruft alle aktiven Einwilligungen einer Art. */
export async function revokeConsent(
  client: SupabaseClient<Database>,
  kind: ConsentKind
): Promise<void> {
  const { error } = await client
    .from('consents')
    .update({ revoked_at: new Date().toISOString() })
    .eq('kind', kind)
    .is('revoked_at', null);
  if (error) throw error;
}
