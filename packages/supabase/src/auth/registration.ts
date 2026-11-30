import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

export interface RegisterWithEmailInput {
  displayName: string;
  email: string;
  password: string;
  /**
   * Fassung der akzeptierten Rechtstexte. Wird im signUp-Metadatenfeld
   * `legal_version` übergeben, damit der Datenbank-Trigger die Einwilligungen
   * für Mindestalter, Nutzungsbedingungen und Datenschutz mitschreiben kann.
   */
  legalVersion: string;
  /** Optional redirect target for email confirmation (for example a native deep link). */
  emailRedirectTo?: string;
}

export async function registerWithEmail(
  client: SupabaseClient<Database>,
  input: RegisterWithEmailInput
) {
  const { data, error } = await client.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: {
        display_name: input.displayName,
        legal_version: input.legalVersion,
        age_confirmed: true,
      },
      ...(input.emailRedirectTo ? { emailRedirectTo: input.emailRedirectTo } : {}),
    },
  });

  if (error) throw error;
  if (data.user === null) throw new Error('Signup succeeded but no user returned');

  return {
    user: data.user,
    session: data.session,
    emailConfirmationRequired: data.session === null,
  };
}
