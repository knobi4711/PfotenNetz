import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import {
  useAdminHelperVerifications,
  useDecideHelperApplication,
  useOwnProfile,
  useVerificationFileUrl,
  type AdminHelperVerification,
} from '@pfotennetz/supabase';
import {
  ActionButton,
  AppHeader,
  BackButton,
  Card,
  EmptyText,
  ErrorBox,
  LoadingView,
  SectionTitle,
  appFonts,
  usePalette,
} from '../../components/ui';

const TYPE_LABELS: Record<string, string> = {
  id_document: 'Ausweis',
  liability_insurance: 'Haftpflichtversicherung',
};

function groupByUser(requests: AdminHelperVerification[]): AdminHelperVerification[][] {
  const groups = new Map<string, AdminHelperVerification[]>();
  for (const request of requests) {
    groups.set(request.user_id, [...(groups.get(request.user_id) ?? []), request]);
  }
  return [...groups.values()];
}

function fileName(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] ?? path;
}

/**
 * Ein Dokument öffnen: Der Server stellt einen kurzlebigen signierten Link aus,
 * den der System-Browser oder PDF-Viewer öffnet. Die Storage-RLS prüft dabei,
 * dass nur der Besitzer oder ein Admin lesen darf.
 */
function DocumentLink({ path }: { path: string }) {
  const c = usePalette();
  const url = useVerificationFileUrl();

  return (
    <View style={styles.docRow}>
      <ActionButton
        title={url.isPending ? 'Wird geöffnet …' : `Ansehen: ${fileName(path)}`}
        variant="secondary"
        pending={url.isPending}
        onPress={() =>
          url.mutate(path, {
            onSuccess: (signedUrl) => {
              void Linking.openURL(signedUrl).catch(() => undefined);
            },
          })
        }
      />
      {url.isError ? (
        <Text style={[styles.meta, { color: c.error }]}>{url.error.message}</Text>
      ) : null}
    </View>
  );
}

function RequestDecision({
  userId,
  requests,
  reason,
}: {
  userId: string;
  requests: AdminHelperVerification[];
  reason: string;
}) {
  const c = usePalette();
  const decide = useDecideHelperApplication();
  const [confirming, setConfirming] = useState<'approved' | 'rejected' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = (status: 'approved' | 'rejected') => {
    setError(null);
    decide.mutate(
      { userId, status, rejectionReason: status === 'rejected' ? reason || null : null },
      {
        onSuccess: () => setConfirming(null),
        onError: (caught) => {
          setError(caught instanceof Error ? caught.message : String(caught));
          setConfirming(null);
        },
      }
    );
  };

  if (confirming !== null) {
    return (
      <View style={[styles.confirm, { backgroundColor: c.surfaceContainerLow }]}>
        <Text style={[styles.body, { color: c.onSurface }]}>
          {confirming === 'approved'
            ? `Antrag annehmen? Alle ${requests.length} Nachweise werden freigegeben und das Profil erscheint als „Identität geprüft“.`
            : `Antrag ablehnen? Alle ${requests.length} Nachweise werden mit dem Grund abgelehnt.`}
        </Text>
        <ActionButton
          title={
            decide.isPending
              ? 'Wird gespeichert …'
              : confirming === 'approved'
                ? 'Ja, annehmen'
                : 'Ja, ablehnen'
          }
          variant={confirming === 'approved' ? 'primary' : 'danger'}
          pending={decide.isPending}
          onPress={() => run(confirming)}
        />
        <ActionButton
          title="Abbrechen"
          variant="secondary"
          pending={decide.isPending}
          onPress={() => setConfirming(null)}
        />
      </View>
    );
  }

  return (
    <View style={styles.decision}>
      <SectionTitle>Entscheidung für diesen Antrag</SectionTitle>
      <ActionButton
        title="Antrag annehmen"
        pending={decide.isPending}
        onPress={() => setConfirming('approved')}
      />
      <ActionButton
        title="Antrag ablehnen"
        variant="danger"
        pending={decide.isPending}
        onPress={() => setConfirming('rejected')}
      />
      {error ? <Text style={[styles.meta, { color: c.error }]}>{error}</Text> : null}
    </View>
  );
}

