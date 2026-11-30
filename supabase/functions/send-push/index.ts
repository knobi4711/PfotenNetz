import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  EXPO_PUSH_ENDPOINT,
  buildExpoMessages,
  chunk,
  isNotificationEnabled,
  mapTickets,
  partitionTokens,
  summarizeDeliveries,
} from '../_shared/push.ts';

/**
 * Push-Versand als Edge Function (EU-Region, gleiches Projekt wie die Daten).
 *
 * Ersetzt den früheren GitHub-Actions-Worker: dort lagen Service-Role-Key und
 * Nutzerdaten auf US-Runnern. Aufruf alle fünf Minuten per pg_cron; der Aufruf
 * braucht ein gültiges JWT, das aus einem Vault-Secret kommt.
 */

const BATCH_LIMIT = 100;

const admin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { autoRefreshToken: false, persistSession: false } }
);

const EXPO_ACCESS_TOKEN = Deno.env.get('EXPO_ACCESS_TOKEN');

async function postExpoBatch(messages: Array<Record<string, unknown>>) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (EXPO_ACCESS_TOKEN) headers['expo-access-token'] = EXPO_ACCESS_TOKEN;
  const payload = messages.map((message) => {
    const copy = { ...message };
    delete copy._notificationId;
    return copy;
  });
  const response = await fetch(EXPO_PUSH_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(`Expo Push API: HTTP ${response.status}`);
  const json = await response.json();
  return json.data ?? [];
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const { data: pending, error: pendingError } = await admin
    .from('notifications')
    .select('id,user_id,type,title,body,data')
    .eq('push_sent', false)
    .order('created_at', { ascending: true })
    .limit(BATCH_LIMIT);
  if (pendingError) {
    return Response.json({ error: pendingError.message }, { status: 500 });
  }
  if (!pending || pending.length === 0) {
    return Response.json({ pending: 0, sent: 0 });
  }

  const userIds = [...new Set(pending.map((notification) => notification.user_id))];
  const { data: profiles, error: profileError } = await admin
    .from('profiles')
    .select('id,notification_prefs')
    .in('id', userIds);
  if (profileError) {
    return Response.json({ error: profileError.message }, { status: 500 });
  }
  const preferences = new Map(
    (profiles ?? []).map((profile) => [profile.id, profile.notification_prefs])
  );

  const disabled = pending.filter(
    (notification) => !isNotificationEnabled(notification, preferences.get(notification.user_id))
  );
  for (const notification of disabled) {
    await admin
      .from('notifications')
      .update({
        push_sent: true,
        data: { ...(notification.data ?? {}), push_skipped: 'preference-disabled' },
      })
      .eq('id', notification.id);
  }

  const eligible = pending.filter((notification) =>
    isNotificationEnabled(notification, preferences.get(notification.user_id))
  );
  const eligibleUserIds = [...new Set(eligible.map((notification) => notification.user_id))];
  if (eligibleUserIds.length === 0) {
    return Response.json({ pending: pending.length, sent: 0, suppressed: disabled.length });
  }

  const { data: devices, error: deviceError } = await admin
    .from('devices')
    .select('user_id,push_token')
    .in('user_id', eligibleUserIds)
    .eq('is_active', true)
    .not('push_token', 'is', null);
  if (deviceError) {
    return Response.json({ error: deviceError.message }, { status: 500 });
  }
  const { expo, native } = partitionTokens(devices ?? []);

  const messages: Array<Record<string, unknown> & { _notificationId: string }> = [];
  const skipped: typeof eligible = [];
  for (const notification of eligible) {
    const tokens = expo.get(notification.user_id) ?? [];
    if (tokens.length === 0) {
      skipped.push(notification);
      continue;
    }
    messages.push(
      ...buildExpoMessages(notification, tokens).map((message) => ({
        ...message,
        _notificationId: notification.id,
      }))
    );
  }

  const successfulDeliveries: Array<{ notificationId: string; token: string }> = [];
  const failedDeliveries: Array<{ notificationId: string; token: string; error: string }> = [];
  for (const batch of chunk(messages)) {
    let tickets;
    try {
      tickets = await postExpoBatch(batch);
    } catch {
      // Netzwerkfehler: Zeile bleibt unversendet und wird beim nächsten Lauf erneut versucht.
      continue;
    }
    const { sent, failed, deadTokens } = mapTickets(batch, tickets);
    successfulDeliveries.push(...sent);
    failedDeliveries.push(...failed);
    for (const token of deadTokens) {
      await admin.from('devices').update({ is_active: false }).eq('push_token', token);
    }
  }

  let sent = 0;
  for (const result of summarizeDeliveries(successfulDeliveries, failedDeliveries)) {
    const original = pending.find((notification) => notification.id === result.notificationId);
    if (result.sentTokens.length > 0) {
      const { error } = await admin
        .from('notifications')
        .update({
          push_sent: true,
          push_token: result.sentTokens[0],
          data: original?.data ?? {},
        })
        .eq('id', result.notificationId);
      if (!error) sent += 1;
    } else if (result.failures.length > 0) {
      await admin
        .from('notifications')
        .update({
          push_sent: true,
          data: {
            ...((original?.data as Record<string, unknown>) ?? {}),
            push_error: result.failures[0].error,
          },
        })
        .eq('id', result.notificationId);
    }
  }

  for (const notification of skipped) {
    const reason = (native.get(notification.user_id) ?? []).length > 0 ? 'no-expo-token' : 'no-device';
    await admin
      .from('notifications')
      .update({
        push_sent: true,
        data: { ...(notification.data ?? {}), push_skipped: reason },
      })
      .eq('id', notification.id);
  }

  return Response.json({
    pending: pending.length,
    suppressed: disabled.length,
    sendable: messages.length,
    sent,
    withoutExpoToken: skipped.length,
  });
});
