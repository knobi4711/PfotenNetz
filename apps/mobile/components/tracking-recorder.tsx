import { useCallback, useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { Linking, Platform, Pressable, StyleSheet, Text, View, AppState } from 'react-native';
import {
  fetchActiveTrackingSessions,
  getSupabaseClient,
  insertTrackingPointRows,
  recordConsent,
  useCreateTrackingSession,
  useFinishTrackingSession,
} from '@pfotennetz/supabase';
import { LEGAL_VERSION } from '@pfotennetz/shared';
import { ActionButton, Card, EmptyText, ErrorBox, SectionTitle, appFonts, usePalette } from './ui';
import { BackgroundLocationDisclosure } from './background-location-disclosure';
import { distanceMeters } from '../lib/tracking';
import { startTrackingGeofence, stopTrackingGeofence } from '../lib/geofence';
import { startBackgroundTracking, stopBackgroundTracking } from '../lib/tracking-background';
import { appendTrackingQueue, type QueuedTrackingPoint } from '../lib/tracking-queue';
import { flushTrackingQueue, queuedTrackingPoint } from '../lib/tracking-upload';

export function TrackingRecorder({
  bookingId,
  radius = 1000,
}: {
  bookingId: string;
  radius?: number;
}) {
  const c = usePalette();
  const create = useCreateTrackingSession();
  const finish = useFinishTrackingSession();
  const subscription = useRef<Location.LocationSubscription | null>(null);
  const previous = useRef<Location.LocationObjectCoords | null>(null);
  const distance = useRef(0);
  const startedAt = useRef<number | null>(null);
  const backgroundEnabled = useRef(false);
  const pending = useRef<QueuedTrackingPoint[]>([]);
  const uploadInFlight = useRef<Promise<void> | null>(null);
  const disclosureAnswer = useRef<((accepted: boolean) => void) | null>(null);
  const pendingBackground = useRef<{
    sessionId: string;
    center: { latitude: number; longitude: number };
  } | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [displayedDistanceMeters, setDisplayedDistanceMeters] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; settings?: boolean } | null>(null);
  const [disclosureVisible, setDisclosureVisible] = useState(false);
  const [operationPending, setOperationPending] = useState(false);

  useEffect(
    () => () => {
      subscription.current?.remove();
      // Never leave the start flow hanging when the screen is closed while the
      // disclosure is open.
      disclosureAnswer.current?.(false);
      disclosureAnswer.current = null;
      // Keep not yet uploaded points for the next start instead of dropping them.
      if (pending.current.length > 0) {
        const batch = pending.current;
        pending.current = [];
        void appendTrackingQueue(batch);
      }
    },
    []
  );

  /**
   * Google Play requires a prominent in-app disclosure before the background
   * location permission is requested. Resolves with the user's decision.
   */
  const requestBackgroundDisclosure = (): Promise<boolean> =>
    new Promise((resolve) => {
      disclosureAnswer.current = resolve;
      setDisclosureVisible(true);
    });

  const answerBackgroundDisclosure = (accepted: boolean) => {
    setDisclosureVisible(false);
    const resolve = disclosureAnswer.current;
    disclosureAnswer.current = null;
    if (accepted) {
      // Ohne gespeicherte Einwilligung ist die Zustimmung nach einem Neustart
      // nicht mehr belegbar (Art. 7 Abs. 1 DSGVO).
      void recordConsent(getSupabaseClient(), {
        kind: 'background_location',
        documentVersion: LEGAL_VERSION,
        source: 'app',
      }).catch(() => undefined);
    }
    resolve?.(accepted);
  };

  const activateBackground = useCallback(
    async (
      activeSessionId: string,
      center: { latitude: number; longitude: number }
    ): Promise<void> => {
      try {
        await startBackgroundTracking(activeSessionId);
        backgroundEnabled.current = true;
      } catch {
        backgroundEnabled.current = false;
        setNotice({
          message:
            'Hintergrund-Tracking ist nicht freigegeben. Die Position wird nur bei geöffneter App übertragen. In den Systemeinstellungen kannst du „Immer erlauben“ wählen.',
          settings: true,
        });
        return;
      }
      try {
        await startTrackingGeofence(bookingId, center, radius);
      } catch {
        setError(
          'Sicherheitszone konnte nicht aktiviert werden; Vordergrund-Tracking läuft weiter.'
        );
      }
    },
    [bookingId, radius]
  );

  // Android 11+ never shows a runtime dialog for background location, so the
  // start is interrupted by a trip to the system settings. Continue it when the
  // user comes back with the permission granted.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const pending = pendingBackground.current;
      if (pending === null) return;
      void (async () => {
        const { granted } = await Location.getBackgroundPermissionsAsync();
        if (!granted) return;
        pendingBackground.current = null;
        setNotice(null);
        await activateBackground(pending.sessionId, pending.center);
      })();
    });
    return () => subscription.remove();
  }, [activateBackground]);

  /**
   * The background task normally uploads every point. Without the "always"
   * location permission it never runs, so the foreground watcher has to send
   * the positions itself – otherwise the provider would never see the helper.
   */
  const uploadPending = async (): Promise<void> => {
    if (uploadInFlight.current !== null) {
      await uploadInFlight.current;
      if (pending.current.length > 0) await uploadPending();
      return;
    }
    if (pending.current.length === 0) return;

    const batch = pending.current;
    pending.current = [];
    const upload = (async () => {
      try {
        await insertTrackingPointRows(getSupabaseClient(), batch);
      } catch {
        await appendTrackingQueue(batch);
      }
    })();
    uploadInFlight.current = upload;
    try {
      await upload;
    } finally {
      uploadInFlight.current = null;
    }
  };

  const start = async () => {
    if (operationPending || sessionId !== null) return;
    setOperationPending(true);
    setError(null);
    setNotice(null);
    try {
      // Play requires the prominent disclosure before any location permission of
      // this flow is requested ("Allow all the time" for background tracking).
      let backgroundAllowed = true;
      if (Platform.OS !== 'web') {
        backgroundAllowed = (await Location.getBackgroundPermissionsAsync()).granted;
        if (!backgroundAllowed) {
          backgroundAllowed = await requestBackgroundDisclosure();
          if (!backgroundAllowed) {
            setNotice({
              message:
                'Ohne Hintergrundstandort überträgt PfotenNetz die Position nur, solange die App geöffnet ist.',
            });
          }
        }
      }

      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== Location.PermissionStatus.GRANTED) {
        setError('Standortfreigabe wird für das Live-Tracking benötigt.');
        return;
      }

      // Reuse a session that is still open (app restart, screen reopened):
      // creating a second one would leave the first one running forever.
      const client = getSupabaseClient();
      const openSessions = await fetchActiveTrackingSessions(client);
      const open = openSessions.find((item) => item.booking_id === bookingId);
      const session = open ?? (await create.mutateAsync(bookingId));
      setSessionId(session.id);
      startedAt.current = Date.now();
      if (open !== undefined) {
        // Keep the distance the server already recorded for this session.
        distance.current = open.total_distance_meters;
        setDisplayedDistanceMeters(open.total_distance_meters);
      }
      await flushTrackingQueue(session.id);

      const initial = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      previous.current = initial.coords;
      if (Platform.OS !== 'web' && backgroundAllowed) {
        const backgroundGranted = (await Location.getBackgroundPermissionsAsync()).granted;
        if (!backgroundGranted && Platform.OS === 'android') {
          // Android 11+ silently denies ACCESS_BACKGROUND_LOCATION; the user has
          // to allow "All the time" in the app settings.
          pendingBackground.current = { sessionId: session.id, center: initial.coords };
          setNotice({
            message:
              'Damit das Tracking auch bei geschlossener App läuft, erlaube den Standort in den Einstellungen unter „Berechtigungen → Standort“ mit „Immer erlauben“. Danach startet das Hintergrund-Tracking automatisch.',
            settings: true,
          });
          await Linking.openSettings().catch(() => undefined);
        } else {
          await activateBackground(session.id, initial.coords);
        }
      }
      subscription.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, distanceInterval: 10, timeInterval: 10000 },
        (location) => {
          if (previous.current) {
            distance.current += distanceMeters(previous.current, location.coords);
            setDisplayedDistanceMeters(distance.current);
          }
          previous.current = location.coords;
          if (backgroundEnabled.current) return;
          pending.current.push(queuedTrackingPoint(location, session.id));
          void uploadPending();
        }
      );
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : 'Live-Tracking konnte nicht gestartet werden.'
      );
    } finally {
      setOperationPending(false);
    }
  };

  const stop = async () => {
    if (!sessionId || operationPending) return;
    setOperationPending(true);
    pendingBackground.current = null;
    subscription.current?.remove();
    subscription.current = null;
    try {
      await uploadPending();
      await flushTrackingQueue(sessionId);
      await stopBackgroundTracking().catch(() => undefined);
      await stopTrackingGeofence().catch(() => undefined);
      await finish.mutateAsync({
        sessionId,
        distanceMeters: distance.current,
        durationSeconds: Math.max(0, (Date.now() - (startedAt.current ?? Date.now())) / 1000),
      });
      backgroundEnabled.current = false;
      setSessionId(null);
      previous.current = null;
      distance.current = 0;
      setDisplayedDistanceMeters(0);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : 'Live-Tracking konnte nicht beendet werden.'
      );
    } finally {
      setOperationPending(false);
    }
  };

  return (
    <>
      <Card>
        <SectionTitle>Live-GPS-Tracking</SectionTitle>
        {sessionId ? (
          <EmptyText>
            Standort wird alle 10 Sekunden oder nach 10 Metern sicher übertragen. Gelaufen:{' '}
            {(displayedDistanceMeters / 1000).toFixed(2)} km
          </EmptyText>
        ) : (
          <EmptyText>Starte die GPS-Aufzeichnung für diese Betreuung erst vor Ort.</EmptyText>
        )}
        {error ? <ErrorBox message={error} /> : null}
        {notice ? (
          <View
            style={[
              styles.notice,
              { backgroundColor: c.surfaceContainerLow, borderColor: c.outlineVariant },
            ]}
          >
            <Text style={[styles.noticeText, { color: c.onSurfaceVariant }]}>{notice.message}</Text>
            {notice.settings === true ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Systemeinstellungen öffnen"
                onPress={() => void Linking.openSettings()}
                style={styles.noticeActionWrap}
              >
                <Text style={[styles.noticeAction, { color: c.primary }]}>
                  Einstellungen öffnen
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <ActionButton
          title={sessionId ? 'Tracking beenden' : 'Live-Tracking starten'}
          variant={sessionId ? 'secondary' : 'primary'}
          pending={operationPending || create.isPending || finish.isPending}
          onPress={() => void (sessionId ? stop() : start())}
        />
      </Card>
      <BackgroundLocationDisclosure
        visible={disclosureVisible}
        onAccept={() => answerBackgroundDisclosure(true)}
        onDecline={() => answerBackgroundDisclosure(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  notice: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    gap: 8,
  },
  noticeText: {
    fontFamily: appFonts.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  noticeActionWrap: { alignSelf: 'flex-start' },
  noticeAction: {
    fontFamily: appFonts.semibold,
    fontSize: 13,
  },
});
