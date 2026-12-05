import { Pressable, RefreshControl, Text, View } from 'react-native';
import { StyleSheet } from 'react-native';
import { useRef, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollView } from 'react-native-gesture-handler';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import {
  useAuth,
  useBookings,
  groupBookingsByRequest,
  useNearbyHelperCount,
  useOwnPets,
  useOwnProfile,
  useRegisteredUserCount,
  useTimebankAccount,
  useUnreadCount,
  type BookingWithRelations,
} from '@pfotennetz/supabase';
import {
  FLEXIBLE_BOOKING_TIME_LABEL,
  formatDate,
  formatTimebankHours,
  formatTimebankHoursMagnitude,
  petHomeLabel,
} from '@pfotennetz/shared';
import { bookingTypeLabels } from '../../lib/booking';
import { petSpeciesEmoji } from '../../lib/pets';
import {
  highlightHeadings,
  selectBookingPreview,
  selectHighlightedBooking,
  type DashboardSectionId,
} from '../../lib/dashboard';
import { useDashboardLayout } from '../../lib/use-dashboard-layout';
import { DashboardSectionSorter } from '../../components/dashboard-sorter';
import {
  ActionButton,
  AlertBanner,
  AppHeader,
  Card,
  EmptyText,
  ErrorBox,
  InfoRow,
  LoadingView,
  SectionTitle,
  StatusBadge,
  appFonts,
  usePalette,
} from '../../components/ui';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Guten Morgen';
  if (hour < 18) return 'Hallo';
  return 'Guten Abend';
}

