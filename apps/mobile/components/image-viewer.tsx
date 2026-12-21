import { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appFonts, usePalette } from './ui';

export interface ImageViewerTarget {
  /** Display URL (signed for private buckets, local uri for fresh picks). */
  url: string;
  /** What the picture shows, e.g. "Profilfoto von Anna" or "Foto von Bello". */
  label: string;
}

/**
 * Full-screen viewer for profile and pet photos.
 *
 * Tapping a photo anywhere in the app opens it here, large and on a dark
 * backdrop. Tapping the backdrop or the close button dismisses it, Android's
 * back gesture works through `onRequestClose`.
 *
 * Deliberately built on React Native's `Modal`: the `Modal` from `expo-router`
 * navigates on dismiss, which would jump to another route after closing the
 * picture.
 */
export function ImageViewer({
  target,
  onClose,
}: {
  target: ImageViewerTarget | null;
  onClose: () => void;
}) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);
  const open = target !== null;
  const label = target?.label ?? '';

  const close = () => {
    setFailed(false);
    onClose();
  };

  return (
    <Modal
      animationType="fade"
      onRequestClose={close}
      onShow={() => setFailed(false)}
      transparent
      visible={open}
    >
      <View style={styles.root}>
        <Pressable
          accessibilityLabel="Großes Bild schließen"
          accessibilityRole="button"
          onPress={close}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityViewIsModal
          importantForAccessibility="yes"
          pointerEvents="box-none"
          style={[
            styles.content,
            { paddingTop: insets.top + 56, paddingBottom: insets.bottom + 24 },
          ]}
        >
          {target !== null && !failed ? (
            <Image
              accessibilityLabel={label}
              resizeMode="contain"
              source={{ uri: target.url }}
              onError={() => setFailed(true)}
              style={styles.image}
            />
          ) : (
            <View style={styles.errorBox}>
              <MaterialCommunityIcons color="#ffffff" name="image-off-outline" size={40} />
              <Text style={styles.errorText}>
                {failed
                  ? 'Das Bild konnte nicht geladen werden. Bitte versuche es später erneut.'
                  : ''}
              </Text>
            </View>
          )}
          {label !== '' ? <Text style={styles.caption}>{label}</Text> : null}
        </View>
        <Pressable
          accessibilityLabel="Großes Bild schließen"
          accessibilityRole="button"
          hitSlop={12}
          onPress={close}
          style={[
            styles.closeButton,
            { top: insets.top + 12, backgroundColor: c.surfaceContainerLowest },
          ]}
        >
          <MaterialCommunityIcons color={c.onSurface} name="close" size={24} />
        </Pressable>
      </View>
    </Modal>
  );
}

/**
 * State helper for screens with several photos: `target` feeds `ImageViewer`,
 * `open(url, label)` shows one picture.
 */
export function useImageViewer() {
  const [target, setTarget] = useState<ImageViewerTarget | null>(null);
  return {
    target,
    open: (url: string, label: string) => setTarget({ url, label }),
    close: () => setTarget(null),
  };
}

/**
 * Small text button next to a photo: "Profilbild anzeigen" / "Foto anzeigen".
 * The photo itself keeps its own job (page navigation, selection, upload), so
 * opening the large picture never competes with it.
 */
export function ImageViewerButton({
  url,
  label,
  text = 'Profilbild anzeigen',
  onOpen,
  style,
}: {
  url: string | null | undefined;
  /** Caption shown in the enlarged view, e.g. "Profilbild von Anna". */
  label: string;
  text?: string;
  onOpen: (url: string, label: string) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const c = usePalette();
  if (!url) return null;
  return (
    <Pressable
      accessibilityLabel={`${label} groß anzeigen`}
      accessibilityRole="button"
      hitSlop={8}
      onPress={() => onOpen(url, label)}
      style={({ pressed }) => [
        styles.viewerButton,
        style,
        pressed ? styles.viewerButtonPressed : null,
      ]}
    >
      <MaterialCommunityIcons color={c.primary} name="magnify-plus-outline" size={16} />
      <Text style={[styles.viewerButtonText, { color: c.primary }]}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)' },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { width: '100%', flex: 1 },
  caption: {
    marginTop: 16,
    color: '#ffffff',
    fontFamily: appFonts.bold,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  errorBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  errorText: {
    color: '#ffffff',
    fontFamily: appFonts.medium,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 320,
  },
  closeButton: {
    position: 'absolute',
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  viewerButtonPressed: { opacity: 0.6 },
  viewerButtonText: { fontFamily: appFonts.bold, fontSize: 12, lineHeight: 16 },
});
