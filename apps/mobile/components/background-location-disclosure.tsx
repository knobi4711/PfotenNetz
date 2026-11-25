import type { ComponentProps } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { webBaseUrl } from '../lib/web-url';
import { ActionButton, appFonts, usePalette } from './ui';

/**
 * Prominent disclosure for `ACCESS_BACKGROUND_LOCATION`.
 *
 * Google Play requires an in-app disclosure *before* the background location
 * permission is requested: it must name the data, the purpose and the fact
 * that collection continues while the app is closed, and the user has to
 * confirm it with an explicit action. Without this sheet the release was
 * rejected (policy "Prominent Disclosure & Consent").
 *
 * Keep the wording aligned with the privacy policy section
 * "Standortdaten und Hintergrund-Tracking" in `apps/web/src/app/legal/privacy`.
 */
export function BackgroundLocationDisclosure({
  visible,
  onAccept,
  onDecline,
}: {
  visible: boolean;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const c = usePalette();
  const insets = useSafeAreaInsets();

  const openPrivacyPolicy = () => {
    void WebBrowser.openBrowserAsync(`${webBaseUrl()}/legal/privacy`).catch(() => undefined);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDecline}>
      <View style={styles.root}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hinweis zum Hintergrundstandort schließen"
          onPress={onDecline}
          style={styles.backdrop}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.panel,
            { backgroundColor: c.surfaceContainerLow, paddingBottom: 18 + insets.bottom },
          ]}
        >
          <View style={styles.handle} />
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={[styles.iconBubble, { backgroundColor: c.primaryFixed }]}>
              <MaterialCommunityIcons name="map-marker-radius" size={30} color={c.onPrimaryFixed} />
            </View>

            <Text accessibilityRole="header" style={[styles.title, { color: c.onSurface }]}>
              Standort im Hintergrund
            </Text>
            <Text style={[styles.intro, { color: c.onSurfaceVariant }]}>
              Damit die Tierhalter:in die Gassi-Runde live verfolgen kann, erfasst PfotenNetz deinen
              Standort auch dann, wenn die App geschlossen ist oder nicht im Vordergrund läuft – nur
              während einer aktiven Betreuung.
            </Text>

            <View style={styles.bullets}>
              <DisclosureBullet
                icon="crosshairs-gps"
                text="Erfasst wird dein genauer Standort (GPS), etwa alle 10 Sekunden oder nach 10 Metern."
              />
              <DisclosureBullet
                icon="paw"
                text="Verwendet wird er für die Live-Karte der Betreuung und für den Alarm, wenn du die vereinbarte Sicherheitszone verlässt."
              />
              <DisclosureBullet
                icon="account-multiple"
                text="Sichtbar ist er nur für dich und die Tierhalter:in dieser Betreuung."
              />
              <DisclosureBullet
                icon="stop-circle-outline"
                text="Beenden kannst du das jederzeit über „Tracking beenden“. Ohne aktive Betreuung wird kein Standort erfasst."
              />
            </View>

            <Text style={[styles.footnote, { color: c.onSurfaceVariant }]}>
              Danach fragt das System nach der Standort-Berechtigung. Wähle dort „Immer erlauben“,
              damit das Tracking auch bei geschlossener App funktioniert.
            </Text>

            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Datenschutzhinweise öffnen"
              onPress={openPrivacyPolicy}
              style={styles.linkRow}
            >
              <Text style={[styles.link, { color: c.primary }]}>Datenschutzhinweise lesen</Text>
              <MaterialCommunityIcons name="open-in-new" size={14} color={c.primary} />
            </Pressable>
          </ScrollView>

          <ActionButton title="Zustimmen" onPress={onAccept} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hintergrundstandort nicht erlauben"
            onPress={onDecline}
            style={[styles.decline, { borderColor: c.outlineVariant }]}
          >
            <Text style={[styles.declineText, { color: c.onSurface }]}>Nicht jetzt</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function DisclosureBullet({
  icon,
  text,
}: {
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  text: string;
}) {
  const c = usePalette();
  return (
    <View style={styles.bulletRow}>
      <MaterialCommunityIcons name={icon} size={16} color={c.primary} style={styles.bulletIcon} />
      <Text style={[styles.bulletText, { color: c.onSurface }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  panel: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 10,
    maxHeight: '90%',
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(128, 128, 128, 0.4)',
    marginBottom: 12,
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrollContent: { paddingBottom: 16 },
  iconBubble: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontFamily: appFonts.extrabold,
    fontSize: 22,
    lineHeight: 28,
  },
  intro: {
    fontFamily: appFonts.regular,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
  },
  bullets: { marginTop: 14, gap: 10 },
  bulletRow: { flexDirection: 'row', gap: 10 },
  bulletIcon: { marginTop: 2 },
  bulletText: {
    flex: 1,
    fontFamily: appFonts.regular,
    fontSize: 14,
    lineHeight: 21,
  },
  footnote: {
    fontFamily: appFonts.regular,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 16,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    alignSelf: 'flex-start',
  },
  link: { fontFamily: appFonts.semibold, fontSize: 13 },
  decline: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  declineText: { fontFamily: appFonts.semibold, fontSize: 15 },
});