export default function HelperVerificationAdminScreen() {
  const c = usePalette();
  const profile = useOwnProfile();
  const query = useAdminHelperVerifications();
  const [reasons, setReasons] = useState<Record<string, string>>({});

  if (profile.isPending) return <LoadingView label="Berechtigung wird geprüft …" />;
  if (profile.data?.role !== 'admin') {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: c.surface }]}
        contentContainerStyle={styles.content}
      >
        <AppHeader title="Helper-Anfragen" />
        <ErrorBox message="Diese Ansicht ist nur für Administrator:innen verfügbar." />
        <ActionButton title="Zurück" variant="secondary" onPress={() => router.back()} />
      </ScrollView>
    );
  }

  const requestGroups = groupByUser(query.data ?? []);
  return (
    <ScrollView
      style={[styles.container, { backgroundColor: c.surface }]}
      contentContainerStyle={styles.content}
    >
      <AppHeader
        title="Helper-Anfragen"
        subtitle="Nachweise ansehen, dann den ganzen Antrag entscheiden."
      />
      <BackButton onPress={() => router.back()} />
      {query.isPending ? <LoadingView label="Anfragen werden geladen …" /> : null}
      {query.isError ? (
        <ErrorBox
          message={`Anfragen konnten nicht geladen werden: ${query.error.message}`}
          onRetry={() => void query.refetch()}
        />
      ) : null}
      {!query.isPending && !query.isError && requestGroups.length === 0 ? (
        <Card>
          <EmptyText>Keine offenen Helper-Anfragen vorhanden.</EmptyText>
        </Card>
      ) : null}
      {requestGroups.map((requestsForUser) => {
        const request = requestsForUser[0];
        if (!request) return null;
        const uploadedDocs = requestsForUser.reduce(
          (sum, entry) => sum + entry.storage_paths.length,
          0
        );
        const missing = requestsForUser
          .filter((entry) => entry.storage_paths.length === 0)
          .map((entry) => TYPE_LABELS[entry.verification_type] ?? entry.verification_type);
        return (
          <Card key={request.user_id}>
            <SectionTitle>{request.display_name}</SectionTitle>
            <Text style={[styles.meta, { color: c.onSurfaceVariant }]}>{request.email}</Text>
            <Text style={[styles.body, { color: c.onSurface }]}>
              {requestsForUser.length} Prüfungen · {uploadedDocs} Dokument(e) · Antrag vom{' '}
              {new Date(request.created_at).toLocaleDateString('de-DE')}
            </Text>
            {missing.length > 0 ? (
              <Text style={[styles.meta, { color: c.error }]}>
                Ohne Dokument: {missing.join(', ')}. Ohne Nachweis lässt sich die Identität nicht
                prüfen.
              </Text>
            ) : null}
            <TextInput
              accessibilityLabel="Ablehnungsgrund, optional"
              value={reasons[request.user_id] ?? ''}
              onChangeText={(value) =>
                setReasons((current) => ({ ...current, [request.user_id]: value }))
              }
              placeholder="Ablehnungsgrund (optional)"
              placeholderTextColor={c.placeholder}
              style={[
                styles.input,
                {
                  color: c.onSurface,
                  borderColor: c.outlineVariant,
                  backgroundColor: c.surfaceContainerLow,
                },
              ]}
            />
            {requestsForUser.map((verification) => (
              <View key={verification.verification_id} style={styles.verification}>
                <Text style={[styles.verificationTitle, { color: c.onSurface }]}>
                  {TYPE_LABELS[verification.verification_type] ?? verification.verification_type}
                </Text>
                {verification.storage_paths.length === 0 ? (
                  <Text style={[styles.meta, { color: c.error }]}>Kein Dokument hochgeladen</Text>
                ) : (
                  verification.storage_paths.map((path) => <DocumentLink key={path} path={path} />)
                )}
              </View>
            ))}
            <RequestDecision
              userId={request.user_id}
              requests={requestsForUser}
              reason={reasons[request.user_id]?.trim() ?? ''}
            />
          </Card>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  meta: { fontFamily: appFonts.regular, fontSize: 13, marginTop: 2 },
  body: { fontFamily: appFonts.regular, fontSize: 14, lineHeight: 20, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    minHeight: 48,
    paddingHorizontal: 14,
    marginTop: 14,
    fontFamily: appFonts.regular,
  },
  verification: {
    borderTopWidth: 1,
    borderTopColor: '#eadbd5',
    paddingTop: 14,
    marginTop: 14,
    gap: 8,
  },
  verificationTitle: { fontFamily: appFonts.semibold, fontSize: 15 },
  docRow: { gap: 4 },
  decision: { borderTopWidth: 1, borderTopColor: '#eadbd5', paddingTop: 14, marginTop: 14, gap: 8 },
  confirm: { borderRadius: 14, padding: 14, marginTop: 14, gap: 8 },
});
