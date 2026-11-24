'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useArchivedBookings,
  useBookings,
  useCreateCalendarBlock,
  useCurrentUser,
  useDeleteCalendarBlock,
  useOwnCalendarBlocks,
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
  calendarBookingTypeLabel,
  calendarContactVisible,
  calendarRoleLabels,
  counterpartRoleLabel,
  entriesByDay,
  entriesForDay,
  monthTitle,
  monthViewDays,
  shiftMonth,
  toDayKey,
  validateCalendarBlockInput,
  type CalendarBlockEntry,
  type CalendarRole,
  type CareCalendarEntry,
} from '@pfotennetz/shared';
import { WebHeader } from '../../components/WebHeader';

type RoleFilter = 'all' | CalendarRole;

const STATUS_LABELS: Record<string, string> = {
  requested: 'Angefragt',
  awaiting_seeker: 'Warte auf Bestätigung',
  confirmed: 'Bestätigt',
  in_progress: 'Läuft gerade',
  completed: 'Abgeschlossen',
  cancelled: 'Storniert',
  disputed: 'Streitfall',
};

function formatDayMonth(value: Date): string {
  return value.toLocaleDateString('de-DE', { day: '2-digit', month: 'short' });
}

function formatDayMonthYear(value: Date): string {
  return value.toLocaleDateString('de-DE', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatClock(value: Date): string {
  return value.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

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
  return start.toDateString() === end.toDateString()
    ? `${startText} – ${formatClock(end)}`
    : `${startText} – ${formatDayMonthYear(end)}, ${formatClock(end)}`;
}

function toDateTimeLocalValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultBlockRange(dayKey: string): { start: string; end: string } {
  const base = new Date(`${dayKey}T12:00:00`);
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, 0);
  const end = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 23, 59);
  return { start: toDateTimeLocalValue(start), end: toDateTimeLocalValue(end) };
}

function blockTimeLabel(block: CalendarBlockEntry): string {
  const start = new Date(block.startAt);
  const end = new Date(block.endAt);
  const startText = `${formatDayMonthYear(start)}, ${formatClock(start)}`;
  return start.toDateString() === end.toDateString()
    ? `${startText} – ${formatClock(end)}`
    : `${startText} – ${formatDayMonthYear(end)}, ${formatClock(end)}`;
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
  return (
    <article className="card border-l-4 p-5" style={{ borderLeftColor: 'var(--color-outline)' }}>
      <span className="rounded-full bg-surface-container-high px-3 py-1 text-xs font-bold text-on-surface-variant">
        Geblockt
      </span>
      <h3 className="mt-3 text-base font-extrabold text-on-surface">{blockTimeLabel(block)}</h3>
      {block.note !== null ? (
        <p className="mt-1 text-sm text-on-surface-variant">{block.note}</p>
      ) : null}
      {confirming ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-emergency"
            disabled={deleting}
            onClick={onConfirmDelete}
          >
            {deleting ? 'Wird entfernt …' : 'Ja, entfernen'}
          </button>
          <button type="button" className="btn-secondary" onClick={onCancelDelete}>
            Abbrechen
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="mt-4 text-sm font-bold text-error"
          onClick={onRequestDelete}
        >
          Blockierung entfernen
        </button>
      )}
    </article>
  );
}

