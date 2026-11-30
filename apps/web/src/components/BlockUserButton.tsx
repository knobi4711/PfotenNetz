'use client';

import {
  blockUserErrorMessage,
  useBlockStatus,
  useBlockUser,
  useUnblockUser,
} from '@pfotennetz/supabase';

/**
 * Blockieren im Web. Die Wirkung ist serverseitig (RLS) identisch zur App:
 * Chats, Kennenlernanfragen und neue Betreuungen zwischen beiden Richtungen
 * werden abgewiesen, und die Person verschwindet aus der Helfersuche.
 */
export function BlockUserButton({
  userId,
  displayName,
  onChanged,
}: {
  userId: string | null | undefined;
  displayName?: string | null | undefined;
  onChanged?: () => void;
}) {
  const status = useBlockStatus(userId ?? undefined);
  const block = useBlockUser();
  const unblock = useUnblockUser();
  const blocked = status.data === true;
  const pending = status.isPending || block.isPending || unblock.isPending;
  const person = displayName?.trim() || 'Diese Person';

  const onClick = () => {
    if (!userId || pending) return;
    if (blocked) {
      if (!window.confirm(`Blockierung von ${person} aufheben?`)) return;
      unblock.mutate(userId, {
        onSuccess: () => onChanged?.(),
        onError: (error) => window.alert(blockUserErrorMessage(error)),
      });
      return;
    }
    if (
      !window.confirm(
        `${person} blockieren? Ihr könnt euch danach keine Nachrichten mehr schicken und keine neuen Betreuungen anfragen. Du kannst die Blockierung jederzeit aufheben.`
      )
    )
      return;
    block.mutate(userId, {
      onSuccess: () => onChanged?.(),
      onError: (error) => window.alert(blockUserErrorMessage(error)),
    });
  };

  return (
    <button
      type="button"
      className="mt-3 w-full text-sm font-bold text-error underline underline-offset-4 disabled:opacity-50"
      disabled={pending || !userId}
      onClick={onClick}
    >
      {blocked ? 'Blockierung aufheben' : 'Blockieren'}
    </button>
  );
}
