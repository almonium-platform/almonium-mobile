import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChatAvatar } from '@/components/chat-avatar';
import { ChatQuiz } from '@/components/chat-quiz';
import { ChatPreview } from '@/components/chat-embed';
import { Button } from '@/components/ui';
import { analytics } from '@/src/analytics';
import { api } from '@/src/api';
import { privateChannelId } from '@/src/chat';
import { useChat } from '@/src/chat-client';
import { chatEmbed, quizLink, type QuizLink, type QuizQuestion } from '@/src/chat-embed';
import { recentChats, recipients, sendShare, shareText, type Recipient } from '@/src/chat-share';
import { config } from '@/src/config';
import { useNotice } from '@/src/notice-context';
import { createThemedStyles, fonts, titleLineHeight, useTheme } from '@/src/theme';

export default function ChatShareSheet({ url, onClose }: { url: string; onClose(): void }) {
  const { t } = useTranslation();
  const { client, userId, status } = useChat();
  const { colors } = useTheme();
  const styles = useStyles();
  const showNotice = useNotice();
  const link = chatEmbed(url, config.webBaseUrl);
  const [search, setSearch] = useState('');
  const [caption, setCaption] = useState('');
  const [selected, setSelected] = useState<string>();
  const [sending, setSending] = useState(false);
  const [quiz, setQuiz] = useState<{ link: QuizLink; question: QuizQuestion }>();
  const [preparing, setPreparing] = useState(false);
  const busy = useRef(false);
  const [note, setNote] = useState('');
  const chats = useQuery({
    queryKey: ['share-chats', userId],
    enabled: !!client && !!userId,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      if (!client || !userId || client.userID !== userId) throw new Error('No chat connection');
      const [friends, recent] = await Promise.all([api.friends(), recentChats(client, userId).catch(() => [])]);
      return recipients(userId, t('Saved Messages'), friends, recent, privateChannelId);
    },
  });
  const recipient = chats.data?.find(row => row.id === selected);
  const term = search.trim().replace(/^@/, '').toLowerCase();
  const visible = chats.data?.filter(row => row.name.toLowerCase().includes(term)) ?? [];

  async function toggleQuiz() {
    if (busy.current || preparing || link?.kind !== 'card') return;
    setNote('');
    if (quiz) {
      setQuiz(undefined);
      return;
    }
    const round = quizLink(link);
    setPreparing(true);
    try {
      const question = await api.publicCardQuiz(round.id, round.round);
      if (question) setQuiz({ link: round, question });
      else setNote(t('There aren’t enough choices for this card. Try another word.'));
    } catch {
      setNote(t('Could not load the quiz. Try again.'));
    } finally {
      setPreparing(false);
    }
  }

  async function send(row: Recipient) {
    if (!client || !userId || preparing || busy.current) return;
    if (/https?:\/\//i.test(caption)) {
      setNote(t('Remove the extra link to keep the preview.'));
      return;
    }
    busy.current = true;
    setSending(true);
    const failed = await sendShare(client, userId, [row], shareText(caption, quiz?.link.url ?? url));
    busy.current = false;
    setSending(false);
    if (failed.length) {
      setNote(t('Could not send. Try again.'));
      return;
    }
    if (link) analytics.track('share_link_created', { kind: quiz?.link.kind ?? link.kind, method: 'chat' });
    onClose();
    showNotice({
      title: t('Sent to {name}', { name: row.name }),
      action: {
        label: t('Open chat'),
        onPress: () => router.push({ pathname: '/chat/[type]/[id]', params: { type: row.type, id: row.id, title: row.name } }),
      },
    });
  }

  async function outside(copy: boolean) {
    try {
      if (copy) {
        await Clipboard.setStringAsync(url);
        setNote(t('Link copied'));
        if (link) analytics.track('share_link_created', { kind: link.kind, method: 'copied' });
      } else {
        const { action } = await Share.share({ message: shareText(caption, url) });
        if (link && action === Share.sharedAction) analytics.track('share_link_created', { kind: link.kind, method: 'sent' });
      }
    } catch {
      setNote(t('Could not share the link.'));
    }
  }

  return (
    <Modal transparent animationType="slide" onRequestClose={() => { if (!busy.current) onClose(); }}>
      <KeyboardAvoidingView style={styles.scrim} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>{t('Share to chat')}</Text>
            {!sending && <Pressable accessibilityRole="button" onPress={onClose} style={styles.action}><Text style={styles.label}>{t('Close')}</Text></Pressable>}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            {link && <View style={styles.preview}>
              {quiz ? <ChatQuiz link={quiz.link} preview={quiz.question} /> : <ChatPreview link={link} />}
            </View>}
            {link?.kind === 'card' && (
              <Button variant="secondary" loading={preparing} disabled={sending} onPress={() => void toggleQuiz()}>
                {quiz ? t('Share card instead') : t('Quiz a friend')}
              </Button>
            )}
            {link?.kind === 'card' && <Text style={styles.note}>{t('The card shows the owner’s username, avatar and examples.')}</Text>}
            <TextInput value={search} onChangeText={setSearch} placeholder={t('Search friends')} accessibilityLabel={t('Search friends')}
              autoCapitalize="none" style={styles.field} placeholderTextColor={colors.muted} />
            {status === 'connecting' || chats.isLoading ? <Text style={styles.note}>{t('Loading chats…')}</Text>
              : !client || chats.isPaused ? <Text style={styles.note}>{t('Chat is unavailable.')}</Text>
              : chats.isError ? <Button variant="secondary" onPress={() => void chats.refetch()}>{t('Retry')}</Button>
              : visible.length === 0 ? <Text style={styles.note}>{t('No matching friends')}</Text>
              : (
                <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={styles.list}>
                  {visible.map(row => (
                    <Pressable key={row.id} accessibilityRole="button" accessibilityState={{ selected: selected === row.id }}
                      onPress={() => { if (!busy.current) { setSelected(row.id); setNote(''); } }}
                      style={({ pressed }) => [styles.row, (pressed || selected === row.id) && styles.chosen]}>
                      <ChatAvatar type={row.type} image={row.friend?.avatarUrl ?? undefined} name={row.name} size={34} />
                      <Text numberOfLines={1} style={styles.name}>{row.name}</Text>
                      {selected === row.id && <Text style={styles.label}>✓</Text>}
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            <TextInput value={caption} onChangeText={setCaption} maxLength={500} editable={!sending} placeholder={t('Add a caption (optional)')}
              accessibilityLabel={t('Caption')} style={styles.field} placeholderTextColor={colors.muted} />
            {!!note && <Text accessibilityLiveRegion="polite" style={styles.note}>{note}</Text>}
            {recipient ? <Button loading={sending} disabled={preparing} onPress={() => void send(recipient)}>{t('Send to {name}', { name: recipient.name })}</Button>
              : !!chats.data && <Text style={styles.note}>{t('Choose a chat to send to.')}</Text>}
            {!sending && !quiz && !preparing && (
              <View style={styles.footer}>
                <Pressable accessibilityRole="button" onPress={() => void outside(true)} style={styles.action}><Text style={styles.label}>{t('Copy link')}</Text></Pressable>
                <Pressable accessibilityRole="button" onPress={() => void outside(false)} style={styles.action}><Text style={styles.label}>{t('Share externally')}</Text></Pressable>
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = createThemedStyles(colors => ({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: { backgroundColor: colors.surface, maxHeight: '92%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 20, lineHeight: titleLineHeight(20) },
  body: { gap: 10, paddingBottom: 10 },
  preview: { alignItems: 'center' },
  field: { borderRadius: 24, borderColor: colors.border, borderWidth: 1, minHeight: 46, paddingHorizontal: 16, fontSize: 15, color: colors.ink },
  list: { maxHeight: 192 },
  row: { flexDirection: 'row', gap: 10, paddingHorizontal: 8, minHeight: 48, alignItems: 'center', borderRadius: 24 },
  chosen: { backgroundColor: colors.accentSoft },
  name: { color: colors.ink, fontSize: 15, flex: 1 },
  note: { textAlign: 'center', color: colors.muted, fontSize: 13 },
  label: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 15 },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: 20 },
  action: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
}));
