import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import {
  contactRequestErrorMessage,
  favoriteHelperErrorMessage,
  USER_REPORT_REASON_LABELS,
  userReportErrorMessage,
  useBlockStatus,
  useCreateContactRequest,
  useCreateUserReport,
  useFavoriteHelpers,
  useHelperDetail,
  useMyVouches,
  useOwnProfile,
  useProfilePhotoUrl,
  useToggleHelperFavorite,
  useVouchForHelper,
  verifiedViaLabel,
  vouchErrorMessage,
  type UserReportReason,
} from '@pfotennetz/supabase';
import { bookingTypeLabels } from '../../lib/booking';
import { formatAvailableDays } from '../../lib/helper-map';
import { BlockUserButton } from '../../components/block-user-button';
import { ImageViewer, useImageViewer } from '../../components/image-viewer';
import {
  ActionButton,
  AppHeader,
  BackButton,
  Card,
  EmptyText,
  ErrorBox,
  InfoRow,
  LoadingView,
  SectionTitle,
  appFonts,
  usePalette,
} from '../../components/ui';

const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] as const;

function trustLabel(trustLevel: string, verifiedVia: string | null): string {
  return verifiedViaLabel(trustLevel, verifiedVia).longLabel;
}

export default function HelperDetailScreen() {
  const c = usePalette();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const rawId = params.id;
  const helperId = Array.isArray(rawId) ? (rawId[0] ?? null) : (rawId ?? null);
  const detailQuery = useHelperDetail(helperId);
  const detail = detailQuery.data ?? null;
  const helperPhotoUrl =
    useProfilePhotoUrl(detail?.avatar_url, detail?.avatar_updated_at).data ?? null;
  const imageViewer = useImageViewer();
  const favoritesQuery = useFavoriteHelpers();
  const toggleFavorite = useToggleHelperFavorite();
  const favorited = (favoritesQuery.data ?? []).some(
    (favorite) => favorite.helper_id === detail?.helper_id
  );
  const createContact = useCreateContactRequest();
  const createReport = useCreateUserReport();
  const blockStatus = useBlockStatus(helperId ?? undefined);
  const isBlocked = blockStatus.data === true;
  const [contactMessage, setContactMessage] = useState(
    'Hallo, ich würde dich gern vorab kennenlernen und die Betreuung besprechen.'
  );
  const [contactSent, setContactSent] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<UserReportReason>('fake_profile');
  const [reportDetails, setReportDetails] = useState('');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.surface }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppHeader
          title="Helfer-Profil"
          subtitle="Erfahren, in deiner Nähe und ehrlich gekennzeichnet."
        />
        <BackButton onPress={() => router.back()} />

        {detailQuery.isPending ? (
          <LoadingView label="Helper-Profil wird geladen …" />
        ) : detailQuery.isError ? (
          <ErrorBox
            message={`Profil konnte nicht geladen werden: ${detailQuery.error.message}`}
            onRetry={() => {
              void detailQuery.refetch();
            }}
          />
        ) : detail === null ? (
          <Card>
            <EmptyText>Helper nicht gefunden.</EmptyText>
          </Card>
        ) : (
          <>
            <Card>
              <View style={styles.header}>
                {helperPhotoUrl !== null ? (
                  <Pressable
                    accessibilityLabel={`Profilfoto von ${detail.display_name} groß anzeigen`}
                    accessibilityRole="button"
                    onPress={() =>
                      imageViewer.open(helperPhotoUrl, `Profilfoto von ${detail.display_name}`)
                    }
                    style={[styles.avatar, { backgroundColor: c.surfaceContainerHigh }]}
                  >
                    <Image
                      accessible={false}
                      source={{ uri: helperPhotoUrl }}
                      style={styles.avatarImage}
                    />
                  </Pressable>
                ) : (
                  <View style={[styles.avatar, { backgroundColor: c.surfaceContainerHigh }]}>
                    <Text style={[styles.avatarText, { color: c.primary }]}>
                      {detail.display_name.trim().slice(0, 1).toUpperCase() || '🐾'}
                    </Text>
                  </View>
                )}
                <View style={styles.headerMain}>
                  <Text style={[styles.name, { color: c.onSurface }]}>{detail.display_name}</Text>
                  <Text style={[styles.trust, { color: c.onSurfaceVariant }]}>
                    {trustLabel(detail.trust_level, detail.verified_via)}
                  </Text>
                </View>
              </View>
              <InfoRow
                label="Bewertung"
                value={
                  Number(detail.rating) > 0
                    ? `${Number(detail.rating).toFixed(1)} / 5`
                    : 'Noch keine'
                }
              />
              <InfoRow
                label="Entfernung"
                value={
                  detail.distance_km === null
                    ? '–'
                    : `${Number(detail.distance_km).toLocaleString('de-DE')} km (ca.)`
                }
              />
              <InfoRow label="Abgeschlossene Einsätze" value={String(detail.total_walks)} />
              <InfoRow
                label="Community-Bürgschaften"
                value={Number(detail.vouch_count) > 0 ? String(detail.vouch_count) : 'Noch keine'}
              />
              <InfoRow
                label="Regelmäßig verfügbar"
                value={formatAvailableDays(detail.available_days)}
              />
            </Card>

            <ActionButton
              title={favorited ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen'}
              variant="secondary"
              pending={toggleFavorite.isPending || favoritesQuery.isFetching}
              onPress={() => {
                if (helperId) {
                  toggleFavorite.mutate({ helperId, favorite: !favorited });
                }
              }}
            />
            {toggleFavorite.isError ? (
              <ErrorBox
                message={`Favorit konnte nicht gespeichert werden: ${favoriteHelperErrorMessage(toggleFavorite.error)}`}
              />
            ) : null}
            <Text style={[styles.privacy, { color: c.onSurfaceVariant }]}>
              Favoriten erscheinen oben in der Helfersuche – auch dann, wenn die Person gerade
              außerhalb deines Suchradius liegt.
            </Text>

            <Card>
              <SectionTitle>Unverbindlich kennenlernen</SectionTitle>
              <Text style={[styles.privacy, { color: c.onSurfaceVariant }]}>
                Sende zuerst eine Nachricht über PfotenNetz. Telefonnummern und Adressen bleiben
                dabei geschützt; eine Betreuung ist damit noch nicht verbunden.
              </Text>
              {isBlocked ? (
                <Text style={[styles.privacy, { color: c.onSurfaceVariant }]}>
                  Du hast diese Person blockiert. Hebe die Blockierung auf, wenn du wieder Kontakt
                  aufnehmen möchtest.
                </Text>
              ) : (
                <>
                  <TextInput
                    accessibilityLabel="Nachricht zur Kennenlernanfrage"
                    editable={!createContact.isPending && !contactSent}
                    multiline
                    onChangeText={setContactMessage}
                    style={[
                      styles.messageInput,
                      {
                        backgroundColor: c.surfaceContainerLow,
                        borderColor: c.outlineVariant,
                        color: c.onSurface,
                      },
                    ]}
                    value={contactMessage}
                  />
                  {createContact.isError ? (
                    <ErrorBox
                      message={`Kontaktanfrage konnte nicht gesendet werden: ${contactRequestErrorMessage(createContact.error)}`}
                    />
                  ) : null}
                  {contactSent ? (
                    <Text
                      accessibilityRole="alert"
                      style={[styles.privacy, { color: c.secondary }]}
                    >
                      Kontaktanfrage gesendet. Warte auf eine Antwort.
                    </Text>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      disabled={createContact.isPending}
                      onPress={() => {
                        if (helperId)
                          createContact.mutate(
                            { helperId, message: contactMessage },
                            { onSuccess: () => setContactSent(true) }
                          );
                      }}
                      style={[styles.contactButton, { backgroundColor: c.secondary }]}
                    >
                      <Text style={[styles.contactButtonText, { color: c.onSecondary }]}>
                        {createContact.isPending ? 'Wird gesendet …' : 'Kennenlernen anfragen'}
                      </Text>
                    </Pressable>
                  )}
                </>
              )}
            </Card>

            <Card>
              <SectionTitle>Verfügbarkeiten</SectionTitle>
              {detail.slots.length === 0 ? (
                <EmptyText>Aktuell keine aktiven Zeitfenster hinterlegt.</EmptyText>
              ) : (
                detail.slots.map((slot, index) => (
                  <View key={`${slot.day_of_week}-${slot.start_time}-${index}`} style={styles.slot}>
                    <Text style={[styles.slotDay, { color: c.onSurface }]}>
                      {WEEKDAYS[slot.day_of_week] ?? '?'} · {slot.start_time.slice(0, 5)}–
                      {slot.end_time.slice(0, 5)} Uhr
                    </Text>
                    <Text style={[styles.slotMeta, { color: c.onSurfaceVariant }]}>
                      {(slot.booking_types as string[])
                        .map((t) => bookingTypeLabels[t as keyof typeof bookingTypeLabels] ?? t)
                        .join(', ')}{' '}
                      · bis {Number(slot.max_distance_km).toLocaleString('de-DE')} km
                    </Text>
                  </View>
                ))
              )}
              <Text style={[styles.privacy, { color: c.onSurfaceVariant }]}>
                Aus Datenschutzgründen siehst du nur die ungefähre Position (ca. 100 m gerundet).
              </Text>
            </Card>

            {isBlocked ? null : (
              <ActionButton
                title="Betreuung anfragen"
                onPress={() => {
                  router.push({ pathname: '/booking/new', params: { helperId: detail.helper_id } });
                }}
              />
            )}
            <VouchCard helperId={detail.helper_id} displayedName={detail.display_name} />
            <ActionButton
              title="Zurück zur Karte"
              variant="secondary"
              onPress={() => {
                router.back();
              }}
            />
            <BlockUserButton
              userId={helperId}
              displayName={detail.display_name}
              onBlocked={() => setContactSent(false)}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => setReportOpen((open) => !open)}
              style={styles.reportLink}
            >
              <Text style={[styles.reportLinkText, { color: c.error }]}>
                {reportOpen ? 'Meldung schließen' : 'Profil melden'}
              </Text>
            </Pressable>
            {reportOpen ? (
              <Card accentColor={c.error}>
                <SectionTitle>Profil melden</SectionTitle>
                <Text style={[styles.privacy, { color: c.onSurfaceVariant }]}>
                  Warum möchtest du dieses Profil melden?
                </Text>
                <View style={styles.reasonList}>
                  {(Object.keys(USER_REPORT_REASON_LABELS) as UserReportReason[]).map((reason) => (
                    <Pressable
                      key={reason}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: reportReason === reason }}
                      onPress={() => setReportReason(reason)}
                      style={[
                        styles.reason,
                        { borderColor: reportReason === reason ? c.primary : c.outlineVariant },
                      ]}
                    >
                      <Text style={[styles.reasonText, { color: c.onSurface }]}>
                        {USER_REPORT_REASON_LABELS[reason]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  accessibilityLabel="Zusätzliche Informationen zur Meldung, optional"
                  editable={!createReport.isPending}
                  multiline
                  maxLength={2000}
                  onChangeText={setReportDetails}
                  placeholder="Zusätzliche Informationen (optional)"
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.messageInput,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={reportDetails}
                />
                <Text style={[styles.privacy, { color: c.onSurfaceVariant }]}>
                  Deine Meldung wird vertraulich geprüft.
                </Text>
                {createReport.isError ? (
                  <ErrorBox message={userReportErrorMessage(createReport.error)} />
                ) : null}
                {createReport.isSuccess ? (
                  <Text accessibilityRole="alert" style={[styles.privacy, { color: c.secondary }]}>
                    Danke, deine Meldung wurde übermittelt.
                  </Text>
                ) : (
                  <ActionButton
                    title="Meldung absenden"
                    variant="danger"
                    pending={createReport.isPending}
                    onPress={() =>
                      helperId &&
                      createReport.mutate({
                        reportedUserId: helperId,
                        reason: reportReason,
                        details: reportDetails,
                      })
                    }
                  />
                )}
              </Card>
            ) : null}
          </>
        )}
      </ScrollView>
      <ImageViewer target={imageViewer.target} onClose={imageViewer.close} />
    </SafeAreaView>
  );
}