function EventCard({ entry }: { entry: CareCalendarEntry }) {
  const isHelper = entry.role === 'helper';
  const hasCounterpart = entry.counterpartName !== null;
  const canChat = hasCounterpart && calendarContactVisible(entry.status);
  const phone = entry.counterpartPhone;
  return (
    <article
      className="card border-l-4 p-5"
      style={{ borderLeftColor: isHelper ? 'var(--color-primary)' : 'var(--color-secondary)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`rounded-full px-3 py-1 text-xs font-bold ${
            isHelper
              ? 'bg-primary-fixed text-on-primary-fixed-variant'
              : 'bg-secondary-container text-on-secondary-container'
          }`}
        >
          {calendarRoleLabels[entry.role]}
        </span>
        <span className="rounded-full bg-surface-container-high px-3 py-1 text-xs font-bold text-on-surface-variant">
          {STATUS_LABELS[entry.status] ?? entry.status}
        </span>
      </div>
      <h3 className="mt-3 text-lg font-extrabold text-on-surface">
        {calendarBookingTypeLabel(entry.type)}
        {entry.petNames.length > 0 ? ` für ${entry.petNames.join(', ')}` : ''}
      </h3>
      <p className="mt-1 text-sm text-on-surface-variant">{timeLabel(entry)}</p>

      <p className="mt-4 text-xs font-bold uppercase tracking-wider text-on-surface-variant">
        {counterpartRoleLabel(entry.role)}
      </p>
      <p className="text-base font-extrabold text-on-surface">
        {entry.counterpartName ?? 'Noch offen'}
      </p>
      {phone !== null ? <p className="text-sm text-on-surface-variant">{phone}</p> : null}

      {canChat || phone !== null ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {canChat ? (
            <Link href={`/chat/${entry.bookingId}`} className="btn-primary">
              Chat öffnen
            </Link>
          ) : null}
          {phone !== null ? (
            <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="btn-secondary">
              Anrufen
            </a>
          ) : null}
        </div>
      ) : (
        <p className="mt-3 text-xs text-on-surface-variant">
          {hasCounterpart
            ? entry.status === 'requested'
              ? 'Chat und Telefonnummer werden freigeschaltet, sobald die Anfrage angenommen ist.'
              : 'Keine Telefonnummer hinterlegt – schreib am besten direkt im Chat.'
            : 'Sobald jemand zusagt, erscheint hier Name und Kontaktmöglichkeit.'}
        </p>
      )}

      <Link
        href={`/booking/${entry.bookingId}`}
        className="mt-4 inline-block text-sm font-bold text-primary"
      >
        Details öffnen →
      </Link>
    </article>
  );
}

export default function CalendarPage() {
  const router = useRouter();
  const today = useMemo(() => new Date(), []);
  const todayKey = toDayKey(today);
  const [cursor, setCursor] = useState({ year: today.getFullYear(), monthIndex: today.getMonth() });
  const [selectedKey, setSelectedKey] = useState(todayKey);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [blockFormOpen, setBlockFormOpen] = useState(false);
  const [blockStart, setBlockStart] = useState('');
  const [blockEnd, setBlockEnd] = useState('');
  const [blockNote, setBlockNote] = useState('');
  const [blockError, setBlockError] = useState<string | null>(null);
  const [confirmingBlockId, setConfirmingBlockId] = useState<string | null>(null);

  const activeBookings = useBookings('active');
  const archivedBookings = useArchivedBookings();
  const blocksQuery = useOwnCalendarBlocks();
  const createBlock = useCreateCalendarBlock();
  const deleteBlock = useDeleteCalendarBlock();
  const user = useCurrentUser();
  const currentUserId = user.data?.id ?? null;

  const bookings = useMemo(() => {
    const unique = new Map<string, BookingWithRelations>();
    for (const booking of [...(activeBookings.data ?? []), ...(archivedBookings.data ?? [])]) {
      unique.set(booking.id, booking);
    }
    return [...unique.values()];
  }, [activeBookings.data, archivedBookings.data]);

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
  const blockEntries = useMemo(
    () => buildCalendarBlocks(blocksQuery.data ?? []),
    [blocksQuery.data]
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
  const monthPrefix = `${cursor.year}-${String(cursor.monthIndex + 1).padStart(2, '0')}`;
  const monthEntryCount = visibleEntries.filter((entry) =>
    entry.dayKeys.some((key) => key.startsWith(monthPrefix))
  ).length;
  const monthBlockCount = blockEntries.filter((block) =>
    block.dayKeys.some((key) => key.startsWith(monthPrefix))
  ).length;

  const isLoading = activeBookings.isPending || archivedBookings.isPending || user.isPending;
  const error = activeBookings.error ?? archivedBookings.error ?? user.error;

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

  const openBlockForm = () => {
    const range = defaultBlockRange(selectedKey);
    setBlockStart(range.start);
    setBlockEnd(range.end);
    setBlockNote('');
    setBlockError(null);
    setBlockFormOpen(true);
  };

  const saveBlock = () => {
    const startDate = new Date(blockStart);
    const endDate = new Date(blockEnd);
    const startAt = Number.isFinite(startDate.getTime()) ? startDate.toISOString() : null;
    const endAt = Number.isFinite(endDate.getTime()) ? endDate.toISOString() : null;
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
        onSuccess: () => {
          setBlockFormOpen(false);
          setBlockError(null);
        },
        onError: (cause) => setBlockError(cause.message),
      }
    );
  };

  const selectedDate = new Date(`${selectedKey}T12:00:00`);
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
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-surface">
      <WebHeader backHref="/bookings" backLabel="Anfragen" />
      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-secondary">
              Betreuung
            </p>
            <h1 className="mt-2 text-4xl font-extrabold text-on-surface">Mein Kalender</h1>
            <p className="mt-3 text-lg text-on-surface-variant">
              {monthEntryCount > 0 || monthBlockCount > 0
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
                : 'Alle Betreuungen, bei denen du hilfst oder suchst – automatisch eingetragen.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn-primary"
              onClick={() => router.push('/booking/new')}
            >
              Neue Betreuung buchen
            </button>
            <button type="button" className="btn-secondary" onClick={openBlockForm}>
              Zeit blocken
            </button>
            <Link href="/bookings" className="btn-secondary">
              Anfragen ansehen
            </Link>
          </div>
        </div>

        {blockFormOpen ? (
          <div className="card mb-6 p-6">
            <h2 className="text-xl font-extrabold text-on-surface">Zeit blocken</h2>
            <p className="mt-2 text-sm text-on-surface-variant">
              Blockierte Zeiten erscheinen nur in deinem Kalender. Eine Begründung ist nicht nötig.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-bold text-on-surface">
                Von
                <input
                  type="datetime-local"
                  className="input mt-1"
                  value={blockStart}
                  onChange={(event) => setBlockStart(event.target.value)}
                />
              </label>
              <label className="text-sm font-bold text-on-surface">
                Bis
                <input
                  type="datetime-local"
                  className="input mt-1"
                  value={blockEnd}
                  onChange={(event) => setBlockEnd(event.target.value)}
                />
              </label>
            </div>
            <label className="mt-4 block text-sm font-bold text-on-surface">
              Notiz (optional)
              <input
                type="text"
                className="input mt-1"
                placeholder="z. B. Urlaub"
                maxLength={CALENDAR_BLOCK_MAX_NOTE_LENGTH}
                value={blockNote}
                onChange={(event) => setBlockNote(event.target.value)}
              />
            </label>
            {blockError !== null ? (
              <p
                role="alert"
                className="mt-3 rounded-xl bg-error-container p-3 text-sm text-on-error-container"
              >
                {blockError}
              </p>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-primary"
                disabled={createBlock.isPending}
                onClick={saveBlock}
              >
                {createBlock.isPending ? 'Wird gespeichert …' : 'Zeit blocken'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setBlockFormOpen(false);
                  setBlockError(null);
                }}
              >
                Abbrechen
              </button>
            </div>
          </div>
        ) : null}

        <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Kalender filtern">
          {(
            [
              { value: 'all', label: 'Alle' },
              { value: 'helper', label: 'Ich helfe' },
              { value: 'seeker', label: 'Ich suche' },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={roleFilter === option.value}
              className={roleFilter === option.value ? 'btn-primary' : 'btn-secondary'}
              onClick={() => setRoleFilter(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <p className="py-12 text-center text-on-surface-variant">Kalender wird geladen …</p>
        ) : error !== null ? (
          <p role="alert" className="rounded-xl bg-error-container p-4 text-on-error-container">
            Kalender konnte nicht geladen werden: {error.message}
          </p>
        ) : currentUserId === null ? (
          <div className="card p-10 text-center">
            <p className="text-on-surface-variant">
              Melde dich an, um deinen Betreuungskalender zu sehen.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
            <section className="card p-6" aria-label="Monatsansicht">
              <div className="mb-4 flex items-center justify-between gap-3">
                <button
                  type="button"
                  aria-label="Vorheriger Monat"
                  className="rounded-full bg-surface-container-low px-4 py-2 text-on-surface hover:bg-surface-container"
                  onClick={() => goToMonth(-1)}
                >
                  ‹
                </button>
                <h2 className="text-xl font-extrabold text-on-surface">
                  {monthTitle(cursor.year, cursor.monthIndex)}
                </h2>
                <button
                  type="button"
                  aria-label="Nächster Monat"
                  className="rounded-full bg-surface-container-low px-4 py-2 text-on-surface hover:bg-surface-container"
                  onClick={() => goToMonth(1)}
                >
                  ›
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1" aria-hidden="true">
                {CALENDAR_WEEKDAY_LABELS.map((label) => (
                  <span
                    key={label}
                    className="pb-1 text-center text-xs font-bold text-on-surface-variant"
                  >
                    {label}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {monthDays.map((day) => {
                  const events = dayEntries.get(day.key) ?? [];
                  const dayBlockItems = dayBlocks.get(day.key) ?? [];
                  const dots = [
                    ...events.map((event) => ({
                      key: `care-${event.id}`,
                      color: event.role === 'helper' ? 'bg-primary' : 'bg-secondary',
                    })),
                    ...dayBlockItems.map((block) => ({
                      key: `block-${block.id}`,
                      color: 'bg-outline',
                    })),
                  ].slice(0, 3);
                  const itemCount = events.length + dayBlockItems.length;
                  const selected = day.key === selectedKey;
                  const isToday = day.key === todayKey;
                  return (
                    <button
                      key={day.key}
                      type="button"
                      aria-pressed={selected}
                      aria-label={`${day.date.toLocaleDateString('de-DE', {
                        day: '2-digit',
                        month: 'long',
                      })}${itemCount > 0 ? `, ${itemCount} Eintrag${itemCount === 1 ? '' : 'e'}` : ''}`}
                      onClick={() => setSelectedKey(day.key)}
                      className={`flex min-h-[56px] flex-col items-center justify-center rounded-xl px-1 py-2 transition-colors ${
                        selected
                          ? 'bg-primary text-on-primary'
                          : isToday
                            ? 'bg-primary-fixed text-on-primary-fixed-variant'
                            : 'hover:bg-surface-container-low'
                      }`}
                    >
                      <span
                        className={`text-sm font-bold ${
                          selected
                            ? 'text-on-primary'
                            : day.inMonth
                              ? 'text-on-surface'
                              : 'text-on-surface-variant/50'
                        }`}
                      >
                        {day.date.getDate()}
                      </span>
                      <span className="mt-1 flex h-2 items-center gap-0.5">
                        {dots.map((dot) => (
                          <span
                            key={`${day.key}-${dot.key}`}
                            className={`h-1.5 w-1.5 rounded-full ${
                              selected ? 'bg-on-primary' : dot.color
                            }`}
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-outline-variant/40 pt-4">
                <span className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
                  <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                  Ich helfe
                </span>
                <span className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
                  <span className="h-2 w-2 rounded-full bg-secondary" aria-hidden="true" />
                  Ich suche
                </span>
                <span className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
                  <span className="h-2 w-2 rounded-full bg-outline" aria-hidden="true" />
                  Geblockt
                </span>
                <button
                  type="button"
                  className="ml-auto text-sm font-bold text-primary"
                  onClick={goToToday}
                >
                  Heute
                </button>
              </div>
            </section>

            <section aria-label="Tagesübersicht" className="space-y-4">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-xl font-extrabold text-on-surface">{selectedTitle}</h2>
                <span className="text-xs font-semibold text-on-surface-variant">
                  {dayItems.length === 0
                    ? 'Keine Termine'
                    : `${dayItems.length} Eintrag${dayItems.length === 1 ? '' : 'e'}`}
                </span>
              </div>

              {blocksQuery.isError ? (
                <p
                  role="alert"
                  className="rounded-xl bg-error-container p-3 text-sm text-on-error-container"
                >
                  Blockierte Zeiten konnten nicht geladen werden: {blocksQuery.error.message}
                </p>
              ) : null}
              {deleteBlock.isError ? (
                <p
                  role="alert"
                  className="rounded-xl bg-error-container p-3 text-sm text-on-error-container"
                >
                  Blockierung konnte nicht entfernt werden: {deleteBlock.error.message}
                </p>
              ) : null}

              {dayItems.length === 0 ? (
                <div className="card p-8 text-center">
                  <p className="text-on-surface-variant">
                    An diesem Tag ist keine Betreuung eingetragen und keine Zeit blockiert. Wähle
                    einen markierten Tag im Kalender.
                  </p>
                </div>
              ) : (
                dayItems.map((item) =>
                  item.kind === 'care' ? (
                    <EventCard key={`care-${selectedKey}-${item.entry.id}`} entry={item.entry} />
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
                  <h2 className="pt-2 text-xl font-extrabold text-on-surface">
                    Ohne festen Termin
                  </h2>
                  {undatedEntries.map((entry) => (
                    <EventCard key={entry.id} entry={entry} />
                  ))}
                </>
              ) : null}

              <div className="card p-5">
                <h2 className="text-base font-extrabold text-on-surface">
                  So funktioniert der Kalender
                </h2>
                <p className="mt-2 text-sm text-on-surface-variant">
                  Jede Betreuung, bei der du suchst oder hilfst, wird automatisch eingetragen – ohne
                  manuelle Termine. Name und Kontakt des Gegenparts erscheinen, sobald die Betreuung
                  bestätigt ist.
                </p>
                <p className="mt-2 text-sm text-on-surface-variant">
                  Über „Zeit blocken“ markierst du Zeiten, in denen du nicht verfügbar bist – zum
                  Beispiel Urlaub. Eine Begründung ist nicht nötig.
                </p>
                <p className="mt-2 text-xs text-on-surface-variant">
                  {CALENDAR_INCLUDE_CANCELLED_HINT}
                </p>
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
