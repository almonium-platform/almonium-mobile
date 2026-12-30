import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LoadingMark } from '@/components/loading-mark';
import { AvatarMark } from '@/components/avatar-mark';
import { Button } from '@/components/ui';
import { api } from '@/src/api';
import { analytics } from '@/src/analytics';
import { useAuth } from '@/src/auth-context';
import { ShareToChat } from '@/components/share-to-chat';
import { config } from '@/src/config';
import { lightImpact } from '@/src/haptics';
import { languageName } from '@/src/languages';
import { useNotice } from '@/src/notice-context';
import { createThemedStyles, fonts, titleLineHeight, shadows, useTheme } from '@/src/theme';
import { translationLine } from '@/src/translation-line';
import type { SharedWord, Sharer } from '@/src/types';

/**
 * A shared word or pack, opened from a link. Same public preview as the web, then add all or
 * pick. Signed out, the preview still reads and the add routes through sign-in.
 */
export function SharedLinkScreen({ kind, id }: { kind: 'card' | 'deck'; id: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const { firebaseUser, profile } = useAuth();
  const showNotice = useNotice();
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    analytics.track('share_link_opened', { kind });
  }, [kind, id]);
  const view = useQuery({
    queryKey: ['shared', kind, id],
    queryFn: async () => {
      if (kind === 'card') {
        const card = await api.publicSharedCard(id);
        return { status: 'ACTIVE' as const, title: null, language: card.language, words: [card.word], sharer: card.sharer as Sharer | null };
      }
      return api.publicSharedDeck(id);
    },
  });
  const viewer = useQuery({
    queryKey: ['shared-viewer', kind, id, firebaseUser?.uid],
    queryFn: () => (kind === 'card' ? api.sharedCardViewer(id) : api.sharedDeckViewer(id)),
    enabled: Boolean(firebaseUser && view.data?.status === 'ACTIVE'),
  });
  const add = useMutation({
    mutationFn: (wordIds: string[]) => (kind === 'card' ? api.addSharedCard(id) : api.addFromSharedDeck(id, wordIds)),
    onSuccess: async (result) => {
      lightImpact();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['cards'] }),
        queryClient.invalidateQueries({ queryKey: ['shared-viewer'] }),
      ]);
      showNotice({
        title: t('{count, plural, one {One word kept} other {# words kept}}', { count: result.added }),
        message: result.alreadyHeld ? t('{count} you already had.', { count: result.alreadyHeld }) : t('They join your review schedule.'),
        tone: 'success',
      });
      setPicking(false);
      setPicked(new Set());
    },
    onError: (error) => showNotice({ title: t('Could not add'), message: error instanceof Error ? error.message : t('Try again.'), tone: 'error' }),
  });

  const words = view.data?.words ?? [];
  const held = new Set(viewer.data?.heldWordIds ?? []);
  const fresh = words.filter((word) => !held.has(word.id));
  useEffect(() => setPicked(new Set(fresh.map((word) => word.id))), [viewer.data?.heldWordIds, words.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (view.isLoading) {
    return <View style={styles.center}><LoadingMark size={48} accessibilityLabel={t('Opening the link…')} /></View>;
  }
  if (view.isPaused && !view.data) {
    return <SafeAreaView style={styles.center}>
      <Text style={styles.copy}>{t('You’re offline.')}</Text>
      <Button onPress={() => router.replace('/')}>{t('Open Almonium')}</Button>
    </SafeAreaView>;
  }
  if (view.isError || !view.data || view.data.status !== 'ACTIVE') {
    return (
      <SafeAreaView style={styles.center}>
        <Ionicons name="link-outline" size={40} color={colors.primary} />
        <Text style={styles.title}>{t('This link has nothing behind it')}</Text>
        <Text style={styles.copy}>{view.data?.status === 'REVOKED' ? t('The person who shared it took it back.') : t('It may have been deleted, or never existed.')}</Text>
        <Button onPress={() => router.replace('/')}>{t('Open Almonium')}</Button>
      </SafeAreaView>
    );
  }

  const language = view.data.language ?? '';
  const sharer = view.data.sharer;
  const signedIn = Boolean(firebaseUser && profile);
  const canAdd = signedIn && viewer.data && !viewer.data.owner && fresh.length > 0;
  const noLearner = signedIn && viewer.data && !viewer.data.hasLearner;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityLabel={t('Back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10} style={styles.back}>
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </Pressable>
        <View style={styles.heading}>
          <Text style={styles.eyebrow}>{kind === 'card' ? t('A shared word · {language}', { language: languageName(language) }) : t('A shared pack · {language}', { language: languageName(language) })}</Text>
          <Text style={styles.title}>{kind === 'card' ? words[0]?.entry : view.data.title ?? t('Word pack')}</Text>
          {signedIn && <ShareToChat url={`${config.webBaseUrl}/${kind === 'card' ? 'c' : 'd'}/${id}`} />}
          {!!sharer && (
            <View style={styles.sharer}>
              <AvatarMark avatarUrl={sharer.avatarUrl} username={sharer.username} premium={sharer.premium} size={28} />
              <Text style={styles.copy}>{t('Shared by @{username}', { username: sharer.username })}</Text>
            </View>
          )}
        </View>

        <View style={styles.list}>
          {words.map((word, index) => {
            const already = held.has(word.id);
            const selected = picked.has(word.id);
            return (
              <Pressable
                key={word.id}
                disabled={!picking || already}
                onPress={() =>
                  setPicked((current) => {
                    const next = new Set(current);
                    if (next.has(word.id)) next.delete(word.id);
                    else next.add(word.id);
                    return next;
                  })
                }
                style={[styles.word, index > 0 && styles.wordDivider]}>
                <WordBody word={word} />
                {already ? (
                  <Text style={styles.held}>{t('Kept')}</Text>
                ) : picking ? (
                  <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={selected ? colors.primary : colors.border} />
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {!signedIn ? (
          <>
            <Button onPress={() => router.push('/(auth)/sign-in')}>{t('{count, plural, one {Sign in to keep it} other {Sign in to keep them}}', { count: words.length })}</Button>
            <Text style={styles.copy}>{t('Reading is free. Signing in keeps these words in your own review schedule.')}</Text>
          </>
        ) : viewer.data?.owner ? (
          <Text style={styles.copy}>{kind === 'card' ? t('This is your own word. Anyone with the link sees this page.') : t('This is your own pack. Anyone with the link sees this page.')}</Text>
        ) : noLearner ? (
          <>
            <Text style={styles.copy}>{t('You are not learning {language} yet. Add it in Settings and these words can join your shelf.', { language: languageName(language) })}</Text>
            <Button variant="secondary" onPress={() => router.push({ pathname: '/(tabs)/settings', params: { tab: 'learning' } })}>{t('Open settings')}</Button>
          </>
        ) : !canAdd ? (
          <Text style={styles.copy}>{fresh.length === 0 && words.length ? t('You already keep every word here.') : ''}</Text>
        ) : picking ? (
          <>
            <Button loading={add.isPending} disabled={!picked.size} onPress={() => add.mutate([...picked])}>
              {t('{count, plural, one {Keep # word} other {Keep # words}}', { count: picked.size })}
            </Button>
            <Pressable onPress={() => setPicking(false)} style={styles.inlineAction}><Text style={styles.link}>{t('Cancel')}</Text></Pressable>
          </>
        ) : (
          <>
            <Button loading={add.isPending} onPress={() => add.mutate(fresh.map((word) => word.id))}>
              {kind === 'card' ? t('Keep this word') : t('Add all {count}', { count: fresh.length })}
            </Button>
            {kind === 'deck' && fresh.length > 1 && (
              <Pressable onPress={() => setPicking(true)} style={styles.inlineAction}><Text style={styles.link}>{t('Pick which ones')}</Text></Pressable>
            )}
          </>
        )}
        <Pressable onPress={() => void Linking.openURL(`${config.webBaseUrl}/${kind === 'card' ? 'c' : 'd'}/${encodeURIComponent(id)}`)} style={styles.inlineAction}>
          <Text style={styles.metaLink}>{t('Open on the web')}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function WordBody({ word }: { word: SharedWord }) {
  const styles = useStyles();
  return (
    <View style={styles.wordCopy}>
      <View style={styles.wordLine}>
        <Text style={styles.entry}>{word.entry}</Text>
        {!!word.partOfSpeech && <Text style={styles.meta}>{word.partOfSpeech.toLowerCase()}</Text>}
      </View>
      <Text style={styles.translation}>{translationLine(word.translations)}</Text>
      {!!word.sourceContext && <Text style={styles.context}>„{word.sourceContext}“</Text>}
    </View>
  );
}

const useStyles = createThemedStyles((colors, isDark) => ({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 16, paddingBottom: 40, gap: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32, backgroundColor: colors.canvas },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
  heading: { gap: 8 },
  eyebrow: { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 26, lineHeight: titleLineHeight(26), fontWeight: '600' },
  sharer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  copy: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  list: { borderRadius: 16, paddingHorizontal: 16, backgroundColor: colors.surface, ...(isDark ? { borderWidth: 1, borderColor: colors.line } : shadows.card) },
  word: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  wordDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  wordCopy: { flex: 1, gap: 3 },
  wordLine: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  entry: { color: colors.primaryDark, fontFamily: fonts.serif, fontSize: 19 },
  meta: { color: colors.metadata, fontSize: 11 },
  translation: { color: colors.ink, fontSize: 14, lineHeight: 20, textAlign: 'left' },
  context: { color: colors.muted, fontFamily: fonts.serifRegular, fontSize: 13, lineHeight: 19, fontStyle: 'italic' },
  held: { color: colors.success, fontSize: 12, fontWeight: '600' },
  inlineAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  link: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  metaLink: { color: colors.metadata, fontSize: 13 },
}));
