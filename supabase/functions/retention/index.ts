import { createClient } from 'npm:@supabase/supabase-js@2';

/**
 * Setzt die Aufbewahrungsfristen aus `docs/data-retention.md` technisch durch.
 *
 * Ohne diesen Lauf verspricht die Datenschutzerklärung Fristen, die niemand
 * einhält. Aufruf täglich per pg_cron.
 *
 * - Trackingpunkte: 30 Tage
 * - Tracking-Sitzungen: 12 Monate (Punkte hängen per ON DELETE CASCADE daran)
 * - Verifizierungsdokumente: 90 Tage nach Prüfung, danach auch die Dateien
 * - Geräte ohne Aktivität: 180 Tage
 */

const VERIFICATION_BUCKET = 'verification-docs';

const admin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { autoRefreshToken: false, persistSession: false } }
);

function cutoff(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const result: Record<string, number> = {};

  const { count: points } = await admin
    .from('tracking_points')
    .delete({ count: 'exact' })
    .lt('recorded_at', cutoff(30));
  result.tracking_points = points ?? 0;

  const { count: sessions } = await admin
    .from('tracking_sessions')
    .delete({ count: 'exact' })
    .lt('started_at', cutoff(365));
  result.tracking_sessions = sessions ?? 0;

  const { count: devices } = await admin
    .from('devices')
    .delete({ count: 'exact' })
    .lt('created_at', cutoff(180))
    .lt('last_seen_at', cutoff(180));
  result.devices = devices ?? 0;

  // Verifizierungsdokumente: erst die Dateien löschen, dann die Pfade leeren.
  // Der Verifizierungsstatus bleibt erhalten, damit Helfer:innen ihre
  // Freigabe nicht verlieren.
  const { data: reviewed } = await admin
    .from('verifications')
    .select('id,storage_paths')
    .lt('reviewed_at', cutoff(90))
    .neq('storage_paths', '{}');

  let removedFiles = 0;
  for (const verification of reviewed ?? []) {
    const paths = (verification.storage_paths ?? []).filter(Boolean);
    if (paths.length === 0) continue;
    const { error } = await admin.storage.from(VERIFICATION_BUCKET).remove(paths);
    if (error) continue;
    await admin.from('verifications').update({ storage_paths: [] }).eq('id', verification.id);
    removedFiles += paths.length;
  }
  result.verification_documents = removedFiles;

  return Response.json(result);
});
