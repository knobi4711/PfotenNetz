import * as DocumentPicker from 'expo-document-picker';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import {
  useDisableHelperMode,
  useEnableHelperMode,
  useMyVouches,
  useOwnVerifications,
  useRecordConsent,
  useRemoveVerificationFile,
  useRequestHelperStatus,
  useRevokeVouch,
  useUploadVerificationFile,
  verifiedViaLabel,
  type Profile,
  type Verification,
  type Vouch,
} from '@pfotennetz/supabase';
import { LEGAL_VERSION } from '@pfotennetz/shared';
import {
  ActionButton,
  Card,
  EmptyText,
  ErrorBox,
  InfoRow,
  LoadingView,
  SectionTitle,
  appFonts,
  usePalette,
} from './ui';

const VERIFICATION_LABELS: Record<string, string> = {
  selfie_id: 'Selfie mit Ausweis',
  id_document: 'Ausweisdokument',
  liability_insurance: 'Haftpflichtversicherung',
  guarantor: 'Bürgschaft',
  pet_owner_proof: 'Tierhalter-Nachweis',
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'In Prüfung',
  approved: 'Bestätigt',
  rejected: 'Abgelehnt',
  expired: 'Abgelaufen',
};

/** Dateiname ohne Ordner, für die Anzeige in der Nachweisliste. */
function fileName(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] ?? path;
}

function VerificationRow({ verification }: { verification: Verification }) {
  const c = usePalette();
  const upload = useUploadVerificationFile();
  const remove = useRemoveVerificationFile();
  const isPending = verification.status === 'pending';

  const pick = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['image/jpeg', 'image/png'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    const response = await fetch(asset.uri);
    const buffer = await response.arrayBuffer();
    upload.mutate({
      verificationId: verification.id,
      file: {
        fileData: buffer,
        contentType: asset.mimeType ?? 'application/pdf',
        fileName: asset.name,
      },
    });
  };

  return (
    <View style={styles.verification}>
      <InfoRow
        label={VERIFICATION_LABELS[verification.type] ?? verification.type}
        value={STATUS_LABELS[verification.status] ?? verification.status}
      />
      {verification.storage_paths.map((path) => (
        <View key={path} style={styles.fileRow}>
          <Text style={[styles.fileName, { color: c.onSurface }]} numberOfLines={1}>
            {fileName(path)}
          </Text>
          {isPending ? (
            <ActionButton
              title="Entfernen"
              variant="secondary"
              pending={remove.isPending}
              onPress={() => remove.mutate({ verificationId: verification.id, path })}
            />
          ) : null}
        </View>
      ))}
      {isPending ? (
        <ActionButton
          title={
            verification.storage_paths.length > 0
              ? 'Weiteres Dokument hochladen'
              : 'Dokument hochladen'
          }
          pending={upload.isPending}
          onPress={() => void pick()}
        />
      ) : null}
      {upload.isError ? (
        <ErrorBox message={`Upload fehlgeschlagen: ${upload.error.message}`} />
      ) : null}
      {remove.isError ? (
        <ErrorBox message={`Datei konnte nicht entfernt werden: ${remove.error.message}`} />
      ) : null}
    </View>
  );
}

function VouchEntry({ vouch }: { vouch: Vouch }) {
  const c = usePalette();
  const revoke = useRevokeVouch();
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const isActive = vouch.status === 'active';
  const canRevoke = isActive && vouch.direction === 'given';

  return (
    <View style={styles.vouchRow}>
      <Text style={[styles.vouchName, { color: c.onSurface }]}>
        {vouch.direction === 'given' ? 'Du bürgst für ' : 'Bürgt für dich: '}
        {vouch.counterpart_name}
      </Text>
      <Text style={[styles.vouchMeta, { color: c.onSurfaceVariant }]}>
        {isActive ? 'aktiv' : 'erlöschen'}
        {vouch.note ? ` · „${vouch.note}“` : ''}
      </Text>
      {canRevoke ? (
        confirming ? (
          <>
            <TextInput
              accessibilityLabel="Grund der Rücknahme, optional"
              placeholder="Grund (optional)"
              placeholderTextColor={c.placeholder}
              value={reason}
              onChangeText={setReason}
              style={[
                styles.reasonInput,
                {
                  color: c.onSurface,
                  borderColor: c.outlineVariant,
                  backgroundColor: c.surfaceContainerLow,
                },
              ]}
            />
            <ActionButton
              title="Bürgschaft zurücknehmen"
              variant="danger"
              pending={revoke.isPending}
              onPress={() =>
                revoke.mutate(
                  { vouchId: vouch.vouch_id, reason: reason.trim() || null },
                  { onSuccess: () => setConfirming(false) }
                )
              }
            />
            <ActionButton
              title="Abbrechen"
              variant="secondary"
              onPress={() => setConfirming(false)}
            />
          </>
        ) : (
          <ActionButton
            title="Bürgschaft zurücknehmen"
            variant="secondary"
            pending={revoke.isPending}
            onPress={() => setConfirming(true)}
          />
        )
      ) : null}
      {revoke.isError ? (
        <ErrorBox
          message={`Bürgschaft konnte nicht zurückgenommen werden: ${revoke.error.message}`}
        />
      ) : null}
    </View>
  );
}

