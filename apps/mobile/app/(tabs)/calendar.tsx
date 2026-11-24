import { useMemo, useState } from 'react';
import {
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  useArchivedBookings,
  useBookings,
  useCreateCalendarBlock,
  useCurrentUser,
  useDeleteCalendarBlock,
  useOwnCalendarBlocks,
  useUnreadCount,
  type BookingWithRelations,
} from '@pfotennetz/supabase';
import {
  CALENDAR_BLOCK_MAX_NOTE_LENGTH,
  CALENDAR_INCLUDE_CANCELLED_HINT,
  CALENDAR_WEEKDAY_LABELS,
  blocksByDay,
  blocksForDay,
  buildCalendarBlocks,
  buildCareCalendar,
  calendarContactVisible,
  calendarRoleLabels,
  counterpartRoleLabel,
  entriesByDay,
  entriesForDay,
  monthTitle,
  monthViewDays,
  toDayKey,
  shiftMonth,
  validateCalendarBlockInput,
  type CalendarBlockEntry,
  type CalendarRole,
  type CareCalendarEntry,
} from '@pfotennetz/shared';
import {
  completeTimeInput,
  formatDateInput,
  formatGermanDateTime,
  formatTimeInput,
  parseGermanDateTime,
} from '../../lib/datetime';
import { bookingTypeLabels, type BookingStatus } from '../../lib/booking';
import {
  ActionButton,
  AppHeader,
  Card,
  Chip,
  ChipRow,
  EmptyText,
  ErrorBox,
  LoadingView,
  SectionTitle,
  StatusBadge,
  appFonts,
  usePalette,
} from '../../components/ui';

type RoleFilter = 'all' | CalendarRole;

function formatDayMonth(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  return date.toLocaleDateString('de-DE', { day: '2-digit', month: 'short' });
}

