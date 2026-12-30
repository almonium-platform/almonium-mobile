import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { LoadingMark } from '@/components/loading-mark';
import { Almo } from '@/components/almo';
import { AppHeader } from '@/components/app-header';
import { BookCover } from '@/components/book-cover';
import { Harness } from '@/components/harness';
import { Button, SectionLabel } from '@/components/ui';
import { api } from '@/src/api';
import { sampleLabel } from '@/src/book-sample';
import { useAuth } from '@/src/auth-context';
import { useCrest } from '@/src/crest-context';
import { freeSavedItemLimit } from '@/src/limits';
import { shortTitle } from '@/src/shelf';
import { createThemedStyles, fonts, titleLineHeight, shadows, useTheme } from '@/src/theme';
import { rhythmFor, useRhythm } from '@/src/use-rhythm';

/**
 * Home 3a: the book is the only card, because only the book is something you pick up. What is due, the words
 * kept and the record lie on the ground, parted by hairlines, each as short as it can be said.
 */
export default function HomeScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const { firebaseUser, profile } = useAuth();
  const { crestFor } = useCrest();
  const activeLanguages = useMemo(
    () => profile?.learners.filter((learner) => learner.active).map((learner) => learner.language) ?? [],
    [profile?.learners],
  );
  const [language, setLanguage] = useState(activeLanguages[0] ?? '');

  useEffect(() => {
    if ((!language || !activeLanguages.includes(language)) && activeLanguages[0]) {
      setLanguage(activeLanguages[0]);
    }
  }, [activeLanguages, language]);

  const shelf = useQuery({
    queryKey: ['bookshelf', firebaseUser?.uid, language],
    queryFn: () => api.bookshelf(language),
    enabled: Boolean(firebaseUser && language),
  });
  const cards = useQuery({
    queryKey: ['cards', firebaseUser?.uid, language],
    queryFn: () => api.cards(language),
    enabled: Boolean(firebaseUser && language),
  });
  const review = useQuery({
    queryKey: ['review-summary', firebaseUser?.uid, language],
    queryFn: () => api.reviewSummary(language),
    enabled: Boolean(firebaseUser && language),
  });
  const rhythm = useRhythm();
  const languageRhythm = rhythmFor(rhythm.data, language);
  const weekAgo = useMemo(() => Date.now() - 7 * 86_400_000, []);
  const recentCards = useMemo(
    () =>
      [...(cards.data ?? [])]
        .sort((first, second) => (second.createdAt ?? '').localeCompare(first.createdAt ?? ''))
        .slice(0, 3),
    [cards.data],
  );
  const keptThisWeek = useMemo(
    () => (cards.data ?? []).filter((card) => card.createdAt && new Date(card.createdAt).getTime() >= weekAgo).length,
    [cards.data, weekAgo],
  );
  const due = review.data?.dueCount ?? 0;
  const continueBook = shelf.data?.continueReading[0];
  const hasActivity = Boolean(continueBook || cards.data?.length);
  const loading = shelf.isLoading || cards.isLoading || review.isLoading;
  const refreshing = shelf.isRefetching || cards.isRefetching || review.isRefetching;
  const crest = crestFor(language);
  const savedCount = cards.data?.length ?? 0;

  async function refresh() {
    await Promise.all([shelf.refetch(), cards.refetch(), review.refetch(), rhythm.refetch()]);
  }

  if (!language) {
    return (
      <View style={styles.center}>
        <Text style={styles.sectionTitle}>{t('Choose a learning language')}</Text>
        <Text style={styles.copy}>{t('Add or activate a target language in Settings to build your home.')}</Text>
        <Button onPress={() => router.push({ pathname: '/(tabs)/settings', params: { tab: 'learning' } })}>{t('Open settings')}</Button>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <AppHeader language={language} onLanguageChange={activeLanguages.length > 1 ? setLanguage : undefined} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}>
        <Pressable accessibilityRole="link" style={({pressed}) => [styles.inlineAction, {minHeight: 44}, pressed && styles.pressed]}
          onPress={() => router.push({pathname: '/daily-read', params: {language}})}>
          <Text style={styles.link}>{t('Your daily read')}</Text>
        </Pressable>
        <Pressable accessibilityRole="link" style={({pressed}) => [styles.inlineAction, {minHeight: 44}, pressed && styles.pressed]}
          onPress={() => router.push({pathname: "/fluency", params: {language}})}>
          <Text style={styles.link}>{t("Fluency trainer")}</Text>
        </Pressable>
        {(shelf.isPaused || cards.isPaused || review.isPaused) && <Text style={styles.copy}>{t('You’re offline.')}</Text>}
        {loading ? (
          <View style={styles.loading}><LoadingMark size={48} /></View>
        ) : !hasActivity && ((shelf.isPaused && !shelf.data) || (cards.isPaused && !cards.data)) ? (
          <Button onPress={() => router.push('/(tabs)/books')}>{t('Open the library')}</Button>
        ) : !hasActivity ? (
          <View style={styles.card}>
            <Almo pose="standing" height={96} style={styles.almo} />
            <Text style={styles.bookTitle}>{t('Start with one page')}</Text>
            <Text style={styles.copy}>{t('Open a book and the words you keep collect here, next to the sentence you met them in. One page is enough to see how it works.')}</Text>
            <Button onPress={() => router.push('/(tabs)/books')}>{t('Open the library')}</Button>
            <Pressable onPress={() => router.push('/(tabs)/lookup')} style={styles.inlineAction}>
              <Text style={styles.link}>{t('Or paste a sentence into Discover')}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            {continueBook ? (
              <>
                <View style={styles.continueRow}>
                  <BookCover title={continueBook.title} author={continueBook.author} workSlug={continueBook.workSlug} coverUrl={continueBook.coverUrl} width={78} height={117} />
                  <View style={styles.continueCopy}>
                    <SectionLabel>{t('Continue reading')}</SectionLabel>
                    <Text style={styles.bookTitle} numberOfLines={3}>{shortTitle(continueBook.title)}</Text>
                    <Text style={styles.meta}>{[continueBook.author, continueBook.cefrLevel, sampleLabel(t, continueBook)].filter(Boolean).join(' · ')}</Text>
                    <View style={styles.progressTrack}>
                      <View style={[styles.progress, { width: `${continueBook.progressPercentage ?? 0}%` }]} />
                    </View>
                    <Text style={styles.meta}>
                      {continueBook.place && continueBook.chapterCount
                        ? t('{percentage}% · section {chapter} of {total}', { percentage: continueBook.progressPercentage ?? 0, chapter: continueBook.place.chapter, total: continueBook.chapterCount })
                        : t('{percentage}%', { percentage: continueBook.progressPercentage ?? 0 })}
                    </Text>
                  </View>
                </View>
                <Button onPress={() => router.push({ pathname: '/reader/[bookId]', params: { bookId: continueBook.id, title: continueBook.title } })}>
                  {t('Continue')}
                </Button>
              </>
            ) : (
              <>
                <SectionLabel>{t('Continue reading')}</SectionLabel>
                <Text style={styles.bookTitle}>{t('Choose your next page')}</Text>
                <Text style={styles.copy}>{t('Your saved words are waiting for somewhere to return.')}</Text>
                <Button onPress={() => router.push('/(tabs)/books')}>{t('Open the library')}</Button>
              </>
            )}
          </View>
        )}

        {!loading && (
          <>
            {hasActivity && !(review.isPaused && !review.data) && (
              <View style={[styles.section, styles.dueRow]}>
                <View style={styles.dueCopy}>
                  <SectionLabel>{t('Due today')}</SectionLabel>
                  <Text style={styles.sectionTitle}>
                    {t('{count, plural, =0 {Nothing due} one {One word} other {# words}}', { count: due })}
                  </Text>
                </View>
                {due > 0 && (
                  <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/review', params: { language } })} style={({ pressed }) => [styles.smallButton, pressed && styles.pressed]}>
                    <Text style={styles.smallButtonText}>{t('Start review')}</Text>
                  </Pressable>
                )}
              </View>
            )}

            {!!language && <Button variant="text" onPress={() => router.push({ pathname: '/decks', params: { language } })}>{t('Explore decks')}</Button>}
            {savedCount > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHead}>
                  <View>
                    <SectionLabel>{t('Kept while reading')}</SectionLabel>
                    <Text style={styles.sectionTitle}>
                      {t('{count, plural, =0 {Nothing new this week} one {One word this week} other {# words this week}}', { count: keptThisWeek })}
                    </Text>
                  </View>
                  <Pressable onPress={() => router.push('/(tabs)/cards')} hitSlop={8}>
                    <Text style={styles.link}>{t('All {count}', { count: savedCount })}</Text>
                  </Pressable>
                </View>
                <View>
                  {recentCards.map((card, index) => (
                    <Pressable
                      key={card.id}
                      onPress={() => router.push({ pathname: '/item/[itemId]', params: { itemId: card.id, language } })}
                      style={({ pressed }) => [styles.wordRow, index > 0 && styles.wordRule, pressed && styles.pressed]}>
                      <Text style={styles.word} numberOfLines={1}>{card.entry}</Text>
                      <Text style={styles.translation} numberOfLines={1}>
                        {card.translations[0]?.translation ?? t('Translation not added yet')}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {hasActivity && (
              <View style={styles.section}>
                <Harness rhythm={languageRhythm} crest={crest} language={language} loading={rhythm.isLoading} />
              </View>
            )}

            {!profile?.premium && !(cards.isPaused && !cards.data) && (
              <Text style={[styles.section, styles.copy]}>
                {t('{count} of {limit} free words kept.', { count: savedCount, limit: freeSavedItemLimit })}{' '}
                <Text onPress={() => router.push('/membership')} style={styles.link}>{t('See what Premium adds')}</Text>
              </Text>
            )}
          </>
        )}

        {(shelf.isError || cards.isError || review.isError) && (
          <Text style={styles.error}>{t('Some home details could not be refreshed. Available sections are shown.')}</Text>
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = createThemedStyles((colors, isDark) => ({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 16, paddingBottom: 36, gap: 20 },
  center: { flex: 1, padding: 32, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.canvas },
  loading: { minHeight: 190, alignItems: 'center', justifyContent: 'center' },
  card: { gap: 14, padding: 16, borderRadius: 16, backgroundColor: colors.surface, ...(isDark ? { borderWidth: 1, borderColor: colors.line } : shadows.card) },
  almo: { alignSelf: 'center' },
  continueRow: { flexDirection: 'row', gap: 16 },
  continueCopy: { flex: 1, justifyContent: 'center', gap: 5 },
  bookTitle: { color: colors.ink, fontFamily: fonts.serif, fontSize: 20, lineHeight: titleLineHeight(20) },
  meta: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  copy: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  progressTrack: { height: 3, marginTop: 4, overflow: 'hidden', borderRadius: 2, backgroundColor: colors.track },
  progress: { height: 3, backgroundColor: colors.primary },
  inlineAction: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  section: { gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 18 },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  sectionTitle: { color: colors.ink, fontFamily: fonts.serif, fontSize: 20, lineHeight: titleLineHeight(20) },
  dueRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dueCopy: { flex: 1 },
  smallButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, borderRadius: 999, borderWidth: 1, borderColor: colors.ink },
  smallButtonText: { color: colors.ink, fontFamily: fonts.sansSemibold, fontSize: 14 },
  pressed: { opacity: 0.7 },
  link: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 13 },
  wordRow: { minHeight: 44, flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 10 },
  wordRule: { borderTopWidth: 1, borderTopColor: colors.line },
  word: { flexShrink: 0, maxWidth: '58%', color: colors.primary, fontFamily: fonts.serif, fontSize: 17 },
  translation: { flex: 1, color: colors.muted, fontSize: 14, textAlign: 'right' },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, textAlign: 'center' },
}));
