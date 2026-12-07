import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import {
  IDENTITY_CHECK_GRACE_DAYS,
  useBookingIdentityStatus,
  useOwnProfile,
  useRecordIdentityCheck,
} from '@pfotennetz/supabase';
import {
  ActionButton,
  Card,
  ErrorBox,
  InfoRow,
  LoadingView,
  SectionTitle,
  appFonts,
  usePalette,
} from './ui';

/**
 * Live-Check bei der Betreuung: Der Tierhalter gleicht den Helfer persönlich mit
 * dem Ausweis ab. Erst danach gilt die Identität dauerhaft als bestätigt; eine
 * Verweigerung bricht die Betreuung ab und informiert die Administration.
 *
 * Der Live-Check ist auch nach dem Abschluss noch möglich (binnen
 * IDENTITY_CHECK_GRACE_DAYS), damit ein vergessener Abgleich nicht dauerhaft
 * die Verifizierung der Helferin verhindert.
 */
export function IdentityCheckCard({ bookingId }: { bookingId: string }) {
  const c = usePalette();
  const profile = useOwnProfile();
  const status = useBookingIdentityStatus(bookingId);
  const record = useRecordIdentityCheck();
  const [confirmingFailed, setConfirmingFailed] = useState(false);
  const [note, setNote] = useState('');

  if (status.isPending || profile.isPending) {
    return <LoadingView label="Identitätsprüfung wird geladen …" />;
  }
  const value = status.data;
  const viewer = profile.data;
  if (!value || !viewer) {
    return null;
  }

  if (value.check_outcome) {
    return (
      <Card>
        <SectionTitle>Identitätsprüfung</SectionTitle>
        <Text
          style={[
            styles.result,
            { color: value.check_outcome === 'confirmed' ? c.success : c.error },
          ]}
        >
          {value.check_outcome === 'confirmed'
            ? 'Identität bestätigt – die Person gilt jetzt als authentifiziert.'
            : 'Identität nicht bestätigt. Die Betreuung ist abgebrochen; die Administration wurde informiert.'}
        </Text>
        {value.check_by_name ? (
          <InfoRow
            label="Erfasst von"
            value={`${value.check_by_name}${
              value.checked_at
                ? ` am ${new Date(value.checked_at).toLocaleDateString('de-DE')}`
                : ''
            }`}
          />
        ) : null}
      </Card>
    );
  }

  if (value.helper_verified_via === 'identity_live') {
    return (
      <Card>
        <SectionTitle>Identitätsprüfung</SectionTitle>
        <Text style={[styles.result, { color: c.onSurfaceVariant }]}>
          Die Identität dieser Person wurde bereits bei einer früheren Betreuung bestätigt.
        </Text>
      </Card>
    );
  }

  const precheck =
    value.helper_verified_via === 'identity_selfie' || value.helper_verified_via === 'identity';

  return (
    <Card>
      <SectionTitle>Identität beim Treffen prüfen</SectionTitle>
      <Text style={[styles.result, { color: c.onSurface }]}>
        {value.helper_name} ist noch nicht dauerhaft verifiziert.{' '}
        {precheck
          ? 'Das Selfie wurde vorab geprüft, aber niemand hat die Person mit dem Ausweis abgeglichen.'
          : 'Es gibt noch keine Vorprüfung.'}{' '}
        Bitte vergleiche beim ersten Treffen den Ausweis mit dem Gesicht. Ein vergessener Abgleich
        lässt sich hier noch bis {IDENTITY_CHECK_GRACE_DAYS} Tage nach der Betreuung nachholen.
      </Text>
      {value.helper_precheck_expires_at ? (
        <Text style={[styles.meta, { color: c.onSurfaceVariant }]}>
          Vorprüfung gültig bis{' '}
          {new Date(value.helper_precheck_expires_at).toLocaleDateString('de-DE')}.
        </Text>
      ) : null}
      <TextInput
        accessibilityLabel="Bemerkung, optional"
        editable={!record.isPending}
        maxLength={500}
        multiline
        onChangeText={setNote}
        placeholder="Bemerkung (optional)"
        placeholderTextColor={c.placeholder}
        style={[
          styles.input,
          {
            color: c.onSurface,
            borderColor: c.outlineVariant,
            backgroundColor: c.surfaceContainerLow,
          },
        ]}
        value={note}
      />
      {record.isError ? <ErrorBox message={record.error.message} /> : null}
      {confirmingFailed ? (
        <View style={[styles.confirm, { backgroundColor: c.surfaceContainerLow }]}>
          <Text style={[styles.result, { color: c.onSurface }]}>
            Identität nicht bestätigen? Die Administration wird informiert; eine noch nicht
            abgeschlossene Betreuung wird abgebrochen.
          </Text>
          <ActionButton
            title="Ja, nicht bestätigen"
            variant="danger"
            pending={record.isPending}
            onPress={() =>
              record.mutate(
                { bookingId, confirmed: false, note: note.trim() || null },
                { onSettled: () => setConfirmingFailed(false) }
              )
            }
          />
          <ActionButton
            title="Abbrechen"
            variant="secondary"
            onPress={() => setConfirmingFailed(false)}
          />
        </View>
      ) : (
        <>
          <ActionButton
            title="Identität bestätigt"
            pending={record.isPending}
            onPress={() => record.mutate({ bookingId, confirmed: true, note: note.trim() || null })}
          />
          <ActionButton
            title="Identität nicht bestätigt"
            variant="danger"
            pending={record.isPending}
            onPress={() => setConfirmingFailed(true)}
          />
        </>
      )}
      {viewer.role === 'admin' ? (
        <Text style={[styles.meta, { color: c.onSurfaceVariant }]}>
          Als Administrator:in kannst du die Prüfung auch stellvertretend erfassen.
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  result: { fontFamily: appFonts.regular, fontSize: 14, lineHeight: 21, marginTop: 6 },
  meta: { fontFamily: appFonts.regular, fontSize: 12, lineHeight: 18, marginTop: 6 },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    minHeight: 60,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
    fontFamily: appFonts.regular,
    fontSize: 14,
  },
  confirm: { borderRadius: 14, padding: 12, marginTop: 10, gap: 8 },
});
