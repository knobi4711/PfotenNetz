import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { notificationDeepLink } from '../notifications/queries';

/**
 * Schutz gegen genau den Fehler, der den Booking-Link unklickbar gemacht hat:
 * Eine Route, die im Web existiert, aber in `WEB_ROOT_PATHS` fehlt. Der Test
 * liest die echten Seiten-Dateien der Web-App und prüft jeden Pfad.
 */
const here = dirname(fileURLToPath(import.meta.url));

/**
 * Ordner, die keine Seiten sind oder bewusst nicht aus Benachrichtigungen
 * angesteuert werden: /.well-known (Asset-Endpunkt), /account (nur über
 * /account/delete), /reset-password (Login-Link), /api.
 */
const NOT_LINKED = new Set(['/.well-known', '/account', '/reset-password', '/api']);

function findWebAppDir(): string | null {
  let dir = here;
  for (let i = 0; i < 10; i += 1) {
    const candidate = join(dir, 'apps', 'web', 'src', 'app');
    try {
      readdirSync(candidate);
      return candidate;
    } catch {
      const parent = dirname(dir);
      if (parent === dir) return null;
      dir = parent;
    }
  }
  return null;
}

/** Alle Verzeichnisse unterhalb `app`, die eine page.tsx enthalten. */
function webPageRoutes(appDir: string): string[] {
  const routes: string[] = [];
  const walk = (dir: string, prefix: string) => {
    const entries = readdirSync(dir, { withFileTypes: true });
    if (entries.some((entry) => entry.isFile() && entry.name === 'page.tsx')) {
      routes.push(prefix === '' ? '/' : prefix);
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      // Dynamische Segmente ersetzen wir durch einen Beispielwert.
      const segment = entry.name.startsWith('[') ? 'abc' : entry.name;
      walk(join(dir, entry.name), `${prefix}/${segment}`);
    }
  };
  walk(appDir, '');
  return routes.filter((route) => !NOT_LINKED.has(route) && !route.includes('/api'));
}

describe('notificationDeepLink deckt alle Web-Seiten ab', () => {
  it('verlinkt jede echte Seite und ihre Detailpfade', () => {
    const appDir = findWebAppDir();
    if (appDir === null) return; // Web-App nicht im Arbeitsverzeichnis

    const missing = webPageRoutes(appDir).filter(
      (route) => notificationDeepLink({ data: { url: route } }, 'web') === null
    );
    expect(missing).toEqual([]);
  });

  it('verlinkt Detail-IDs unterhalb bekannter Seiten', () => {
    expect(notificationDeepLink({ data: { url: '/booking/abc' } }, 'web')).toBe('/booking/abc');
    expect(notificationDeepLink({ data: { url: '/helper/abc' } }, 'web')).toBe('/helper/abc');
    expect(notificationDeepLink({ data: { url: '/chat/abc' } }, 'web')).toBe('/chat/abc');
    expect(notificationDeepLink({ data: { url: '/pets/abc/emergency' } }, 'web')).toBe(
      '/pets/abc/emergency'
    );
  });
});
