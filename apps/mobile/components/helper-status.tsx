import { StyleSheet, Text, View } from 'react-native';
import {
  useDisableHelperMode,
  useEnableHelperMode,
  useMyVouches,
  useOwnVerifications,
  useRequestHelperStatus,
  verifiedViaLabel,
  type Profile,
} from '@pfotennetz/supabase';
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

export function HelperStatusCard({ profile }: { profile: Profile }) {
  const c = usePalette();
  const verificationsQuery = useOwnVerifications();
  const vouchesQuery = useMyVouches();
  const requestVerification = useRequestHelperStatus();
  const enableHelper = useEnableHelperMode();
  const disableHelper = useDisableHelperMode();

  // Helfen braucht keine Prüfung mehr: Rolle reicht. Vertrauen ist ein Zusatz.
  const canOfferHelp =
    (profile.role === 'helper' || profile.role === 'admin') && profile.trust_level === 'silver';
  const isHelper = profile.role === 'helper' || profile.role === 'admin';
  const badge = verifiedViaLabel(profile.trust_level, profile.verified_via);
  const received = (vouchesQuery.data ?? []).filter((v) => v.direction === 'received');
  const activeVouches = received.filter((v) => v.status === 'active').length;
  const isAdmin = profile.role === 'admin';
  const roleLabel = isAdmin
    ? canOfferHelp
      ? 'Admin & Helper'
      : 'Admin'
    : profile.role === 'helper'
      ? 'Helper'
      : 'Nutzer:in';
  const verifications = verificationsQuery.data ?? [];

  return (
    <Card>
      <SectionTitle>Helper-Status</SectionTitle>
      <InfoRow label="Rolle" value={roleLabel} />
      <InfoRow label="Vertrauen" value={badge.longLabel} />
      {!isHelper ? (
        <Text style={[styles.hint, { color: c.onSurfaceVariant }]}>
          Du kannst als Helper:in auftreten, ohne dich prüfen zu lassen. Dein Profil zeigt dann
          ehrlich „Identität nicht geprüft“.
        </Text>
      ) : null}
      <InfoRow
        label="Standort"
        value={
          profile.location_updated_at !== null
            ? `Gespeichert (${new Date(profile.location_updated_at).toLocaleDateString('de-DE')})`
            : 'Noch nicht gespeichert'
        }
      />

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

      {profile.trust_level !== 'silver' ? (
        <>
          <Text style={[styles.hint, { color: c.onSurfaceVariant }]}>
            Identitätsnachweis: Erstellt Prüfanfragen für Ausweis und Haftpflicht. Die Freigabe
            vergibt „Identität geprüft“; die Community-Bürgschaft zählt nie als Identitätsprüfung.
          </Text>
          {verifications.length === 0 ? (
            <EmptyText>Noch keine Identitätsprüfung angefragt.</EmptyText>
          ) : (
            verifications.map((v) => (
              <InfoRow
                key={v.id}
                label={VERIFICATION_LABELS[v.type] ?? v.type}
                value={STATUS_LABELS[v.status] ?? v.status}
              />
            ))
          )}
          {requestVerification.isError ? (
            <ErrorBox message={`Anfrage fehlgeschlagen: ${requestVerification.error.message}`} />
          ) : null}
          <ActionButton
            title="Identitätsprüfung anfragen"
            variant="secondary"
            pending={requestVerification.isPending}
            onPress={() => requestVerification.mutate()}
          />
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
});