function formatDayMonthYear(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  return date.toLocaleDateString('de-DE', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatClock(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  return date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

/** Readable care window: exact times, date range, or "Uhrzeit individuell". */
function timeLabel(entry: CareCalendarEntry): string {
  if (entry.startAt === null) return 'Termin noch offen';
  const start = new Date(entry.startAt);
  const end = entry.endAt === null ? null : new Date(entry.endAt);

  if (entry.timeMode === 'flexible') {
    return end === null
      ? `${formatDayMonth(start)} · Uhrzeit individuell`
      : `${formatDayMonth(start)} – ${formatDayMonth(end)} · Uhrzeit individuell`;
  }

  const startText = `${formatDayMonthYear(start)}, ${formatClock(start)}`;
  if (end === null) return startText;
  const sameDay = start.toDateString() === end.toDateString();
  return sameDay
    ? `${startText} – ${formatClock(end)}`
    : `${startText} – ${formatDayMonthYear(end)}, ${formatClock(end)}`;
}

function blockTimeLabel(block: CalendarBlockEntry): string {
  const start = new Date(block.startAt);
  const end = new Date(block.endAt);
  const startText = `${formatDayMonthYear(start)}, ${formatClock(start)}`;
  return start.toDateString() === end.toDateString()
    ? `${startText} – ${formatClock(end)}`
    : `${startText} – ${formatDayMonthYear(end)}, ${formatClock(end)}`;
}

function defaultBlockDraft(dayKey: string): {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
} {
  const base = new Date(`${dayKey}T12:00:00`);
  const start = formatGermanDateTime(
    new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, 0).toISOString()
  );
  const end = formatGermanDateTime(
    new Date(base.getFullYear(), base.getMonth(), base.getDate(), 23, 59).toISOString()
  );
  return {
    startDate: start?.date ?? '',
    startTime: start?.time ?? '00:00',
    endDate: end?.date ?? '',
    endTime: end?.time ?? '23:59',
  };
}

function BlockCard({
  block,
  confirming,
  deleting,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  block: CalendarBlockEntry;
  confirming: boolean;
  deleting: boolean;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const c = usePalette();
  return (
    <Card accentColor={c.outline}>
      <View style={styles.eventHeader}>
        <View style={[styles.roleBadge, { backgroundColor: c.surfaceContainerHigh }]}>
          <Text style={[styles.roleBadgeText, { color: c.onSurfaceVariant }]}>Geblockt</Text>
        </View>
      </View>
      <Text style={[styles.blockTime, { color: c.onSurface }]}>{blockTimeLabel(block)}</Text>
      {block.note !== null ? (
        <Text style={[styles.blockNote, { color: c.onSurfaceVariant }]}>{block.note}</Text>
      ) : null}
      {confirming ? (
        <View style={styles.confirmRow}>
          <ActionButton
            title="Ja, entfernen"
            variant="danger"
            pending={deleting}
            onPress={onConfirmDelete}
          />
          <ActionButton title="Abbrechen" variant="secondary" onPress={onCancelDelete} />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Blockierung entfernen"
          onPress={onRequestDelete}
          style={styles.deleteLink}
        >
          <Text style={[styles.deleteLinkText, { color: c.error }]}>Blockierung entfernen</Text>
        </Pressable>
      )}
    </Card>
  );
}

function EventCard({ entry, role }: { entry: CareCalendarEntry; role: CalendarRole | null }) {
  const c = usePalette();
  const isHelper = role === 'helper';
  const roleColor = isHelper ? c.primary : c.secondary;
  const roleBackground = isHelper ? c.primaryFixed : c.secondaryContainer;
  const roleTextColor = isHelper ? c.onPrimaryFixedVariant : c.onSecondaryContainer;
  const hasCounterpart = entry.counterpartName !== null;
  const canChat = hasCounterpart && calendarContactVisible(entry.status);
  const contactHint = !hasCounterpart
    ? 'Sobald jemand zusagt, erscheint hier Name und Kontaktmöglichkeit.'
    : entry.status === 'requested'
      ? 'Chat und Telefonnummer werden freigeschaltet, sobald die Anfrage angenommen ist.'
      : entry.counterpartPhone === null
        ? 'Keine Telefonnummer hinterlegt – schreib am besten direkt im Chat.'
        : null;

  const openChat = () => {
    router.push({ pathname: '/chat/[bookingId]', params: { bookingId: entry.bookingId } });
  };
  const callCounterpart = () => {
    if (entry.counterpartPhone === null) return;
    const dialable = entry.counterpartPhone.replace(/[^\d+]/g, '');
    void Linking.openURL(`tel:${dialable}`).catch(() => undefined);
  };

  return (
    <Card accentColor={roleColor}>
      <View style={styles.eventHeader}>
        <View style={[styles.roleBadge, { backgroundColor: roleBackground }]}>
          <Text style={[styles.roleBadgeText, { color: roleTextColor }]}>
            {calendarRoleLabels[entry.role]}
          </Text>
        </View>
        <StatusBadge status={entry.status as BookingStatus} />
      </View>
      <SectionTitle>
        {bookingTypeLabels[entry.type as keyof typeof bookingTypeLabels] ?? entry.type}
        {entry.petNames.length > 0 ? ` für ${entry.petNames.join(', ')}` : ''}
      </SectionTitle>
      <Text style={[styles.eventTime, { color: c.onSurfaceVariant }]}>{timeLabel(entry)}</Text>
      <Text style={[styles.counterpartLabel, { color: c.onSurfaceVariant }]}>
        {counterpartRoleLabel(entry.role)}
      </Text>
      <Text style={[styles.counterpartName, { color: c.onSurface }]}>
        {entry.counterpartName ?? 'Noch offen'}
      </Text>
      {entry.counterpartPhone !== null ? (
        <Text style={[styles.counterpartPhone, { color: c.onSurfaceVariant }]}>
          {entry.counterpartPhone}
        </Text>
      ) : null}

      {canChat || entry.counterpartPhone !== null ? (
        <View style={styles.contactRow}>
          {canChat ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Chat mit ${entry.counterpartName ?? 'dem Gegenpart'} öffnen`}
              onPress={openChat}
              style={[styles.contactButton, { backgroundColor: c.primary }]}
            >
              <MaterialCommunityIcons name="chat-outline" size={18} color={c.onPrimary} />
              <Text style={[styles.contactButtonText, { color: c.onPrimary }]}>Chat</Text>
            </Pressable>
          ) : null}
          {entry.counterpartPhone !== null ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${entry.counterpartName ?? 'Gegenpart'} anrufen`}
              onPress={callCounterpart}
              style={[
                styles.contactButton,
                styles.contactButtonSecondary,
                { borderColor: c.secondary, backgroundColor: c.surfaceContainerLowest },
              ]}
            >
              <MaterialCommunityIcons name="phone-outline" size={18} color={c.secondary} />
              <Text style={[styles.contactButtonText, { color: c.secondary }]}>Anrufen</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <Text style={[styles.contactHint, { color: c.onSurfaceVariant }]}>{contactHint}</Text>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Details zur Betreuung ${entry.bookingNumber} öffnen`}
        onPress={() => {
          router.push({ pathname: '/booking/[id]', params: { id: entry.bookingId } });
        }}
        style={styles.detailsLink}
      >
        <Text style={[styles.detailsLinkText, { color: c.primary }]}>Details öffnen →</Text>
      </Pressable>
    </Card>
  );
}

export default function CalendarScreen() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const today = useMemo(() => new Date(), []);
  const todayKey = toDayKey(today);
  const [cursor, setCursor] = useState({
    year: today.getFullYear(),
    monthIndex: today.getMonth(),
  });
  const [selectedKey, setSelectedKey] = useState(todayKey);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [blockStartDate, setBlockStartDate] = useState('');
  const [blockStartTime, setBlockStartTime] = useState('');
  const [blockEndDate, setBlockEndDate] = useState('');
  const [blockEndTime, setBlockEndTime] = useState('');
  const [blockNote, setBlockNote] = useState('');
  const [blockError, setBlockError] = useState<string | null>(null);
  const [confirmingBlockId, setConfirmingBlockId] = useState<string | null>(null);

  const activeQuery = useBookings('active');
  const archivedQuery = useArchivedBookings();
  const blocksQuery = useOwnCalendarBlocks();
  const createBlock = useCreateCalendarBlock();
  const deleteBlock = useDeleteCalendarBlock();
  const userQuery = useCurrentUser();
  const unreadQuery = useUnreadCount();
  const currentUserId = userQuery.data?.id ?? null;
  const unread = unreadQuery.data ?? 0;

  const bookings = useMemo(() => {
    const unique = new Map<string, BookingWithRelations>();
    for (const booking of [...(activeQuery.data ?? []), ...(archivedQuery.data ?? [])]) {
      unique.set(booking.id, booking);
    }
    return [...unique.values()];
  }, [activeQuery.data, archivedQuery.data]);

  const entries = useMemo(
    () => buildCareCalendar(bookings, currentUserId),
    [bookings, currentUserId]
  );
  const visibleEntries = useMemo(
    () => (roleFilter === 'all' ? entries : entries.filter((entry) => entry.role === roleFilter)),
    [entries, roleFilter]
  );
  const dayEntries = useMemo(() => entriesByDay(visibleEntries), [visibleEntries]);
  const monthDays = useMemo(() => monthViewDays(cursor.year, cursor.monthIndex), [cursor]);
  const agendaEntries = useMemo(
    () => entriesForDay(visibleEntries, selectedKey),
    [visibleEntries, selectedKey]
  );
  const undatedEntries = useMemo(
    () => visibleEntries.filter((entry) => entry.dayKeys.length === 0),
    [visibleEntries]
  );
  const monthEntryCount = useMemo(
    () =>
      visibleEntries.filter((entry) =>
        entry.dayKeys.some((key) =>
          key.startsWith(`${cursor.year}-${String(cursor.monthIndex + 1).padStart(2, '0')}`)
        )
      ).length,
    [visibleEntries, cursor]
  );

  const blockEntries = useMemo(
    () => buildCalendarBlocks(blocksQuery.data ?? []),
    [blocksQuery.data]
  );
  const monthPrefix = `${cursor.year}-${String(cursor.monthIndex + 1).padStart(2, '0')}`;
  const monthBlockCount = useMemo(
    () =>
      blockEntries.filter((block) => block.dayKeys.some((key) => key.startsWith(monthPrefix)))
        .length,
    [blockEntries, monthPrefix]
  );
  const dayBlocks = useMemo(() => blocksByDay(blockEntries), [blockEntries]);
  const agendaBlocks = useMemo(
    () => blocksForDay(blockEntries, selectedKey),
    [blockEntries, selectedKey]
  );
  const dayItems = useMemo(() => {
    const items: Array<
      | { kind: 'care'; start: number; entry: CareCalendarEntry }
      | { kind: 'block'; start: number; block: CalendarBlockEntry }
    > = [
      ...agendaEntries.map((entry) => ({
        kind: 'care' as const,
        start:
          entry.startAt === null ? Number.POSITIVE_INFINITY : new Date(entry.startAt).getTime(),
        entry,
      })),
      ...agendaBlocks.map((block) => ({
        kind: 'block' as const,
        start: new Date(block.startAt).getTime(),
        block,
      })),
    ];
    return items.sort((left, right) => left.start - right.start);
  }, [agendaEntries, agendaBlocks]);

  const loading = activeQuery.isPending || archivedQuery.isPending || userQuery.isPending;
  const queryError = activeQuery.error ?? archivedQuery.error ?? userQuery.error;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        activeQuery.refetch(),
        archivedQuery.refetch(),
        blocksQuery.refetch(),
        userQuery.refetch(),
        unreadQuery.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const goToMonth = (delta: number) => {
    const next = shiftMonth(cursor.year, cursor.monthIndex, delta);
    setCursor(next);
    const isCurrentMonth =
      next.year === today.getFullYear() && next.monthIndex === today.getMonth();
    setSelectedKey(isCurrentMonth ? todayKey : toDayKey(new Date(next.year, next.monthIndex, 1)));
  };

  const goToToday = () => {
    setCursor({ year: today.getFullYear(), monthIndex: today.getMonth() });
    setSelectedKey(todayKey);
  };

  const openBlockModal = () => {
    const draft = defaultBlockDraft(selectedKey);
    setBlockStartDate(draft.startDate);
    setBlockStartTime(draft.startTime);
    setBlockEndDate(draft.endDate);
    setBlockEndTime(draft.endTime);
    setBlockNote('');
    setBlockError(null);
    setBlockModalOpen(true);
  };

  const closeBlockModal = () => {
    setBlockModalOpen(false);
    setBlockError(null);
  };

  const saveBlock = () => {
    const startAt = parseGermanDateTime(blockStartDate, blockStartTime);
    const endAt = parseGermanDateTime(blockEndDate, blockEndTime);
    const validationError = validateCalendarBlockInput({
      startAt,
      endAt,
      note: blockNote.trim(),
    });
    if (validationError !== null || startAt === null || endAt === null) {
      setBlockError(validationError ?? 'Bitte prüfe den Zeitraum.');
      return;
    }
    createBlock.mutate(
      {
        startAt,
        endAt,
        note: blockNote.trim() === '' ? null : blockNote.trim(),
      },
      {
        onSuccess: () => closeBlockModal(),
        onError: (cause) => setBlockError(cause.message),
      }
    );
  };

  const selectedDate = useMemo(() => new Date(`${selectedKey}T12:00:00`), [selectedKey]);
  const selectedTitle =
    selectedKey === todayKey
      ? 'Heute'
      : selectedDate.toLocaleDateString('de-DE', {
          weekday: 'long',
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        });

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.surface }]}>
      <ScrollView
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
          title="Kalender"
          subtitle={
            monthEntryCount > 0 || monthBlockCount > 0
              ? `${[
                  monthEntryCount > 0
                    ? `${monthEntryCount} Betreuung${monthEntryCount === 1 ? '' : 'en'}`
                    : null,
                  monthBlockCount > 0
                    ? `${monthBlockCount} Blockierung${monthBlockCount === 1 ? '' : 'en'}`
                    : null,
                ]
                  .filter((part): part is string => part !== null)
                  .join(' · ')} im ${monthTitle(cursor.year, cursor.monthIndex)}.`
              : 'Deine Betreuungen werden automatisch eingetragen.'
          }
          hasNotifications={unread > 0}
        />
        <ActionButton title="Zeit blocken" variant="secondary" onPress={openBlockModal} />

        <Card>
          <View style={styles.monthHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Vorheriger Monat"
              onPress={() => goToMonth(-1)}
              style={[styles.monthArrow, { backgroundColor: c.surfaceContainerLow }]}
            >
              <MaterialCommunityIcons name="chevron-left" size={22} color={c.onSurface} />
            </Pressable>
            <Text accessibilityRole="header" style={[styles.monthTitle, { color: c.onSurface }]}>
              {monthTitle(cursor.year, cursor.monthIndex)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Nächster Monat"
              onPress={() => goToMonth(1)}
              style={[styles.monthArrow, { backgroundColor: c.surfaceContainerLow }]}
            >
              <MaterialCommunityIcons name="chevron-right" size={22} color={c.onSurface} />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {CALENDAR_WEEKDAY_LABELS.map((label) => (
              <Text key={label} style={[styles.weekday, { color: c.onSurfaceVariant }]}>
                {label}
              </Text>
            ))}
          </View>

          {[0, 7, 14, 21, 28, 35].map((offset) => {
            const week = monthDays.slice(offset, offset + 7);
            if (week.length === 0) return null;
            return (
              <View key={offset} style={styles.weekRow}>
                {week.map((day) => {
                  const dayEvents = dayEntries.get(day.key) ?? [];
                  const dayBlockItems = dayBlocks.get(day.key) ?? [];
                  const dots = [
                    ...dayEvents.map((event) => ({
                      key: `care-${event.id}`,
                      color: event.role === 'helper' ? c.primary : c.secondary,
                    })),
                    ...dayBlockItems.map((block) => ({
                      key: `block-${block.id}`,
                      color: c.outline,
                    })),
                  ].slice(0, 3);
                  const dayItemCount = dayEvents.length + dayBlockItems.length;
                  const selected = day.key === selectedKey;
                  const isToday = day.key === todayKey;
                  return (
                    <Pressable
                      key={day.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${day.date.toLocaleDateString('de-DE', {
                        day: '2-digit',
                        month: 'long',
                      })}${
                        dayItemCount > 0
                          ? `, ${dayItemCount} Eintrag${dayItemCount === 1 ? '' : 'e'}`
                          : ''
                      }`}
                      onPress={() => setSelectedKey(day.key)}
                      style={[
                        styles.dayCell,
                        selected
                          ? { backgroundColor: c.primary }
                          : isToday
                            ? {
                                backgroundColor: c.primaryFixed,
                                borderColor: c.primary,
                                borderWidth: 1,
                              }
                            : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayNumber,
                          {
                            color: selected ? c.onPrimary : day.inMonth ? c.onSurface : c.outline,
                          },
                          isToday && !selected ? { fontFamily: appFonts.extrabold } : null,
                        ]}
                      >
                        {day.date.getDate()}
                      </Text>
                      <View style={styles.dotRow}>
                        {dots.map((dot) => (
                          <View
                            key={`${day.key}-${dot.key}`}
                            style={[
                              styles.dot,
                              { backgroundColor: selected ? c.onPrimary : dot.color },
                            ]}
                          />
                        ))}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            );
          })}

          <View style={styles.calendarFooter}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: c.primary }]} />
              <Text style={[styles.legendLabel, { color: c.onSurfaceVariant }]}>Ich helfe</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: c.secondary }]} />
              <Text style={[styles.legendLabel, { color: c.onSurfaceVariant }]}>Ich suche</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: c.outline }]} />
              <Text style={[styles.legendLabel, { color: c.onSurfaceVariant }]}>Geblockt</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Zum heutigen Tag springen"
              onPress={goToToday}
              style={styles.todayButton}
            >
              <Text style={[styles.todayButtonText, { color: c.primary }]}>Heute</Text>
            </Pressable>
          </View>
        </Card>

        <ChipRow>
          {(
            [
              { value: 'all', label: 'Alle' },
              { value: 'helper', label: 'Ich helfe' },
              { value: 'seeker', label: 'Ich suche' },
            ] as const
          ).map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={roleFilter === option.value}
              onPress={() => setRoleFilter(option.value)}
            />
          ))}
        </ChipRow>

        {loading ? (
          <LoadingView label="Kalender wird geladen …" />
        ) : queryError !== null ? (
          <ErrorBox
            message={`Kalender konnte nicht geladen werden: ${queryError.message}`}
            onRetry={() => {
              void refresh();
            }}
          />
        ) : currentUserId === null ? (
          <Card>
            <EmptyText>Melde dich an, um deinen Betreuungskalender zu sehen.</EmptyText>
          </Card>
        ) : (
          <>
            <View style={styles.agendaHeader}>
              <SectionTitle>{selectedTitle}</SectionTitle>
              <Text style={[styles.agendaCount, { color: c.onSurfaceVariant }]}>
                {dayItems.length === 0
                  ? 'Keine Termine'
                  : `${dayItems.length} Eintrag${dayItems.length === 1 ? '' : 'e'}`}
              </Text>
            </View>

            {blocksQuery.isError ? (
              <ErrorBox
                message={`Blockierte Zeiten konnten nicht geladen werden: ${blocksQuery.error.message}`}
                onRetry={() => {
                  void blocksQuery.refetch();
                }}
              />
            ) : null}
            {deleteBlock.isError ? (
              <ErrorBox
                message={`Blockierung konnte nicht entfernt werden: ${deleteBlock.error.message}`}
              />
            ) : null}

            {dayItems.length === 0 ? (
              <Card>
                <EmptyText>
                  An diesem Tag ist keine Betreuung eingetragen und keine Zeit blockiert. Wähle
                  einen markierten Tag im Kalender.
                </EmptyText>
              </Card>
            ) : (
              dayItems.map((item) =>
                item.kind === 'care' ? (
                  <EventCard
                    key={`care-${selectedKey}-${item.entry.id}`}
                    entry={item.entry}
                    role={item.entry.role}
                  />
                ) : (
                  <BlockCard
                    key={`block-${selectedKey}-${item.block.id}`}
                    block={item.block}
                    confirming={confirmingBlockId === item.block.id}
                    deleting={deleteBlock.isPending && confirmingBlockId === item.block.id}
                    onRequestDelete={() => setConfirmingBlockId(item.block.id)}
                    onCancelDelete={() => setConfirmingBlockId(null)}
                    onConfirmDelete={() =>
                      deleteBlock.mutate(item.block.id, {
                        onSettled: () => setConfirmingBlockId(null),
                      })
                    }
                  />
                )
              )
            )}

            {undatedEntries.length > 0 ? (
              <>
                <SectionTitle>Ohne festen Termin</SectionTitle>
                {undatedEntries.map((entry) => (
                  <EventCard key={`undated-${entry.id}`} entry={entry} role={entry.role} />
                ))}
              </>
            ) : null}

            <Card>
              <SectionTitle>So funktioniert der Kalender</SectionTitle>
              <EmptyText>
                Jede Betreuung, bei der du suchst oder hilfst, wird automatisch eingetragen – ohne
                manuelle Termine. Name und Kontakt des Gegenparts erscheinen, sobald die Betreuung
                bestätigt ist.
              </EmptyText>
              <EmptyText>
                Über „Zeit blocken“ markierst du Zeiten, in denen du nicht verfügbar bist – zum
                Beispiel Urlaub. Eine Begründung ist nicht nötig.
              </EmptyText>
              <EmptyText>{CALENDAR_INCLUDE_CANCELLED_HINT}</EmptyText>
            </Card>
          </>
        )}
      </ScrollView>

      <Modal
        animationType="slide"
        transparent
        visible={blockModalOpen}
        onRequestClose={closeBlockModal}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: c.surface, paddingBottom: insets.bottom + 20 },
            ]}
          >
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.modalScroll}>
              <Text accessibilityRole="header" style={[styles.modalTitle, { color: c.onSurface }]}>
                Zeit blocken
              </Text>
              <Text style={[styles.modalHint, { color: c.onSurfaceVariant }]}>
                Blockierte Zeiten erscheinen nur in deinem Kalender. Eine Begründung ist nicht
                nötig.
              </Text>

              <Text style={[styles.fieldLabel, { color: c.onSurface }]}>Von</Text>
              <View style={styles.fieldRow}>
                <TextInput
                  accessibilityLabel="Blockierung Startdatum"
                  accessibilityHint="Format Tag, Monat, Jahr, zum Beispiel 24.11.2026"
                  value={blockStartDate}
                  onChangeText={(value) => setBlockStartDate(formatDateInput(value))}
                  placeholder="TT.MM.JJJJ"
                  placeholderTextColor={c.placeholder}
                  maxLength={10}
                  style={[
                    styles.fieldInput,
                    styles.dateInput,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                />
                <TextInput
                  accessibilityLabel="Blockierung Startzeit"
                  accessibilityHint="Format Stunde und Minute, zum Beispiel 09:00"
                  value={blockStartTime}
                  onChangeText={(value) => setBlockStartTime(formatTimeInput(value))}
                  onBlur={() => setBlockStartTime((value) => completeTimeInput(value))}
                  placeholder="HH:MM"
                  placeholderTextColor={c.placeholder}
                  keyboardType="number-pad"
                  maxLength={5}
                  style={[
                    styles.fieldInput,
                    styles.timeInput,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                />
              </View>

              <Text style={[styles.fieldLabel, { color: c.onSurface }]}>Bis</Text>
              <View style={styles.fieldRow}>
                <TextInput
                  accessibilityLabel="Blockierung Enddatum"
                  accessibilityHint="Format Tag, Monat, Jahr, zum Beispiel 26.11.2026"
                  value={blockEndDate}
                  onChangeText={(value) => setBlockEndDate(formatDateInput(value))}
                  placeholder="TT.MM.JJJJ"
                  placeholderTextColor={c.placeholder}
                  maxLength={10}
                  style={[
                    styles.fieldInput,
                    styles.dateInput,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                />
                <TextInput
                  accessibilityLabel="Blockierung Endzeit"
                  accessibilityHint="Format Stunde und Minute, zum Beispiel 18:00"
                  value={blockEndTime}
                  onChangeText={(value) => setBlockEndTime(formatTimeInput(value))}
                  onBlur={() => setBlockEndTime((value) => completeTimeInput(value))}
                  placeholder="HH:MM"
                  placeholderTextColor={c.placeholder}
                  keyboardType="number-pad"
                  maxLength={5}
                  style={[
                    styles.fieldInput,
                    styles.timeInput,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                />
              </View>

              <Text style={[styles.fieldLabel, { color: c.onSurface }]}>Notiz (optional)</Text>
              <TextInput
                accessibilityLabel="Optionale Notiz zur Blockierung"
                value={blockNote}
                onChangeText={setBlockNote}
                placeholder="z. B. Urlaub"
                placeholderTextColor={c.placeholder}
                maxLength={CALENDAR_BLOCK_MAX_NOTE_LENGTH}
                multiline
                style={[
                  styles.noteInput,
                  {
                    backgroundColor: c.surfaceContainerLow,
                    borderColor: c.outlineVariant,
                    color: c.onSurface,
                  },
                ]}
              />

              {blockError !== null ? <ErrorBox message={blockError} /> : null}

              <ActionButton
                title="Zeit blocken"
                pending={createBlock.isPending}
                onPress={saveBlock}
              />
              <ActionButton title="Abbrechen" variant="secondary" onPress={closeBlockModal} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  monthArrow: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: { fontFamily: appFonts.extrabold, fontSize: 19, lineHeight: 26 },
  weekRow: { flexDirection: 'row' },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontFamily: appFonts.bold,
    fontSize: 11,
    lineHeight: 18,
    paddingBottom: 4,
  },
  dayCell: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
  },
  dayNumber: { fontFamily: appFonts.semibold, fontSize: 14, lineHeight: 20 },
  dotRow: { flexDirection: 'row', gap: 2, height: 6, alignItems: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3 },
  calendarFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 14,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#00000022',
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendLabel: { fontFamily: appFonts.medium, fontSize: 12, lineHeight: 18 },
  todayButton: { marginLeft: 'auto', paddingHorizontal: 8, paddingVertical: 6 },
  todayButtonText: { fontFamily: appFonts.bold, fontSize: 13, lineHeight: 18 },
  agendaHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 6,
    marginBottom: 8,
  },
  agendaCount: { fontFamily: appFonts.medium, fontSize: 12, lineHeight: 18 },
  eventHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  roleBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  roleBadgeText: { fontFamily: appFonts.bold, fontSize: 11, lineHeight: 16 },
  eventTime: { fontFamily: appFonts.medium, fontSize: 13, lineHeight: 19, marginTop: 2 },
  counterpartLabel: {
    fontFamily: appFonts.bold,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  counterpartName: { fontFamily: appFonts.bold, fontSize: 15, lineHeight: 21 },
  counterpartPhone: { fontFamily: appFonts.regular, fontSize: 13, lineHeight: 19, marginTop: 1 },
  contactRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  contactButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 999,
    minHeight: 44,
    paddingHorizontal: 18,
  },
  contactButtonSecondary: { borderWidth: 1.5 },
  contactButtonText: { fontFamily: appFonts.bold, fontSize: 13, lineHeight: 18 },
  contactHint: { fontFamily: appFonts.regular, fontSize: 12, lineHeight: 18, marginTop: 10 },
  detailsLink: { marginTop: 12, minHeight: 32, justifyContent: 'center' },
  detailsLinkText: { fontFamily: appFonts.bold, fontSize: 13, lineHeight: 18 },
  blockTime: { fontFamily: appFonts.bold, fontSize: 15, lineHeight: 22 },
  blockNote: { fontFamily: appFonts.regular, fontSize: 13, lineHeight: 19, marginTop: 4 },
  confirmRow: { marginTop: 4 },
  deleteLink: { marginTop: 12, minHeight: 32, justifyContent: 'center' },
  deleteLinkText: { fontFamily: appFonts.bold, fontSize: 13, lineHeight: 18 },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: '#00000066',
  },
  modalSheet: {
    maxHeight: '90%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 22,
  },
  modalScroll: { flexGrow: 0, flexShrink: 1 },
  modalTitle: { fontFamily: appFonts.extrabold, fontSize: 22, lineHeight: 28 },
  modalHint: { fontFamily: appFonts.regular, fontSize: 13, lineHeight: 19, marginTop: 6 },
  fieldLabel: {
    fontFamily: appFonts.bold,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 16,
    marginBottom: 6,
  },
  fieldRow: { flexDirection: 'row', gap: 10 },
  fieldInput: {
    borderRadius: 14,
    borderWidth: 1,
    fontFamily: appFonts.medium,
    fontSize: 15,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  dateInput: { flex: 1.4 },
  timeInput: { flex: 1 },
  noteInput: {
    borderRadius: 14,
    borderWidth: 1,
    fontFamily: appFonts.regular,
    fontSize: 15,
    minHeight: 88,
    paddingHorizontal: 14,
    paddingVertical: 10,
    textAlignVertical: 'top',
  },
});
