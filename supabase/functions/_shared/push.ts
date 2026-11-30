/**
 * Reine Helfer für den Push-Versand. Keine Deno- oder Node-Abhängigkeiten,
 * damit sie sowohl in der Edge Function als auch in den Unit-Tests laufen.
 */

export const EXPO_PUSH_ENDPOINT = 'https://exp.host/--/api/v2/push/send';
export const MAX_BATCH = 100;

type Preferences = Record<string, unknown> | null | undefined;

type Notification = {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  data: unknown;
};

type Device = { user_id: string; push_token: string | null };

/**
 * Schlüssel wie in `packages/shared/src/constants/notifications.ts` und im
 * Datenbank-Default. Ältere Profile können noch `hazards`, `bookings` und
 * `community` enthalten; diese Namen werden weiterhin gelesen.
 */
const SAFETY_TYPES = ['hazard_alert', 'hazard_resolved', 'missing_pet_alert', 'missing_pet_found'];
const BOOKING_TYPES = [
  'booking_request',
  'booking_confirmed',
  'booking_cancelled',
  'tracking_started',
  'tracking_milestone',
  'tracking_ended',
  'timebank_update',
];
const CHAT_TYPES = ['chat_message'];

function prefEnabled(
  prefs: Record<string, unknown>,
  key: string,
  legacyKey: string | null,
  fallback: boolean
): boolean {
  const value = prefs[key];
  if (typeof value === 'boolean') return value;
  if (legacyKey && typeof prefs[legacyKey] === 'boolean') return prefs[legacyKey] as boolean;
  return fallback;
}

export function isNotificationEnabled(
  notification: { type: string },
  preferences: Preferences
): boolean {
  const prefs: Record<string, unknown> =
    preferences && typeof preferences === 'object' ? (preferences as Record<string, unknown>) : {};
  if (prefs.push_enabled === false) return false;
  if (SAFETY_TYPES.includes(notification.type))
    return prefEnabled(prefs, 'hazard_alerts', 'hazards', true);
  if (CHAT_TYPES.includes(notification.type)) return prefEnabled(prefs, 'chat_messages', null, false);
  if (BOOKING_TYPES.includes(notification.type))
    return prefEnabled(prefs, 'booking_updates', 'bookings', false);
  if (notification.type === 'community_event')
    return prefEnabled(prefs, 'community_posts', 'community', false);
  return true;
}

export function isExpoPushToken(token: unknown): token is string {
  return (
    typeof token === 'string' &&
    (token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken[')) &&
    token.endsWith(']')
  );
}

/** Groups active device tokens per user into expo-sendable vs native/other. */
export function partitionTokens(devices: Device[] | null | undefined) {
  const expo = new Map<string, string[]>();
  const native = new Map<string, string[]>();
  for (const device of devices ?? []) {
    if (!device || typeof device.push_token !== 'string' || device.push_token.length === 0) continue;
    const target = isExpoPushToken(device.push_token) ? expo : native;
    if (!target.has(device.user_id)) target.set(device.user_id, []);
    target.get(device.user_id)!.push(device.push_token);
  }
  return { expo, native };
}

/** Only plain JSON values travel inside an Expo push payload. */
export function sanitizeData(data: unknown): Record<string, unknown> {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      out[key] = value;
    } else if (
      key === 'actionUrls' &&
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value)
    ) {
      const actionUrls: Record<string, string> = {};
      for (const [action, url] of Object.entries(value as Record<string, unknown>)) {
        if (
          typeof url === 'string' &&
          url.startsWith('/') &&
          !url.startsWith('//') &&
          !url.includes('\\')
        ) {
          actionUrls[action] = url;
        }
      }
      if (Object.keys(actionUrls).length > 0) out.actionUrls = actionUrls;
    }
  }
  return out;
}

