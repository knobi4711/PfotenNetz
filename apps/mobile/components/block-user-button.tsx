import { Alert, Pressable, StyleSheet, Text } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  blockUserErrorMessage,
  useBlockStatus,
  useBlockUser,
  useUnblockUser,
} from '@pfotennetz/supabase';
import { appFonts, usePalette } from './ui';

/**
 * Block/unblock action for a user profile or chat.
 *
 * Google Play requires apps with user-generated content to offer blocking.
 * The block is enforced by the database (RLS) for chat, contact requests and
 * bookings; the helper search hides blocked profiles.
 */
export function BlockUserButton({
  userId,
  displayName,
  variant = 'link',
  onBlocked,
  onUnblocked,
}: {
  userId: string | null | undefined;
  displayName?: string | null | undefined;
  variant?: 'link' | 'icon';
  onBlocked?: () => void;
  onUnblocked?: () => void;
}) {
  const c = usePalette();
  const status = useBlockStatus(userId ?? undefined);
  const block = useBlockUser();
  const unblock = useUnblockUser();
  const blocked = status.data === true;
  const pending = status.isPending || block.isPending || unblock.isPending;
  const person = displayName?.trim() || 'Diese Person';

  const runBlock = () => {
    if (userId === null || userId === undefined) return;
    block.mutate(userId, {
      onSuccess: () => onBlocked?.(),
      onError: (error) => Alert.alert('Blockieren fehlgeschlagen', blockUserErrorMessage(error)),
    });
  };

  const runUnblock = () => {
    if (userId === null || userId === undefined) return;
    unblock.mutate(userId, {
      onSuccess: () => onUnblocked?.(),
      onError: (error) =>
        Alert.alert('Blockierung aufheben fehlgeschlagen', blockUserErrorMessage(error)),
    });
  };

  const confirm = () => {
    if (pending || userId === null || userId === undefined) return;
    if (blocked) {
      Alert.alert('Blockierung aufheben?', `${person} kann dir danach wieder schreiben.`, [
        { text: 'Abbrechen', style: 'cancel' },
        { text: 'Aufheben', onPress: runUnblock },
      ]);
      return;
    }
    Alert.alert(
      `${person} blockieren?`,
      'Ihr könnt euch danach keine Nachrichten mehr schicken und keine neuen Betreuungen anfragen. Du kannst die Blockierung jederzeit aufheben.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        { text: 'Blockieren', style: 'destructive', onPress: runBlock },
      ]
    );
  };

  if (variant === 'icon') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={blocked ? 'Blockierung aufheben' : 'Person blockieren'}
        disabled={pending || userId === null || userId === undefined}
        onPress={confirm}
        style={styles.iconButton}
      >
        <MaterialCommunityIcons
          name={blocked ? 'account-check-outline' : 'account-cancel-outline'}
          size={24}
          color={blocked ? c.primary : c.onSurfaceVariant}
        />
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={blocked ? 'Blockierung aufheben' : 'Person blockieren'}
      disabled={pending || userId === null || userId === undefined}
      onPress={confirm}
      style={styles.link}
    >
      <Text style={[styles.linkText, { color: blocked ? c.primary : c.error }]}>
        {blocked ? 'Blockierung aufheben' : 'Blockieren'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  iconButton: { padding: 6, marginLeft: 4 },
  link: { alignSelf: 'flex-start', paddingVertical: 6 },
  linkText: { fontFamily: appFonts.semibold, fontSize: 13 },
});
