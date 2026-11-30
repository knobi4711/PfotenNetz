import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { File } from 'expo-file-system';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  useBooking,
  useBlockStatus,
  useBookingMessages,
  useCurrentUser,
  useSendBookingMessage,
  useUploadBookingMessageImage,
  useUploadBookingMessageVoice,
  type MessageWithMedia,
} from '@pfotennetz/supabase';
import { formatDate } from '@pfotennetz/shared';
import { BlockUserButton } from '../../components/block-user-button';
import { ErrorBox, LoadingView, appFonts, usePalette } from '../../components/ui';
import { QUICK_REPLIES } from '../../lib/chat';
import { useBottomInset } from '../../lib/use-bottom-inset';

function MessageBubble({ message, own }: { message: MessageWithMedia; own: boolean }) {
  const c = usePalette();
  const time = formatDate(message.created_at, { hour: '2-digit', minute: '2-digit' });
  return (
    <View style={[styles.messageRow, own ? styles.messageRowOwn : styles.messageRowOther]}>
      <View
        style={[
          styles.bubble,
          {
            backgroundColor: own ? c.primary : c.surfaceContainerLowest,
            borderColor: own ? c.primary : c.outlineVariant,
          },
        ]}
      >
        {message.type === 'image' && message.mediaUrl ? (
          <Image
            accessibilityLabel={`Bildnachricht${own ? ' von dir' : ''}, gesendet um ${time} Uhr`}
            source={{ uri: message.mediaUrl }}
            style={styles.messageImage}
            resizeMode="cover"
          />
        ) : message.type === 'voice' && message.mediaUrl ? (
          <VoiceMessage url={message.mediaUrl} own={own} />
        ) : (
          <Text style={[styles.messageText, { color: own ? c.onPrimary : c.onSurface }]}>
            {message.content ?? ''}
          </Text>
        )}
        <Text style={[styles.messageTime, { color: own ? c.primaryFixed : c.onSurfaceVariant }]}>
          {time}
        </Text>
      </View>
    </View>
  );
}

function VoiceMessage({ url, own }: { url: string; own: boolean }) {
  const c = usePalette();
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        status.playing ? 'Sprachnachricht pausieren' : 'Sprachnachricht abspielen'
      }
      onPress={() => (status.playing ? player.pause() : player.play())}
      style={styles.voiceMessage}
    >
      <MaterialCommunityIcons
        name={status.playing ? 'pause' : 'play'}
        size={24}
        color={own ? c.onPrimary : c.primary}
      />
      <Text style={[styles.messageText, { color: own ? c.onPrimary : c.onSurface }]}>
        Sprachnachricht
      </Text>
    </Pressable>
  );
}