export function buildExpoMessage(notification: Notification, token: string) {
  const data: Record<string, unknown> = {
    ...sanitizeData(notification.data),
  };
  const bookingId = typeof data.booking_id === 'string' ? data.booking_id : null;
  if (
    [
      'booking_request',
      'booking_confirmed',
      'booking_cancelled',
      'tracking_started',
      'tracking_milestone',
      'tracking_ended',
      'timebank_update',
    ].includes(notification.type)
  ) {
    data.categoryIdentifier = 'booking';
    if (bookingId) {
      data.actionUrls = {
        OPEN_BOOKING: `/booking/${bookingId}`,
        OPEN_CHAT: `/chat/${bookingId}`,
      };
    }
  } else if (notification.type === 'chat_message') {
    data.categoryIdentifier = 'booking';
    if (bookingId)
      data.actionUrls = { OPEN_CHAT: `/chat/${bookingId}`, OPEN_BOOKING: `/booking/${bookingId}` };
  } else if (
    ['hazard_alert', 'hazard_resolved', 'missing_pet_alert', 'missing_pet_found'].includes(
      notification.type
    )
  ) {
    data.categoryIdentifier = 'safety';
    const safetyUrl =
      typeof data.hazard_id === 'string'
        ? `/hazard/${data.hazard_id}`
        : typeof data.missing_pet_id === 'string'
          ? '/missing/radar'
          : null;
    if (safetyUrl) {
      data.url = safetyUrl;
      data.actionUrls = { OPEN_ALERT: safetyUrl };
    }
  } else if (notification.type === 'community_event') {
    data.categoryIdentifier = 'community';
  }
  const message: Record<string, unknown> = {
    to: token,
    title: notification.title,
    body: notification.body,
    data: sanitizeData(data),
  };
  if (notification.data && typeof (notification.data as Record<string, unknown>).url === 'string') {
    message.channelId = 'default';
  }
  if (typeof data.categoryIdentifier === 'string') {
    message.categoryIdentifier = data.categoryIdentifier;
  }
  return message;
}

export function buildExpoMessages(notification: Notification, tokens: string[]) {
  return [...new Set(tokens ?? [])].map((token) => buildExpoMessage(notification, token));
}

/** Splits an array into chunks of at most MAX_BATCH (Expo limit). */
export function chunk<T>(items: T[], size = MAX_BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Maps Expo ticket responses back to per-message outcomes.
 * Returns { sent, failed, deadTokens } where deadTokens are tokens Expo
 * reports as DeviceNotRegistered (safe to deactivate).
 */
export function mapTickets(
  messages: Array<Record<string, unknown> & { _notificationId?: string }>,
  tickets: Array<{ status?: string; message?: string; details?: { error?: string } }>
) {
  const sent: Array<{ notificationId: string; token: string }> = [];
  const failed: Array<{ notificationId: string; token: string; error: string }> = [];
  const deadTokens: string[] = [];
  tickets.forEach((ticket, index) => {
    const message = messages[index];
    if (!message) return;
    if (ticket && ticket.status === 'ok') {
      sent.push({
        notificationId: String(message._notificationId),
        token: String(message.to),
      });
    } else {
      const code = ticket?.details?.error ?? ticket?.message ?? 'unknown';
      failed.push({
        notificationId: String(message._notificationId),
        token: String(message.to),
        error: String(code),
      });
      if (code === 'DeviceNotRegistered') deadTokens.push(String(message.to));
    }
  });
  return { sent, failed, deadTokens };
}

export function summarizeDeliveries(
  sent: Array<{ notificationId: string; token: string }>,
  failed: Array<{ notificationId: string; token: string; error: string }>
) {
  const byNotification = new Map<
    string,
    { notificationId: string; sentTokens: string[]; failures: Array<{ token: string; error: string }> }
  >();
  const entry = (notificationId: string) => {
    if (!byNotification.has(notificationId)) {
      byNotification.set(notificationId, { notificationId, sentTokens: [], failures: [] });
    }
    return byNotification.get(notificationId)!;
  };
  for (const delivery of sent ?? []) {
    entry(delivery.notificationId).sentTokens.push(delivery.token);
  }
  for (const delivery of failed ?? []) {
    entry(delivery.notificationId).failures.push({
      token: delivery.token,
      error: delivery.error,
    });
  }
  return [...byNotification.values()];
}