export function HelperStatusCard({ profile }: { profile: Profile }) {
  const c = usePalette();
  const verificationsQuery = useOwnVerifications();
  const vouchesQuery = useMyVouches();
  const requestVerification = useRequestHelperStatus();
  const recordConsent = useRecordConsent();
  const enableHelper = useEnableHelperMode();
  const disableHelper = useDisableHelperMode();

  const canOfferHelp =
    (profile.role === 'helper' || profile.role === 'admin') && profile.trust_level === 'silver';
  const isHelper = profile.role === 'helper' || profile.role === 'admin';
  const badge = verifiedViaLabel(profile.trust_level, profile.verified_via);
  const received = (vouchesQuery.data ?? []).filter((v) => v.direction === 'received');
  const given = (vouchesQuery.data ?? []).filter((v) => v.direction === 'given');
  const activeVouches = received.filter((v) => v.status === 'active').length;
  const isAdmin = profile.role === 'admin';
  const roleLabel = isAdmin
    ? canOfferHelp
      ? 'Admin & Helper'
      : 'Admin'
    : profile.role === 'helper'
      ? 'Helper'
      : 'Nutzer:in';
  const verifications = (verificationsQuery.data ?? []).filter(
    (v) => v.type === 'selfie_id' || v.type === 'id_document' || v.type === 'liability_insurance'
  );
  // Nur offene Anfragen sind bearbeitbar; abgelaufene/abgelehnte Zeilen sind
  // Historie und dürfen die neue Anfrage nicht verdecken.
  const openVerifications = verifications.filter((v) => v.status === 'pending');
  const hasOpenRequest = openVerifications.length > 0;

  return (
    <Card>
      <SectionTitle>Helper-Status</SectionTitle>
      <InfoRow label="Rolle" value={roleLabel} />
      <InfoRow label="Vertrauen" value={badge.longLabel} />
      <InfoRow
        label="Standort"
        value={
          profile.location_updated_at !== null
            ? `Gespeichert (${new Date(profile.location_updated_at).toLocaleDateString('de-DE')})`
            : 'Noch nicht gespeichert'
        }
      />

      {!isHelper ? (
        <Text style={[styles.hint, { color: c.onSurfaceVariant }]}>
          Du kannst als Helper:in auftreten, ohne dich prüfen zu lassen. Dein Profil zeigt dann
          ehrlich „Identität nicht geprüft“.
        </Text>
      ) : null}
      {!isHelper ? (
        <ActionButton
          title="Als Helper:in auftreten"
          pending={enableHelper.isPending}
          onPress={() => enableHelper.mutate()}
        />
      ) : null}
      {enableHelper.isError ? (
        <ErrorBox
          message={`Helper-Modus konnte nicht aktiviert werden: ${enableHelper.error.message}`}
        />
      ) : null}
      {profile.role === 'helper' ? (
        <ActionButton
          title="Nicht mehr als Helper:in auftreten"
          variant="secondary"
          pending={disableHelper.isPending}
          onPress={() => disableHelper.mutate()}
        />
      ) : null}

      {vouchesQuery.isPending ? (
        <LoadingView label="Bürgschaften werden geladen …" />
      ) : vouchesQuery.isError ? (
        <ErrorBox
          message={`Bürgschaften konnten nicht geladen werden: ${vouchesQuery.error.message}`}
          onRetry={() => void vouchesQuery.refetch()}
        />
      ) : received.length === 0 ? (
        <EmptyText>
          Noch keine Bürgschaften. Zwei aktive Bürgschaften von verifizierten Helfer:innen
          bestätigen dich mit „Von der Community bestätigt“.
        </EmptyText>
      ) : (
        <>
          <InfoRow label="Aktive Bürgschaften" value={`${activeVouches} von 2`} />
          {received.map((v) => (
            <View key={v.vouch_id} style={styles.vouchRow}>
              <Text style={[styles.vouchName, { color: c.onSurface }]}>
                {v.counterpart_id ? v.counterpart_name : 'Bürgschaft'}
              </Text>
              <Text style={[styles.vouchMeta, { color: c.onSurfaceVariant }]}>
                {v.status === 'active' ? 'bestätigt' : 'erlöschen'}
                {v.note ? ` · „${v.note}“` : ''}
              </Text>
            </View>
          ))}
        </>
      )}

      {given.length > 0 ? (
        <>
          <InfoRow
            label="Selbst vergeben"
            value={`${given.filter((v) => v.status === 'active').length} aktiv`}
          />
          {given.map((v) => (
            <VouchEntry key={v.vouch_id} vouch={v} />
          ))}
        </>
      ) : null}

      {profile.trust_level !== 'silver' ? (
        <>
          <Text style={[styles.hint, { color: c.onSurfaceVariant }]}>
            Identitätsnachweis: Lade ein Selfie hoch, auf dem dein Gesicht und das Lichtbild deines
            Ausweises sichtbar sind. Bitte decke Ausweisnummer und Anschrift ab. Die Administration
            prüft das Bild; danach giltst du 90 Tage als „Identität vorab geprüft“. Dauerhaft
            bestätigt wird die Identität beim ersten Treffen durch den Tierhalter.
          </Text>
          {verificationsQuery.isPending ? (
            <LoadingView label="Verifizierung wird geladen …" />
          ) : verificationsQuery.isError ? (
            <ErrorBox
              message={`Verifizierung konnte nicht geladen werden: ${verificationsQuery.error.message}`}
              onRetry={() => void verificationsQuery.refetch()}
            />
          ) : openVerifications.length === 0 ? (
            <EmptyText>
              {verifications.length > 0
                ? 'Deine letzte Prüfanfrage ist abgelaufen. Stelle eine neue an, um ein Selfie mit Ausweis hochzuladen.'
                : 'Noch keine Identitätsprüfung angefragt.'}
            </EmptyText>
          ) : (
            openVerifications.map((v) => <VerificationRow key={v.id} verification={v} />)
          )}
          {requestVerification.isError ? (
            <ErrorBox message={`Anfrage fehlgeschlagen: ${requestVerification.error.message}`} />
          ) : null}
          {!hasOpenRequest ? (
            <ActionButton
              title="Identitätsprüfung anfragen"
              variant="secondary"
              pending={requestVerification.isPending || recordConsent.isPending}
              onPress={async () => {
                // Einwilligung vor der Prüfanfrage nachweisen (Art. 7 Abs. 1 DSGVO).
                await recordConsent.mutateAsync({
                  kind: 'identity_selfie',
                  documentVersion: LEGAL_VERSION,
                  source: 'app',
                });
                requestVerification.mutate();
              }}
            />
          ) : null}
          {profile.verified_via === 'identity_selfie' &&
          profile.identity_precheck_expires_at !== null ? (
            <Text style={[styles.hint, { color: c.onSurfaceVariant }]}>
              Vorprüfung gültig bis{' '}
              {new Date(profile.identity_precheck_expires_at).toLocaleDateString('de-DE')}. Danach
              einfach erneut hochladen.
            </Text>
          ) : null}
        </>
      ) : null}

      {isAdmin && canOfferHelp ? (
        <Text style={[styles.hint, { color: c.onSurfaceVariant }]}>
          Du bleibst Administrator und erscheinst zusätzlich in der Helfersuche, sobald Standort und
          Verfügbarkeiten hinterlegt sind.
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  hint: { fontFamily: appFonts.regular, fontSize: 11, lineHeight: 17, marginTop: 8 },
  vouchRow: { marginTop: 8 },
  vouchName: { fontFamily: appFonts.semibold, fontSize: 13, lineHeight: 18 },
  vouchMeta: { fontFamily: appFonts.regular, fontSize: 11, lineHeight: 16 },
  verification: { marginTop: 12, gap: 6 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fileName: { flex: 1, fontFamily: appFonts.regular, fontSize: 12 },
  reasonInput: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 42,
    paddingHorizontal: 12,
    marginTop: 6,
    fontFamily: appFonts.regular,
    fontSize: 13,
  },
});