function HighlightCard({
  booking,
  kind,
  petNames,
}: {
  booking: BookingWithRelations;
  kind: 'current' | 'upcoming' | 'open';
  petNames?: string[] | undefined;
}) {
  const c = usePalette();
  const isLive = kind === 'current' && booking.status === 'in_progress';
  const accent = isLive ? c.success : c.primary;
  const eyebrow =
    kind === 'current'
      ? isLive
        ? 'LIVE'
        : 'AKTUELL'
      : kind === 'upcoming'
        ? 'NÄCHSTER TERMIN'
        : 'OFFENE ANFRAGE';
  return (
    <Card accentColor={accent}>
      <View style={styles.highlightHeading}>
        <View>
          <Text style={[styles.eyebrow, { color: accent }]}>{eyebrow}</Text>
          <SectionTitle>{highlightHeadings[kind]}</SectionTitle>
        </View>
        <StatusBadge status={booking.status} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Betreuung ${booking.booking_number} öffnen`}
        onPress={() => {
          router.push({ pathname: '/booking/[id]', params: { id: booking.id } });
        }}
        style={styles.highlightBody}
      >
        <View style={styles.bookingSummary}>
          <View style={[styles.bookingIcon, { backgroundColor: c.secondaryFixed }]}>
            <Text style={styles.bookingIconEmoji}>{petSpeciesEmoji(booking.pet?.species)}</Text>
          </View>
          <View style={styles.rowMain}>
            <Text style={[styles.bookingNumber, { color: c.onSurface }]}>
              {bookingTypeLabels[booking.type]} für{' '}
              {petNames?.join(', ') ?? booking.pet?.name ?? 'deinem Tier'}
            </Text>
            <Text style={[styles.rowSub, { color: c.onSurfaceVariant }]}>
              {booking.start_at === null
                ? FLEXIBLE_BOOKING_TIME_LABEL
                : booking.time_mode === 'flexible'
                  ? `${formatDate(booking.start_at, {
                      day: '2-digit',
                      month: 'short',
                    })} · Uhrzeit individuell`
                  : formatDate(booking.start_at, {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
            </Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color={c.outline} />
        </View>
      </Pressable>
    </Card>
  );
}

function PreviewRow({
  booking,
  petNames,
  adminOpenRequest = false,
}: {
  booking: BookingWithRelations;
  petNames?: string[] | undefined;
  adminOpenRequest?: boolean;
}) {
  const c = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Betreuung ${booking.booking_number} öffnen`}
      onPress={() => {
        router.push({ pathname: '/booking/[id]', params: { id: booking.id } });
      }}
      style={[
        styles.row,
        { backgroundColor: c.surfaceContainerLowest, borderColor: c.outlineVariant },
      ]}
    >
      <View style={styles.rowMain}>
        <Text style={[styles.rowTitle, { color: c.onSurface }]}>{booking.booking_number}</Text>
        {adminOpenRequest ? (
          <Text
            style={[
              styles.adminBadge,
              { backgroundColor: c.secondaryContainer, color: c.onSecondaryContainer },
            ]}
          >
            Admin-Ansicht
          </Text>
        ) : null}
        <Text style={[styles.rowSub, { color: c.onSurfaceVariant }]}>
          {bookingTypeLabels[booking.type]} · {petNames?.join(', ') ?? booking.pet?.name ?? '–'}
        </Text>
        <Text style={[styles.rowSub, { color: c.onSurfaceVariant }]}>
          {booking.start_at === null
            ? FLEXIBLE_BOOKING_TIME_LABEL
            : booking.time_mode === 'flexible'
              ? `${formatDate(booking.start_at, {
                  day: '2-digit',
                  month: 'short',
                })} · Uhrzeit individuell`
              : formatDate(booking.start_at, {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
        </Text>
      </View>
      <StatusBadge status={booking.status} />
    </Pressable>
  );
}

function PawWeatherCard() {
  const c = usePalette();
  const [temperature, setTemperature] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWeather = async () => {
    setLoading(true);
    setError(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== Location.PermissionStatus.GRANTED) {
        throw new Error('Standortfreigabe wird für aktuelle Wetterdaten benötigt.');
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const response = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${position.coords.latitude}&longitude=${position.coords.longitude}&current=temperature_2m&timezone=auto`
      );
      if (!response.ok) throw new Error('Wetterdaten konnten nicht geladen werden.');
      const data = (await response.json()) as { current?: { temperature_2m?: number } };
      const value = data.current?.temperature_2m;
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new Error('Keine aktuelle Temperatur verfügbar.');
      }
      setTemperature(value);
    } catch (cause) {
      setTemperature(null);
      setError(cause instanceof Error ? cause.message : 'Wetterdaten nicht verfügbar.');
    } finally {
      setLoading(false);
    }
  };

  const recommendation =
    temperature !== null && temperature >= 35
      ? 'Bei großer Hitze Pfoten besonders schützen.'
      : temperature !== null && temperature <= 0
        ? 'Bei Frost auf Streusalz und kalte Pfoten achten.'
        : 'Bei warmem Wetter den Asphalt trotzdem prüfen.';

  return (
    <Card accentColor={c.secondary}>
      <SectionTitle>Pfotenschutz</SectionTitle>
      <Text style={[styles.weatherTemperature, { color: c.onSurface }]}>
        {temperature === null
          ? loading
            ? 'Wetter wird geladen …'
            : 'Noch keine Wetterdaten'
          : `${temperature.toLocaleString('de-DE', { maximumFractionDigits: 1 })}°C`}
      </Text>
      <Text style={[styles.petMeta, { color: c.onSurfaceVariant }]}>
        {error ??
          (temperature !== null ? recommendation : 'Standort für aktuelle Wetterdaten verwenden.')}
      </Text>
      <ActionButton
        title={loading ? 'Wird geladen …' : temperature === null ? 'Wetter laden' : 'Aktualisieren'}
        variant="secondary"
        onPress={() => void loadWeather()}
        disabled={loading}
      />
    </Card>
  );
}

export default function HomeScreen() {
  const c = usePalette();
  const scrollRef = useRef<ScrollView>(null);
  const auth = useAuth();
  const {
    order,
    hidden,
    visible,
    move,
    resetOrder,
    toggleHidden,
    showAll,
    isCustomOrder,
    hasHiddenSections,
  } = useDashboardLayout(auth.userId);
  const [editing, setEditing] = useState(false);
  const bookingsQuery = useBookings();
  const accountQuery = useTimebankAccount();
  const profileQuery = useOwnProfile();
  const unreadQuery = useUnreadCount();
  const statsQuery = useRegisteredUserCount();
  const nearbyHelperStats = useNearbyHelperCount();
  const petsQuery = useOwnPets();
  const homeLabel = petHomeLabel(petsQuery.data ?? []);
  const [refreshing, setRefreshing] = useState(false);

  const bookings = bookingsQuery.data ?? [];
  const requests = groupBookingsByRequest(bookings);
  const highlighted = selectHighlightedBooking(bookings);
  const preview = selectBookingPreview(bookings);
  const account = accountQuery.data ?? null;
  const disputed = bookings.find((booking) => booking.status === 'disputed') ?? null;
  const firstName = profileQuery.data?.display_name.trim().split(/\s+/)[0] ?? '';
  const avatarLabel = firstName.slice(0, 1).toUpperCase() || '🐾';

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        bookingsQuery.refetch(),
        accountQuery.refetch(),
        profileQuery.refetch(),
        unreadQuery.refetch(),
        statsQuery.refetch(),
        nearbyHelperStats.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const petNamesFor = (bookingId: string) =>
    requests
      .find((request) => request.primary.id === bookingId)
      ?.bookings.map((booking) => booking.pet?.name ?? 'Tier');

  const openEditor = () => {
    setEditing(true);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const renderSection = (id: DashboardSectionId) => {
    switch (id) {
      case 'members':
        return (
          <Card>
            <View style={styles.statsRow}>
              <Text style={[styles.statsNumber, { color: c.primary }]}>
                {statsQuery.data === undefined ? '–' : statsQuery.data.toLocaleString('de-DE')}
              </Text>
              <View style={styles.statsText}>
                <Text style={[styles.statsTitle, { color: c.onSurface }]}>
                  PfotenNetz-Mitglieder
                </Text>
                <Text style={[styles.petMeta, { color: c.onSurfaceVariant }]}>
                  Alle registrierten Konten.
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Helfer:innen in der Umgebung auf der Nachbarschaftskarte anzeigen"
              onPress={() => {
                router.push('/(tabs)/explore');
              }}
              style={({ pressed }) => [
                styles.statsRow,
                {
                  borderTopColor: c.outlineVariant,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  paddingTop: 14,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text style={[styles.statsNumber, { color: c.primary }]}>
                {nearbyHelperStats.data === undefined || nearbyHelperStats.data === null
                  ? '–'
                  : nearbyHelperStats.data.toLocaleString('de-DE')}
              </Text>
              <View style={styles.statsText}>
                <Text style={[styles.statsTitle, { color: c.onSurface }]}>
                  Helfer:innen in der Umgebung
                </Text>
                <Text style={[styles.petMeta, { color: c.onSurfaceVariant }]}>
                  {nearbyHelperStats.isError
                    ? 'Aktuell nicht verfügbar.'
                    : nearbyHelperStats.data === undefined
                      ? 'Wird geladen …'
                      : nearbyHelperStats.data === null
                        ? 'Standort im Profil festlegen.'
                        : `In deiner Nähe rund um das ${homeLabel}.`}
                </Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={c.outline} />
            </Pressable>
            <ActionButton
              title="Helfer:innen entdecken"
              variant="secondary"
              onPress={() => {
                router.push('/(tabs)/explore');
              }}
            />
          </Card>
        );
      case 'bookings':
        return (
          <>
            <View style={styles.sectionHeading}>
              <SectionTitle>Aktuelle Betreuungen</SectionTitle>
              <View style={styles.sectionLinks}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Betreuungskalender öffnen"
                  onPress={() => {
                    router.push('/(tabs)/calendar');
                  }}
                >
                  <Text style={[styles.sectionLink, { color: c.primary }]}>Kalender</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    router.push('/(tabs)/tracking');
                  }}
                >
                  <Text style={[styles.sectionLink, { color: c.primary }]}>Alle anzeigen</Text>
                </Pressable>
              </View>
            </View>
            {bookingsQuery.isPending ? (
              <Card>
                <LoadingView label="Betreuungen werden geladen …" />
              </Card>
            ) : bookingsQuery.isError ? (
              <Card>
                <ErrorBox
                  message={`Betreuungen konnten nicht geladen werden: ${bookingsQuery.error.message}`}
                  onRetry={() => {
                    void bookingsQuery.refetch();
                  }}
                />
              </Card>
            ) : highlighted === null ? (
              <Card>
                <EmptyText>Keine kommenden Betreuungen. Neue Anfragen erscheinen hier.</EmptyText>
              </Card>
            ) : (
              <HighlightCard
                booking={highlighted.booking}
                kind={highlighted.kind}
                petNames={petNamesFor(highlighted.booking.id)}
              />
            )}
          </>
        );
      case 'safety':
        return (
          <Card>
            <SectionTitle>Nachbarschafts-Sicherheit</SectionTitle>
            <Text style={[styles.petMeta, { color: c.onSurfaceVariant }]}>
              Aktive Gefahren in deiner Nähe prüfen oder eine Warnung melden.
            </Text>
            <ActionButton
              title="Gefahrenradar öffnen"
              variant="secondary"
              onPress={() => {
                router.push('/hazard/radar');
              }}
            />
            <ActionButton
              title="Notfallkarte scannen"
              variant="secondary"
              onPress={() => router.push('/scan')}
            />
          </Card>
        );
      case 'weather':
        return <PawWeatherCard />;
      case 'community':
        return (
          <Card>
            <SectionTitle>Gemeinsam unterwegs</SectionTitle>
            <Text style={[styles.petMeta, { color: c.onSurfaceVariant }]}>
              Rudelrunden, Playdates und Treffen in deiner Nachbarschaft.
            </Text>
            <ActionButton
              title="Community-Events entdecken"
              variant="secondary"
              onPress={() => router.push('/community')}
            />
            <ActionButton
              title="Tauschbörse für Tierbedarf"
              variant="secondary"
              onPress={() => router.push('/marketplace')}
            />
          </Card>
        );
      case 'missing':
        return (
          <Card>
            <SectionTitle>Tier vermisst?</SectionTitle>
            <Text style={[styles.petMeta, { color: c.onSurfaceVariant }]}>
              Aktiviere schnell Hilfe aus deiner Nachbarschaft.
            </Text>
            <ActionButton
              title="Vermisstes Tier melden"
              variant="secondary"
              onPress={() => router.push('/missing')}
            />
          </Card>
        );
      case 'timebank':
        return (
          <Card>
            <View style={styles.balanceHeading}>
              <View style={[styles.balanceIcon, { backgroundColor: c.secondaryFixed }]}>
                <MaterialCommunityIcons name="hand-heart" size={22} color={c.secondary} />
              </View>
              <SectionTitle>Nachbarschafts-Stunden</SectionTitle>
            </View>
            {accountQuery.isPending ? (
              <LoadingView label="Kontostand wird geladen …" />
            ) : accountQuery.isError ? (
              <ErrorBox
                message={`Kontostand konnte nicht geladen werden: ${accountQuery.error.message}`}
                onRetry={() => {
                  void accountQuery.refetch();
                }}
              />
            ) : account === null ? (
              <EmptyText>
                Noch kein Nachbarschafts-Konto vorhanden. Es wird automatisch angelegt, sobald deine
                erste Betreuung abgeschlossen ist.
              </EmptyText>
            ) : (
              <>
                <Text
                  style={[
                    styles.balance,
                    { color: Number(account.balance_hours) < 0 ? c.error : c.onSurface },
                  ]}
                >
                  {formatTimebankHours(Number(account.balance_hours))}
                </Text>
                <InfoRow
                  label="Verdient"
                  value={formatTimebankHoursMagnitude(Number(account.total_earned_hours))}
                />
                <InfoRow
                  label="Ausgegeben"
                  value={formatTimebankHoursMagnitude(Number(account.total_spent_hours))}
                />
              </>
            )}
          </Card>
        );
      case 'requests':
        return (
          <Card>
            <SectionTitle>Aktuelle Anfragen</SectionTitle>
            {bookingsQuery.isPending ? (
              <LoadingView label="Betreuungen werden geladen …" />
            ) : bookingsQuery.isError ? (
              <ErrorBox
                message={`Betreuungen konnten nicht geladen werden: ${bookingsQuery.error.message}`}
                onRetry={() => {
                  void bookingsQuery.refetch();
                }}
              />
            ) : preview.length === 0 ? (
              <EmptyText>Keine aktuellen Anfragen vorhanden.</EmptyText>
            ) : (
              preview.map((booking) => (
                <PreviewRow
                  key={booking.id}
                  booking={booking}
                  petNames={petNamesFor(booking.id)}
                  adminOpenRequest={
                    profileQuery.data?.role === 'admin' &&
                    booking.status === 'requested' &&
                    booking.helper_id === null &&
                    booking.seeker_id !== profileQuery.data?.id
                  }
                />
              ))
            )}
            <ActionButton
              title="Anfragen anzeigen"
              variant="secondary"
              onPress={() => {
                router.push('/(tabs)/tracking');
              }}
            />
          </Card>
        );
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.surface }]}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={c.primary}
            colors={[c.primary]}
          />
        }
      >
        <AppHeader
          title={`${greeting()}${firstName.length > 0 ? `, ${firstName}` : ''}!`}
          subtitle="Was steht heute im PfotenNetz an?"
          avatarLabel={avatarLabel}
          hasNotifications={(unreadQuery.data ?? 0) > 0}
          onNotifications={() => {
            router.push('/(tabs)/tracking');
          }}
        />

        {disputed !== null ? (
          <AlertBanner
            title="Strittige Betreuung"
            message={`Die Betreuung ${disputed.booking_number} benötigt deine Aufmerksamkeit.`}
            actionLabel="Details ansehen"
            onAction={() => {
              router.push({ pathname: '/booking/[id]', params: { id: disputed.id } });
            }}
          />
        ) : null}

        {editing ? (
          <Card>
            <SectionTitle>Dashboard anpassen</SectionTitle>
            <Text style={[styles.petMeta, { color: c.onSurfaceVariant }]}>
              Ziehe die Bereiche am Griff in deine Wunschreihenfolge und tippe sie an, um sie ein-
              oder auszublenden. Beides wird für dein Konto gespeichert.
            </Text>
            <DashboardSectionSorter
              order={order}
              hidden={hidden}
              onReorder={move}
              onToggleHidden={toggleHidden}
              scrollRef={scrollRef}
            />
            <ActionButton title="Fertig" onPress={() => setEditing(false)} />
            {isCustomOrder ? (
              <ActionButton
                title="Standardanordnung wiederherstellen"
                variant="secondary"
                onPress={resetOrder}
              />
            ) : null}
            {hasHiddenSections ? (
              <ActionButton
                title="Alle Bereiche wieder anzeigen"
                variant="secondary"
                onPress={showAll}
              />
            ) : null}
          </Card>
        ) : (
          <View style={styles.toolbar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dashboard-Bereiche anordnen und ein- oder ausblenden"
              onPress={openEditor}
              style={({ pressed }) => [
                styles.toolbarButton,
                { backgroundColor: c.surfaceContainerLow, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <MaterialCommunityIcons name="tune-variant" size={16} color={c.onSurface} />
              <Text style={[styles.toolbarLabel, { color: c.onSurface }]}>Anpassen</Text>
            </Pressable>
          </View>
        )}

        {/*
          The sections stay mounted while editing: queries and local card state
          (e.g. the loaded temperature) are kept when the order changes. Hidden
          sections are not rendered at all.
        */}
        <View style={editing ? styles.hidden : undefined}>
          {visible.map((id) => (
            <View key={id}>{renderSection(id)}</View>
          ))}
          {visible.length === 0 ? (
            <Card>
              <EmptyText>
                Alle Bereiche sind ausgeblendet. Tippe oben auf „Anpassen“, um sie wieder
                einzublenden.
              </EmptyText>
            </Card>
          ) : null}
          <ActionButton
            title="Neue Betreuung buchen"
            onPress={() => {
              router.push('/booking/new');
            }}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  hidden: { display: 'none' },
  toolbar: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 12 },
  toolbarButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    borderRadius: 999,
    paddingHorizontal: 14,
  },
  toolbarLabel: { fontFamily: appFonts.bold, fontSize: 12, lineHeight: 18 },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionLinks: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  sectionLink: { fontFamily: appFonts.bold, fontSize: 12, lineHeight: 18 },
  balanceHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  balanceIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  balance: { fontFamily: appFonts.extrabold, fontSize: 36, lineHeight: 44, marginBottom: 8 },
  weatherTemperature: {
    fontFamily: appFonts.extrabold,
    fontSize: 30,
    lineHeight: 38,
    marginTop: 8,
  },
  highlightHeading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  eyebrow: { fontFamily: appFonts.extrabold, fontSize: 10, lineHeight: 14, letterSpacing: 0.8 },
  highlightBody: { gap: 4, minHeight: 48 },
  bookingSummary: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bookingIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookingIconEmoji: { fontSize: 24, lineHeight: 30 },
  bookingNumber: { fontFamily: appFonts.bold, fontSize: 15, lineHeight: 20 },
  rowSub: { fontFamily: appFonts.regular, fontSize: 12, lineHeight: 18 },
  adminBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    fontFamily: appFonts.bold,
    fontSize: 10,
    lineHeight: 14,
    marginTop: 4,
    overflow: 'hidden',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  petMeta: { fontFamily: appFonts.regular, fontSize: 11, lineHeight: 16 },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  statsNumber: { fontFamily: appFonts.extrabold, fontSize: 32, lineHeight: 38 },
  statsText: { flex: 1 },
  statsTitle: { fontFamily: appFonts.bold, fontSize: 14, lineHeight: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
    minHeight: 48,
  },
  rowMain: { flexShrink: 1, flex: 1, gap: 2 },
  rowTitle: { fontFamily: appFonts.bold, fontSize: 15, lineHeight: 20 },
});
