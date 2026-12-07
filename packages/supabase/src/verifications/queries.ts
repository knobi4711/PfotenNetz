import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

export type Verification = Database['public']['Tables']['verifications']['Row'];
export type VerificationType = Database['public']['Enums']['verification_type'];
export type AdminHelperVerification =
  Database['public']['Functions']['admin_list_helper_verifications']['Returns'][number];

export const HELPER_VERIFICATION_TYPES: VerificationType[] = ['selfie_id'];

/** Wie lange nach der Betreuung ein Live-Check noch erfasst werden darf (Serverregel). */
export const IDENTITY_CHECK_GRACE_DAYS = 30;

/**
 * Kann die Identität für diese Betreuung noch geprüft werden?
 *
 * Ich habe den Live-Check verpasst, wenn die Betreuung abgeschlossen oder
 * storniert wurde – dann zählt das Treffen trotzdem, aber nur binnen 30 Tagen
 * nach dem letzten Statuswechsel (`closed_at`, sonst `cancelled_at` bzw.
 * `updated_at`).
 */
export function identityCheckWindowOpen(
  booking: {
    status: string;
    closed_at?: string | null;
    cancelled_at?: string | null;
    updated_at?: string | null;
  },
  now: Date = new Date()
): boolean {
  if (booking.status === 'confirmed' || booking.status === 'in_progress') return true;
  if (booking.status !== 'completed' && booking.status !== 'cancelled') return false;
  const reference = booking.closed_at ?? booking.cancelled_at ?? booking.updated_at ?? null;
  if (reference === null) return true;
  const deadline = new Date(reference);
  if (Number.isNaN(deadline.getTime())) return true;
  deadline.setDate(deadline.getDate() + IDENTITY_CHECK_GRACE_DAYS);
  return deadline.getTime() >= now.getTime();
}

/** Nur ein noch nicht dauerhaft bestätigter Helfer braucht die Prüfung. */
export function identityCheckStillNeeded(helperVerifiedVia: string | null | undefined): boolean {
  return helperVerifiedVia !== 'identity_live';
}

export interface IdentityCheckStatus {
  helper_id: string | null;
  helper_name: string | null;
  helper_verified_via: string | null;
  helper_precheck_expires_at: string | null;
  check_outcome: 'confirmed' | 'failed' | null;
  check_by_name: string | null;
  checked_at: string | null;
}

