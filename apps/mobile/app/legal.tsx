import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
  IMPRINT_PATH,
  LEGAL_ENTITY,
  PLATFORM_BROKER_NOTICE,
  legalEntityAddressLine,
} from '@pfotennetz/shared';
import {
  ActionButton,
  AppHeader,
  Card,
  SectionTitle,
  appFonts,
  usePalette,
} from '../components/ui';
import { webBaseUrl } from '../lib/web-url';

function openWeb(path: string): void {
  void WebBrowser.openBrowserAsync(`${webBaseUrl()}${path}`).catch(() => undefined);
}

export default function LegalScreen() {
  const c = usePalette();
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.surface }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppHeader
          title="Rechtliche Hinweise"
          subtitle="Anbieter, Vermittlungsrolle und Hinweise zur Nutzung."
        />
        <Card>
          <SectionTitle>Anbieter</SectionTitle>
          <Text style={[styles.text, { color: c.onSurface }]}>
            {LEGAL_ENTITY.operatorName}
            {'\n'}
            {legalEntityAddressLine()}
            {'\n'}
            {LEGAL_ENTITY.email}
          </Text>
        </Card>
        <Card>
          <SectionTitle>Vermittlung und Haftung</SectionTitle>
          <Text style={[styles.text, { color: c.onSurface }]}>{PLATFORM_BROKER_NOTICE}</Text>
          <Text style={[styles.text, { color: c.onSurface }]}>
            Nutzer:innen prüfen Eignung, Angaben und eigenen Versicherungsschutz selbst.
          </Text>
        </Card>
        <Card>
          <SectionTitle>Sicheres Kennenlernen</SectionTitle>
          <Text style={[styles.text, { color: c.onSurface }]}>
            Vor der ersten Betreuung ist ein persönliches Probetreffen zu vereinbaren. Private
            Kontaktdaten sollen zunächst im geschützten Chat bleiben.
          </Text>
        </Card>
        <Card>
          <SectionTitle>Vergütung</SectionTitle>
          <Text style={[styles.text, { color: c.onSurface }]}>
            Vorrangig ist ehrenamtliche Gegenseitigkeit über Nachbarschafts-Stunden. Geldzahlungen
            können steuer- oder gewerberechtliche Folgen haben und sind von den Beteiligten selbst
            zu prüfen. Die App führt keine Zahlungen aus.
          </Text>
        </Card>
        <ActionButton
          title="Impressum öffnen"
          variant="secondary"
          onPress={() => openWeb(IMPRINT_PATH)}
        />
        <ActionButton
          title="Datenschutzhinweise öffnen"
          variant="secondary"
          onPress={() => openWeb('/legal/privacy')}
        />
        <ActionButton title="Schließen" variant="secondary" onPress={() => router.back()} />
        <Text style={[styles.meta, { color: c.onSurfaceVariant }]}>
          Stand: {LEGAL_ENTITY.updatedAt}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  text: { fontFamily: appFonts.regular, fontSize: 14, lineHeight: 22 },
  meta: { fontFamily: appFonts.regular, fontSize: 12, textAlign: 'center', marginTop: 8 },
});
