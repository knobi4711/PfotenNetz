'use client';

import { blockUserErrorMessage, useBlockedUsers, useUnblockUser } from '@pfotennetz/supabase';

/** Verwaltung der eigenen Blockierungen (Web-Parität zur App). */
export function BlockedUsersCard() {
  const blocked = useBlockedUsers();
  const unblock = useUnblockUser();

  if (blocked.isPending) return null;
  if (blocked.isError) {
    return (
      <section className="card p-7">
        <h2 className="text-xl font-extrabold text-on-surface">Blockierte Nutzer:innen</h2>
        <p role="alert" className="mt-2 text-sm text-red-700">
          Liste konnte nicht geladen werden: {blocked.error.message}
        </p>
      </section>
    );
  }

  return (
    <section className="card p-7">
      <h2 className="text-xl font-extrabold text-on-surface">Blockierte Nutzer:innen</h2>
      <p className="mt-2 text-sm text-on-surface-variant">
        Blockierte Personen können dir keine Nachrichten schicken, keine Betreuungen anfragen und
        erscheinen nicht in deiner Helfersuche.
      </p>
      {blocked.data?.length ? (
        <ul className="mt-4 space-y-2">
          {blocked.data.map((entry) => (
            <li
              key={entry.blocked_id}
              className="flex items-center justify-between gap-3 rounded-xl border border-outline-variant/40 p-3"
            >
              <span className="text-sm font-semibold">
                {entry.display_name || 'Unbekanntes Profil'}
              </span>
              <button
                type="button"
                className="text-sm font-bold text-primary underline underline-offset-4 disabled:opacity-50"
                disabled={unblock.isPending}
                onClick={() => {
                  if (!window.confirm('Blockierung aufheben?')) return;
                  unblock.mutate(entry.blocked_id, {
                    onError: (error) => window.alert(blockUserErrorMessage(error)),
                  });
                }}
              >
                Aufheben
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-on-surface-variant">Du hast niemanden blockiert.</p>
      )}
    </section>
  );
}