export default function ChatScreen() {
  const c = usePalette();
  const bottomInset = useBottomInset();
  const params = useLocalSearchParams<{ bookingId?: string | string[] }>();
  const rawBookingId = params.bookingId;
  const bookingId = Array.isArray(rawBookingId) ? rawBookingId[0] : rawBookingId;
  const bookingQuery = useBooking(bookingId);
  const messagesQuery = useBookingMessages(bookingId);
  const userQuery = useCurrentUser();
  const sendMessage = useSendBookingMessage();
  const uploadImage = useUploadBookingMessageImage();
  const uploadVoice = useUploadBookingMessageVoice();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);
  const [draft, setDraft] = useState('');

  const booking = bookingQuery.data ?? null;
  const messages = messagesQuery.data ?? [];

  // T-03: neue fremde Nachrichten ansagen; die erste Ladung bleibt stumm.
  const announcedMessages = useRef<Set<string> | null>(null);
  useEffect(() => {
    const list = messagesQuery.data;
    if (list === undefined) return;
    if (announcedMessages.current === null) {
      announcedMessages.current = new Set(list.map((message) => message.id));
      return;
    }
    const announced = announcedMessages.current;
    const fresh = list.filter((message) => !announced.has(message.id));
    for (const message of fresh) announced.add(message.id);
    const latest = fresh.filter((message) => message.sender_id !== userQuery.data?.id).pop();
    if (latest === undefined) return;
    const label =
      latest.type === 'image'
        ? 'Neue Bildnachricht'
        : latest.type === 'voice'
          ? 'Neue Sprachnachricht'
          : `Neue Nachricht: ${latest.content ?? ''}`;
    AccessibilityInfo.announceForAccessibility(label);
  }, [messagesQuery.data, userQuery.data?.id]);

  const otherPerson = useMemo(() => {
    if (booking === null || userQuery.data?.id === undefined) return null;
    return booking.seeker_id === userQuery.data.id ? booking.helperProfile : booking.seekerProfile;
  }, [booking, userQuery.data?.id]);

  const otherUserId =
    booking === null || userQuery.data?.id === undefined
      ? null
      : booking.seeker_id === userQuery.data.id
        ? booking.helper_id
        : booking.seeker_id;
  const blockStatus = useBlockStatus(otherUserId ?? undefined);
  const isBlocked = blockStatus.data === true;

  const send = () => {
    if (bookingId === undefined || draft.trim() === '' || sendMessage.isPending) return;
    const content = draft;
    setDraft('');
    sendMessage.mutate({ bookingId, content }, { onError: () => setDraft(content) });
  };

  const chooseImage = async () => {
    if (!bookingId) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.85,
    });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    uploadImage.mutate({
      bookingId,
      fileData: await new File(asset.uri).arrayBuffer(),
      contentType: asset.mimeType ?? 'image/jpeg',
    });
  };

  const toggleRecording = async () => {
    if (!bookingId || uploadVoice.isPending) return;
    if (recorderState.isRecording) {
      await recorder.stop();
      if (recorder.uri) {
        uploadVoice.mutate({
          bookingId,
          fileData: await new File(recorder.uri).arrayBuffer(),
          contentType: 'audio/mp4',
        });
      }
      return;
    }
    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted) return;
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.surface }]} edges={['top']}>
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
        style={styles.container}
      >
        <View style={[styles.header, { borderBottomColor: c.outlineVariant }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Chat schließen"
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <MaterialCommunityIcons name="arrow-left" size={24} color={c.onSurface} />
          </Pressable>
          <View
            accessible={false}
            importantForAccessibility="no"
            style={[styles.personAvatar, { backgroundColor: c.secondaryContainer }]}
          >
            <MaterialCommunityIcons name="paw" size={22} color={c.secondary} />
          </View>
          <View style={styles.headerText}>
            <Text accessibilityRole="header" style={[styles.headerTitle, { color: c.onSurface }]}>
              {otherPerson?.display_name ?? 'Nachrichtenaustausch'}
            </Text>
            <Text style={[styles.headerSubtitle, { color: c.onSurfaceVariant }]}>
              {booking?.pet?.name ? `Betreuung für ${booking.pet.name}` : 'PfotenNetz Chat'}
            </Text>
          </View>
          <BlockUserButton
            variant="icon"
            userId={otherUserId}
            displayName={otherPerson?.display_name}
          />
        </View>

        {bookingId === undefined || bookingQuery.isError || messagesQuery.isError ? (
          <ErrorBox
            message={
              bookingQuery.error?.message ??
              messagesQuery.error?.message ??
              'Chat konnte nicht geladen werden.'
            }
          />
        ) : bookingQuery.isPending || messagesQuery.isPending || userQuery.isPending ? (
          <LoadingView label="Chat wird geladen …" />
        ) : (
          <FlatList
            contentContainerStyle={styles.messages}
            data={messages}
            keyExtractor={(message) => message.id}
            renderItem={({ item }) => (
              <MessageBubble message={item} own={item.sender_id === userQuery.data?.id} />
            )}
            showsVerticalScrollIndicator={false}
          />
        )}

        {sendMessage.isError ? <ErrorBox message={sendMessage.error.message} /> : null}
        {uploadImage.isError ? <ErrorBox message={uploadImage.error.message} /> : null}
        {uploadVoice.isError ? <ErrorBox message={uploadVoice.error.message} /> : null}
        {isBlocked ? (
          <View
            style={[
              styles.blockedNotice,
              { borderTopColor: c.outlineVariant, paddingBottom: 14 + bottomInset },
            ]}
          >
            <Text style={[styles.blockedText, { color: c.onSurfaceVariant }]}>
              Du hast diese Person blockiert. Nachrichten und neue Betreuungen sind nicht mehr
              möglich.
            </Text>
            <BlockUserButton userId={otherUserId} displayName={otherPerson?.display_name} />
          </View>
        ) : (
          <>
            <View style={styles.quickReplies}>
              {QUICK_REPLIES.map((reply) => (
                <Pressable
                  key={reply}
                  accessibilityRole="button"
                  accessibilityLabel={`Schnellantwort ${reply}`}
                  onPress={() => setDraft(reply)}
                  style={[
                    styles.quickReply,
                    { borderColor: c.outlineVariant, backgroundColor: c.surfaceContainerLow },
                  ]}
                >
                  <Text style={[styles.quickReplyText, { color: c.onSurface }]}>{reply}</Text>
                </Pressable>
              ))}
            </View>
            <View
              style={[
                styles.composer,
                {
                  backgroundColor: c.surfaceContainerLowest,
                  borderTopColor: c.outlineVariant,
                  paddingBottom: 10 + bottomInset,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Anhang hinzufügen"
                disabled={uploadImage.isPending}
                onPress={() => void chooseImage()}
                style={styles.composerIcon}
              >
                <MaterialCommunityIcons name="plus-circle-outline" size={27} color={c.primary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  recorderState.isRecording
                    ? 'Sprachnachricht beenden'
                    : 'Sprachnachricht aufnehmen'
                }
                disabled={uploadVoice.isPending}
                onPress={() => void toggleRecording()}
                style={styles.composerIcon}
              >
                <MaterialCommunityIcons
                  name={recorderState.isRecording ? 'stop-circle-outline' : 'microphone-outline'}
                  size={27}
                  color={recorderState.isRecording ? c.error : c.primary}
                />
              </Pressable>
              <TextInput
                accessibilityLabel="Nachricht"
                editable={!sendMessage.isPending}
                multiline
                onChangeText={setDraft}
                onSubmitEditing={send}
                placeholder="Nachricht schreiben …"
                placeholderTextColor={c.placeholder}
                style={[
                  styles.input,
                  { backgroundColor: c.surfaceContainerLow, color: c.onSurface },
                ]}
                value={draft}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Nachricht senden"
                disabled={draft.trim() === '' || sendMessage.isPending}
                onPress={send}
                style={[
                  styles.sendButton,
                  { backgroundColor: c.primary, opacity: draft.trim() === '' ? 0.45 : 1 },
                ]}
              >
                <MaterialCommunityIcons name="send" size={19} color={c.onPrimary} />
              </Pressable>
            </View>
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  backButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  personAvatar: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1 },
  headerTitle: { fontFamily: appFonts.bold, fontSize: 16, lineHeight: 22 },
  headerSubtitle: { fontFamily: appFonts.regular, fontSize: 11, lineHeight: 16, marginTop: 1 },
  messages: { padding: 16, gap: 10, flexGrow: 1, justifyContent: 'flex-end' },
  messageRow: { flexDirection: 'row', width: '100%' },
  messageRowOwn: { justifyContent: 'flex-end' },
  messageRowOther: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '82%',
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  messageText: { fontFamily: appFonts.regular, fontSize: 14, lineHeight: 21 },
  messageImage: { width: 220, height: 165, borderRadius: 12 },
  voiceMessage: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 170 },
  messageTime: {
    fontFamily: appFonts.regular,
    fontSize: 10,
    lineHeight: 14,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  composerIcon: { width: 38, height: 44, alignItems: 'center', justifyContent: 'center' },
  quickReplies: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingBottom: 6 },
  quickReply: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 7 },
  quickReplyText: { fontFamily: appFonts.semibold, fontSize: 11 },
  input: {
    flex: 1,
    maxHeight: 100,
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 11,
    paddingBottom: 10,
    fontFamily: appFonts.regular,
    fontSize: 14,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockedNotice: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 4,
  },
  blockedText: { fontFamily: appFonts.regular, fontSize: 13, lineHeight: 19 },
});