/** Prüfstand der Identität für eine Betreuung (nur Beteiligte und Admins). */
export async function fetchBookingIdentityStatus(
  client: SupabaseClient<Database>,
  bookingId: string
): Promise<IdentityCheckStatus | null> {
  const { data, error } = await client.rpc('booking_identity_status', {
    p_booking_id: bookingId,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return (row ?? null) as IdentityCheckStatus | null;
}

/**
 * Ist der Live-Check für die Betreuung noch offen und sinnvoll?
 *
 * Die Karte soll nach Abschluss der Betreuung nicht verschwinden: Wer den
 * Ausweis beim Treffen vergessen hat, kann die Helferin binnen 30 Tagen
 * nachprüfen. Bei einer bereits entschiedenen Prüfung zeigt die Karte das
 * Ergebnis; ist die Helferin schon dauerhaft bestätigt, braucht es sie nicht
 * mehr. Nur wenn die Serverfunktion nicht erreichbar ist, bleibt es beim
 * bisherigen Verhalten (offene Betreuungen anzeigen), damit keine leere Karte
 * entsteht.
 */
export async function fetchIdentityCheckOpen(
  client: SupabaseClient<Database>,
  bookingId: string,
  booking: {
    status: string;
    closed_at?: string | null;
    cancelled_at?: string | null;
    updated_at?: string | null;
  }
): Promise<boolean> {
  if (!identityCheckWindowOpen(booking)) return false;
  let status: IdentityCheckStatus | null = null;
  try {
    status = await fetchBookingIdentityStatus(client, bookingId);
  } catch {
    return booking.status === 'confirmed' || booking.status === 'in_progress';
  }
  if (status === null || status.helper_id === null) return false;
  if (status.check_outcome !== null) return true;
  return identityCheckStillNeeded(status.helper_verified_via);
}

/**
 * Live-Check: der Tierhalter (oder ein Admin bzw. die Helferin selbst) bestätigt
 * die Identität. Bei Bestätigung gilt die Helferin dauerhaft als authentifiziert,
 * bei Ablehnung wird die Betreuung abgebrochen und der Fall an die Admins
 * gemeldet.
 */
export async function recordBookingIdentityCheck(
  client: SupabaseClient<Database>,
  input: { bookingId: string; confirmed: boolean; note?: string | null }
): Promise<void> {
  const note = input.note?.trim() ?? '';
  const { error } = await client.rpc('record_booking_identity_check', {
    p_booking_id: input.bookingId,
    p_confirmed: input.confirmed,
    ...(note.length > 0 ? { p_note: note } : {}),
  });
  if (error) throw error;
}

const VERIFICATION_BUCKET = 'verification-docs';
const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;

async function requireUserId(client: SupabaseClient<Database>): Promise<string> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (user === null) throw new Error('Not authenticated');
  return user.id;
}

/** Own verification requests, newest first. */
export async function fetchOwnVerifications(
  client: SupabaseClient<Database>
): Promise<Verification[]> {
  const userId = await requireUserId(client);
  const { data, error } = await client
    .from('verifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/**
 * Legt die Prüfanfragen für Ausweis und Haftpflicht an und liefert ALLE eigenen
 * Zeilen zurück. Bereits vorhandene `pending`- oder `approved`-Einträge werden
 * nicht dupliziert, damit ein zweiter Aufruf nichts kaputt macht.
 *
 * Beim Einfügen benachrichtigt der Server alle Administrator:innen
 * (`notify_admin_new_verification_request`), damit neue Anträge nicht
 * unbemerkt liegen bleiben.
 */
export async function requestHelperStatus(
  client: SupabaseClient<Database>
): Promise<Verification[]> {
  const userId = await requireUserId(client);
  const { data: privateAddress, error: addressError } = await client
    .from('private_profile_addresses')
    .select('profile_id')
    .eq('profile_id', userId)
    .maybeSingle();
  if (addressError) throw addressError;
  if (privateAddress === null) {
    throw new Error('Bitte hinterlege zuerst deine private Wohnadresse im Profil.');
  }
  const existing = await fetchOwnVerifications(client);
  const pendingTypes = new Set(
    existing.filter((v) => v.status === 'pending' || v.status === 'approved').map((v) => v.type)
  );
  const toCreate = HELPER_VERIFICATION_TYPES.filter((t) => !pendingTypes.has(t));
  if (toCreate.length === 0) return existing;
  const { data, error } = await client
    .from('verifications')
    .insert(toCreate.map((type) => ({ user_id: userId, type })))
    .select('*');
  if (error) throw error;
  return [...(data ?? []), ...existing];
}

export interface VerificationFile {
  fileData: ArrayBuffer;
  contentType?: string;
  fileName?: string;
}

function extensionFor(contentType: string): string {
  if (contentType === 'application/pdf') return 'pdf';
  if (contentType === 'image/png') return 'png';
  return 'jpg';
}

function safeFileName(contentType: string, fileName?: string): string {
  const raw = (fileName ?? '').trim();
  const base = raw !== '' ? raw.replace(/\.[^.]+$/, '') : 'dokument';
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const prefix = cleaned.length > 0 ? cleaned : 'dokument';
  return [prefix, String(Date.now()), extensionFor(contentType)].join('.');
}

/**
 * Lädt einen Verifizierungsnachweis in den privaten Bucket und verknüpft ihn mit
 * der eigenen Prüfanfrage. Datei und Zeile müssen zusammenpassen: erst die
 * Datei, dann die Prüfung, ob die Zeile noch offen ist — sonst wird die Datei
 * wieder entfernt, damit nichts verwaist.
 */
export async function uploadVerificationFile(
  client: SupabaseClient<Database>,
  input: { verificationId: string; file: VerificationFile }
): Promise<Verification> {
  const userId = await requireUserId(client);
  const contentType = input.file.contentType ?? '';
  if (!(ALLOWED_TYPES as readonly string[]).includes(contentType)) {
    throw new Error('Bitte lade ein PDF, JPG oder PNG hoch.');
  }
  if (input.file.fileData.byteLength > MAX_BYTES) {
    throw new Error('Die Datei darf höchstens 20 MB groß sein.');
  }

  const { data: verification, error: loadError } = await client
    .from('verifications')
    .select('*')
    .eq('id', input.verificationId)
    .eq('user_id', userId)
    .maybeSingle();
  if (loadError) throw loadError;
  if (verification === null) throw new Error('Prüfanfrage nicht gefunden.');
  if (verification.status !== 'pending') {
    throw new Error('Diese Prüfanfrage ist nicht mehr offen.');
  }

  const path = `${userId}/${safeFileName(contentType, input.file.fileName)}`;
  const upload = await client.storage.from(VERIFICATION_BUCKET).upload(path, input.file.fileData, {
    contentType,
    upsert: true,
  });
  if (upload.error) throw upload.error;

  const storagePaths = Array.from(new Set([...(verification.storage_paths ?? []), path]));
  const { data: updated, error: updateError } = await client
    .from('verifications')
    .update({ storage_paths: storagePaths })
    .eq('id', verification.id)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (updateError) {
    await client.storage.from(VERIFICATION_BUCKET).remove([path]);
    throw updateError;
  }
  return updated;
}

/** Entfernt einen Nachweis wieder aus Storage und Prüfanfrage. */
export async function removeVerificationFile(
  client: SupabaseClient<Database>,
  input: { verificationId: string; path: string }
): Promise<Verification> {
  const userId = await requireUserId(client);
  const { data: verification, error: loadError } = await client
    .from('verifications')
    .select('*')
    .eq('id', input.verificationId)
    .eq('user_id', userId)
    .maybeSingle();
  if (loadError) throw loadError;
  if (verification === null) throw new Error('Prüfanfrage nicht gefunden.');
  if (verification.status !== 'pending') {
    throw new Error('Diese Prüfanfrage ist nicht mehr offen.');
  }

  await client.storage.from(VERIFICATION_BUCKET).remove([input.path]);
  const storagePaths = (verification.storage_paths ?? []).filter((entry) => entry !== input.path);
  const { data: updated, error } = await client
    .from('verifications')
    .update({ storage_paths: storagePaths })
    .eq('id', verification.id)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error) throw error;
  return updated;
}

/** Lädt einen eigenen Nachweis zur Anzeige (nur der Besitzer kann ihn sehen). */
export async function createVerificationFileUrl(
  client: SupabaseClient<Database>,
  path: string,
  expiresInSeconds = 300
): Promise<string> {
  const { data, error } = await client.storage
    .from(VERIFICATION_BUCKET)
    .createSignedUrl(path, expiresInSeconds);
  if (error) throw error;
  return data.signedUrl;
}

/**
 * Eine Entscheidung für den ganzen Antrag. Serverseitig atomar: entweder alle
 * offenen Nachweise werden entschieden oder keiner. Nach zwei Freigaben setzt
 * die Funktion Rolle und Vertrauensstufe („Identität geprüft“).
 */
export async function decideHelperApplication(
  client: SupabaseClient<Database>,
  input: { userId: string; status: 'approved' | 'rejected'; rejectionReason?: string | null }
): Promise<void> {
  const { error } = await client.rpc('admin_decide_helper_application', {
    p_user_id: input.userId,
    p_status: input.status,
    ...(input.rejectionReason === undefined || input.rejectionReason === null
      ? {}
      : { p_rejection_reason: input.rejectionReason }),
  });
  if (error) throw error;
}

/** Pending helper verification requests; the database function enforces admin access. */ export async function fetchAdminHelperVerifications(
  client: SupabaseClient<Database>
): Promise<AdminHelperVerification[]> {
  const { data, error } = await client.rpc('admin_list_helper_verifications');
  if (error) throw error;
  return data ?? [];
}

/** Approves or rejects one pending verification and promotes the user after both approvals. */
export async function reviewHelperVerification(
  client: SupabaseClient<Database>,
  input: {
    verificationId: string;
    status: 'approved' | 'rejected';
    rejectionReason?: string | null;
  }
): Promise<Verification> {
  const { data, error } = await client.rpc('admin_review_helper_verification', {
    p_verification_id: input.verificationId,
    p_status: input.status,
    ...(input.rejectionReason === undefined || input.rejectionReason === null
      ? {}
      : { p_rejection_reason: input.rejectionReason }),
  });
  if (error) throw error;
  return data;
}

/** Securely stores the caller's location (validated server-side). */
export async function updateOwnLocation(
  client: SupabaseClient<Database>,
  input: { latitude: number; longitude: number; homePlace?: string | null }
): Promise<void> {
  if (!Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90) {
    throw new Error('Ungültiger Breitengrad.');
  }
  if (!Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180) {
    throw new Error('Ungültiger Längengrad.');
  }
  const { error } = await client.rpc('update_own_location', {
    p_latitude: input.latitude,
    p_longitude: input.longitude,
  });
  if (error) throw error;

  if (input.homePlace === undefined) return;
  const {
    data: { user },
  } = await client.auth.getUser();
  if (user === null) throw new Error('Not authenticated');
  const homePlace = input.homePlace?.trim() || null;
  const { error: homePlaceError } = await client
    .from('profiles')
    .update({ home_place: homePlace })
    .eq('id', user.id);
  if (homePlaceError) throw homePlaceError;
}
