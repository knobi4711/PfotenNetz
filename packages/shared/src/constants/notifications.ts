/**
 * Push- und E-Mail-Einstellungen eines Profils.
 *
 * Die Schlüssel müssen überall identisch heißen: Datenbank-Default,
 * Profilformulare in Web und Mobile und die Edge Function
 * (`supabase/functions/_shared/push.ts`). Frühere Fassungen nutzten
 * `hazards`, `bookings` und `community`; diese Altlast wird beim Lesen
 * weiterhin verstanden.
 */
export const NOTIFICATION_PREF_KEYS = {
  push: 'push_enabled',
  email: 'email_enabled',
  hazard: 'hazard_alerts',
  booking: 'booking_updates',
  chat: 'chat_messages',
  community: 'community_posts',
} as const;

export type NotificationPreferences = {
  push_enabled: boolean;
  email_enabled: boolean;
  hazard_alerts: boolean;
  booking_updates: boolean;
  chat_messages: boolean;
  community_posts: boolean;
};

/**
 * Gefahren- und Vermisst-Warnungen sind der Zweck der App und deshalb aktiv.
 * Alles andere ist opt-in.
 */
export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  push_enabled: true,
  email_enabled: true,
  hazard_alerts: true,
  booking_updates: false,
  chat_messages: false,
  community_posts: false,
};

const LEGACY_KEYS: Record<string, keyof NotificationPreferences> = {
  hazards: 'hazard_alerts',
  bookings: 'booking_updates',
  community: 'community_posts',
};

function readBoolean(source: Record<string, unknown>, key: string): boolean | null {
  const value = source[key];
  return typeof value === 'boolean' ? value : null;
}

/** Liest gespeicherte Einstellungen, versteht alte Schlüssel und füllt Lücken. */
export function readNotificationPreferences(raw: unknown): NotificationPreferences {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const result = { ...DEFAULT_NOTIFICATION_PREFERENCES };
  for (const key of Object.keys(DEFAULT_NOTIFICATION_PREFERENCES) as Array<
    keyof NotificationPreferences
  >) {
    const value = readBoolean(source, key);
    if (value !== null) {
      result[key] = value;
      continue;
    }
    const legacyName = Object.entries(LEGACY_KEYS).find(([, target]) => target === key)?.[0];
    const legacy = legacyName ? readBoolean(source, legacyName) : null;
    if (legacy !== null) result[key] = legacy;
  }
  return result;
}

/** Nur die vom Nutzer gesetzten Werte, damit Teil-Updates möglich bleiben. */
export function toNotificationPrefsPayload(
  preferences: NotificationPreferences
): NotificationPreferences {
  return { ...preferences };
}
