import { Pressable, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { usePalette } from './ui';

/**
 * Star toggle for one helper. The parent owns the favorite state so nearby
 * results and the favorites list stay consistent and errors stay visible.
 */
export function FavoriteStarButton({
  helperName,
  favorite,
  pending,
  onToggle,
  size = 20,
}: {
  helperName: string;
  favorite: boolean;
  pending: boolean;
  onToggle: () => void;
  size?: number;
}) {
  const c = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        favorite
          ? `${helperName} aus den Favoriten entfernen`
          : `${helperName} zu den Favoriten hinzufügen`
      }
      accessibilityHint={
        favorite
          ? 'Der Eintrag verschwindet aus deinen Favoriten.'
          : 'Der Eintrag erscheint oben bei deinen Favoriten.'
      }
      accessibilityState={{ selected: favorite, disabled: pending, busy: pending }}
      disabled={pending}
      hitSlop={6}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: favorite ? c.tertiaryFixed : c.surfaceContainerHigh,
          opacity: pending ? 0.5 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <MaterialCommunityIcons
        name={favorite ? 'star' : 'star-outline'}
        size={size}
        color={favorite ? c.tertiary : c.onSurfaceVariant}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
