import { useState } from 'react';
import { Linking, StyleSheet, Text } from 'react-native';
import { needsLegalReacceptance, useOwnConsents, useRecordConsent } from '@pfotennetz/supabase';
import { LEGAL_VERSION } from '@pfotennetz/shared';
import { ActionButton, Card, SectionTitle, appFonts, usePalette } from './ui';
import { webBaseUrl } from '../lib/web-url';

/**
 * AGB und Datenschutz haben sich geändert: Wer die aktuelle Fassung noch nicht
 * akzeptiert hat, bestätigt sie hier einmalig. Gleiche Logik wie im Web
 * (`LegalReacceptanceNotice`), nur als Karte im Profil statt als Overlay.
 */
export function LegalReacceptanceCard() {
  const c = usePalette();
  const consents = useOwnConsents();
  const record = useRecordConsent();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || consents.isPending || consents.isError || consents.data === undefined) {
    return null;
  }
  if (needsLegalReacceptance(consents.data, LEGAL_VERSION) === false) return null;

  const confirm = async () => {
    await record.mutateAsync({
      kind: 'terms',
      documentVersion: LEGAL_VERSION,
      source: 'app',
    });
    await record.mutateAsync({
      kind: 'privacy',
      documentVersion: LEGAL_VERSION,
      source: 'app',
    });
    setDismissed(true);
  };

  return (
    <Card accentColor={c.primary}>
      <SectionTitle>Nutzungsbedingungen und Datenschutz angepasst</SectionTitle>
      <Text style={[styles.text, { color: c.onSurfaceVariant }]}>
        Wir haben die Texte zum Identitätsnachweis ergänzt: Selfie mit Ausweis, Admin-Vorprüfung und
        die Bestätigung beim ersten Treffen. Bitte bestätige die aktualisierte Fassung einmalig.
      </Text>
      <ActionButton
        title="Ich stimme zu"
        pending={record.isPending}
        onPress={() => void confirm()}
      />
      <ActionButton
        title="Nutzungsbedingungen lesen"
        variant="secondary"
        onPress={() => void Linking.openURL(`${webBaseUrl()}/legal/terms`).catch(() => undefined)}
      />
      <ActionButton
        title="Datenschutz lesen"
        variant="secondary"
        onPress={() => void Linking.openURL(`${webBaseUrl()}/legal/privacy`).catch(() => undefined)}
      />
      <ActionButton title="Später" variant="secondary" onPress={() => setDismissed(true)} />
      {record.isError ? (
        <Text style={[styles.error, { color: c.error }]}>{record.error.message}</Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  text: {
    fontFamily: appFonts.regular,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 6,
    marginBottom: 8,
  },
  error: { fontFamily: appFonts.semibold, fontSize: 12, marginTop: 6 },
});