/**
 * Bürgschaft: nur für verifizierte Helfer:innen sichtbar und nutzbar.
 * Die Serverregeln (max. zwei aktive, 30 Tage Abstand, nie für bereits
 * Verifizierte) sind die Wahrheit; diese Karte erklärt sie nur.
 */
function VouchCard({ helperId, displayedName }: { helperId: string; displayedName: string }) {
  const c = usePalette();
  const profile = useOwnProfile();
  const detail = useHelperDetail(helperId);
  const vouches = useMyVouches();
  const vouch = useVouchForHelper();
  const [note, setNote] = useState('');
  const viewer = profile.data;

  if (viewer === null || viewer === undefined || viewer.verified_via === null) {
    return (
      <Card>
        <SectionTitle>Für jemanden bürgen</SectionTitle>
        <Text style={[styles.privacy, { color: c.onSurfaceVariant }]}>
          Bürgschaften dürfen nur verifizierte Helfer:innen abgeben. Du kannst für {displayedName}{' '}
          erst bürgen, wenn du selbst als „Identität geprüft“ oder „Community-bestätigt“ freigegeben
          bist.
        </Text>
      </Card>
    );
  }

  const alreadyVouched = (vouches.data ?? []).some(
    (entry) => entry.direction === 'given' && entry.counterpart_id === helperId
  );
  const verified = detail.data?.verified_via != null;

  if (verified) {
    return (
      <Card>
        <SectionTitle>Für jemanden bürgen</SectionTitle>
        <Text style={[styles.privacy, { color: c.onSurfaceVariant }]}>
          {displayedName} ist bereits verifiziert – eine zusätzliche Bürgschaft ändert daran nichts.
        </Text>
      </Card>
    );
  }

  return (
    <Card>
      <SectionTitle>Für {displayedName} bürgen</SectionTitle>
      <Text style={[styles.privacy, { color: c.onSurfaceVariant }]}>
        Eine Bürgschaft ist eine persönliche Aussage: Du hast {displayedName} real getroffen und
        empfiehlst sie oder ihn weiter. Zwei unabhängige Bürgschaften vergeben „Community-bestätigt“
        – nie „Identität geprüft“. Du darfst höchstens zwei aktive Bürgschaften halten, jeweils 30
        Tage Abstand.
      </Text>
      {alreadyVouched ? (
        <Text style={[styles.privacy, { color: c.secondary }]}>
          Du hast für {displayedName} bereits gebürgt. Widerrufen kannst du das im eigenen Profil.
        </Text>
      ) : (
        <>
          <TextInput
            accessibilityLabel="Notiz zur Bürgschaft, optional"
            editable={!vouch.isPending}
            maxLength={500}
            multiline
            onChangeText={setNote}
            placeholder="Warum bürgst du? (optional)"
            placeholderTextColor={c.placeholder}
            style={[
              styles.messageInput,
              {
                backgroundColor: c.surfaceContainerLow,
                borderColor: c.outlineVariant,
                color: c.onSurface,
              },
            ]}
            value={note}
          />
          {vouch.isError ? <ErrorBox message={vouchErrorMessage(vouch.error)} /> : null}
          <ActionButton
            title="Für diese Person bürgen"
            variant="secondary"
            pending={vouch.isPending}
            onPress={() => vouch.mutate({ helperId, note: note.trim() || null })}
          />
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: appFonts.extrabold, fontSize: 24 },
  avatarImage: { width: '100%', height: '100%', borderRadius: 100 },
  headerMain: { flex: 1 },
  name: { fontFamily: appFonts.extrabold, fontSize: 20, lineHeight: 28 },
  trust: { fontFamily: appFonts.semibold, fontSize: 13, lineHeight: 18, marginTop: 2 },
  slot: { paddingVertical: 8 },
  slotDay: { fontFamily: appFonts.bold, fontSize: 14, lineHeight: 20 },
  slotMeta: { fontFamily: appFonts.regular, fontSize: 12, lineHeight: 18, marginTop: 2 },
  privacy: { fontFamily: appFonts.regular, fontSize: 11, marginTop: 12, lineHeight: 17 },
  messageInput: {
    minHeight: 86,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginTop: 12,
    fontFamily: appFonts.regular,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  contactButton: {
    borderRadius: 16,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    paddingHorizontal: 16,
  },
  contactButtonText: { fontFamily: appFonts.bold, fontSize: 14 },
  reportLink: { alignItems: 'center', paddingVertical: 14 },
  reportLinkText: { fontFamily: appFonts.bold, fontSize: 13, textDecorationLine: 'underline' },
  reasonList: { gap: 8, marginTop: 12 },
  reason: { borderWidth: 1, borderRadius: 12, padding: 12 },
  reasonText: { fontFamily: appFonts.semibold, fontSize: 13, lineHeight: 18 },
});
