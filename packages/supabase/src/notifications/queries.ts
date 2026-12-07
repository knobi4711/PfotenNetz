import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

export type Notification = Database['public']['Tables']['notifications']['Row'];
export type NotificationType = Database['public']['Enums']['notification_type'];

export const NOTIFICATION_LIMIT = 50;

async function requireUserId(client: SupabaseClient<Database>): Promise<string> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (user === null) throw new Error('Not authenticated');
  return user.id;
}

/** Own notifications, newest first. */
export async function fetchOwnNotifications(
  client: SupabaseClient<Database>,
  limit: number = NOTIFICATION_LIMIT
): Promise<Notification[]> {
  const userId = await requireUserId(client);
  const safeLimit =
    Number.isInteger(limit) && limit > 0 ? Math.min(limit, 100) : NOTIFICATION_LIMIT;
  const { data, error } = await client
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(safeLimit);
  if (error) throw error;
  return data ?? [];
}

/** Number of unread notifications for the caller. */
export async function fetchUnreadCount(client: SupabaseClient<Database>): Promise<number> {
  const userId = await requireUserId(client);
  const { count, error } = await client
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('read_at', null);
  if (error) throw error;
  return count ?? 0;
}

/** Marks one own notification as read. */
export async function markNotificationRead(
  client: SupabaseClient<Database>,
  notificationId: string
): Promise<void> {
  const userId = await requireUserId(client);
  const { error } = await client
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .eq('user_id', userId)
    .is('read_at', null);
  if (error) throw error;
}

/** Marks all own unread notifications as read. */
export async function markAllNotificationsRead(client: SupabaseClient<Database>): Promise<void> {
  const userId = await requireUserId(client);
  const { error } = await client
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null);
  if (error) throw error;
}

export function notificationDeepLink(
  notification: Pick<Notification, 'data'>,
  target: 'default' | 'web' = 'default'
): string | null {
  const data = notification.data;
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const values = data as Record<string, unknown>;
  const url =
    target === 'web' && typeof values['web_url'] === 'string' ? values['web_url'] : values['url'];
  if (typeof url !== 'string' || !url.startsWith('/')) return null;
  return target === 'web' ? mobileRouteToWebPath(url) : url;
}

/**
 * Erlaubte Web-Seiten. Die Datenbank schreibt Links in Mobil-Schreibweise
 * (`/(tabs)/profile`) oder als neutrale Detailpfade (`/booking/<id>`), weil Push
 * dem App-Router folgt. Im Browser führte das ins Leere (404) — deshalb diese
 * Übersetzung.
 *
 * Regeln (bewusst großzügig, damit neue Benachrichtigungstypen nicht wieder
 * stillschweigend unklickbar werden):
 *   * `/(tabs)/<name>` wird zu `/<name>` bzw. `/` für home/index.
 *   * Pfade mit Detail-ID, deren erste Stufe eine bekannte Web-Seite ist
 *     (`/booking/<id>`, `/helper/<id>`, `/chat/<id>`, …), bleiben erhalten.
 *   * Alles, was keine echte Web-Seite ist, wird nicht verlinkt.
 */
const WEB_ROOT_PATHS = new Set([
  '/',
  '/home',
  '/profile',
  '/explore',
  '/pets',
  '/calendar',
  '/notifications',
  '/booking',
  '/bookings',
  '/chat',
  '/emergency',
  '/community',
  '/marketplace',
  '/missing',
  '/hazard',
  '/tracking',
  '/helper',
  '/admin/reports',
  '/admin/verifications',
  '/account/delete',
  '/impressum',
  '/kinderschutz',
  '/legal/terms',
  '/legal/privacy',
]);

const MOBILE_TAB_ALIASES: Record<string, string> = {
  home: '/',
  index: '/',
  profile: '/profile',
  explore: '/explore',
  pets: '/pets',
  calendar: '/calendar',
  tracking: '/notifications',
};

function mobileRouteToWebPath(path: string): string | null {
  const base = (path.split('?')[0] ?? path).replace(/\/+$/, '');
  if (base === '') return '/';

  // Mobil-Schreibweise `/(tabs)/x`
  const tabMatch = /^\/\(tabs\)\/([a-z0-9_-]+)$/i.exec(base);
  if (tabMatch) {
    return MOBILE_TAB_ALIASES[(tabMatch[1] ?? '').toLowerCase()] ?? null;
  }

  if (WEB_ROOT_PATHS.has(base)) return base;

  // Detailseiten: /booking/<id>, /helper/<id>, /chat/<id>, /pets/<id>/emergency …
  const segments = base.split('/').filter(Boolean);
  const root = segments.length > 0 ? `/${segments[0]}` : '/';
  if (WEB_ROOT_PATHS.has(root) && segments.length >= 2) return base;

  return null;
}

/**
 * Subscribes to the caller's notification rows (INSERT + UPDATE).
 * Returns an unsubscribe function. The caller invalidates its queries
 * inside onEvent; no payload parsing happens here.
 */
export function subscribeNotifications(
  client: SupabaseClient<Database>,
  userId: string,
  onEvent: () => void
): () => void {
  const channel: RealtimeChannel = client
    .channel(`notifications:${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${userId}`,
      },
      () => {
        onEvent();
      }
    )
    .subscribe();
  return () => {
    void client.removeChannel(channel);
  };
}
