import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Almo } from '@/components/almo';
import { AppHeader } from '@/components/app-header';
import { Button, SectionLabel } from '@/components/ui';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth-context';
import { createThemedStyles, fonts, titleLineHeight, useTheme } from '@/src/theme';
import type { LearningItem } from '@/src/types';

const cardLanguageKey = 'almonium:card-language';

export default function CardsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const { firebaseUser, profile } = useAuth();
  const { width, fontScale } = useWindowDimensions();
  const activeLanguages = useMemo(
    () => profile?.learners.filter((learner) => learner.active).map((learner) => learner.language) ?? [],
    [profile?.learners],
  );
  // The profile may arrive after the first paint, so the language follows it until the reader picks one.
  const [picked, setLanguage] = useState('');
  const language = activeLanguages.includes(picked) ? picked : activeLanguages[0] ?? '';
  const [search, setSearch] = useState('');

  useEffect(() => {
    void AsyncStorage.getItem(cardLanguageKey).then((saved) => {
      if (saved && activeLanguages.includes(saved)) setLanguage(saved);
    });
  }, [activeLanguages]);

  const query = useQuery({
    queryKey: ['cards', firebaseUser?.uid, language],
    queryFn: () => api.cards(language),
    enabled: Boolean(firebaseUser && language),
  });
  const review = useQuery({
    queryKey: ['review-summary', firebaseUser?.uid, language],
    queryFn: () => api.reviewSummary(language),
    enabled: Boolean(firebaseUser && language),
  });
  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return (query.data ?? []).filter((item) => {
      return !needle ||
        item.entry.toLocaleLowerCase().includes(needle) ||
        item.translations.some((translation) => translation.translation.toLocaleLowerCase().includes(needle)) ||
        item.tags?.some((tag) => tag.text?.toLocaleLowerCase().includes(needle)) ||
        item.sourceContext?.toLocaleLowerCase().includes(needle);
    });
  }, [query.data, search]);
  const missingReview = review.isPaused && !review.data;
  const due = review.data?.dueCount ?? 0;

  function chooseLanguage(code: string) {
    setLanguage(code);
    void AsyncStorage.setItem(cardLanguageKey, code);
  }

  function openItem(item: LearningItem) {
    router.push({ pathname: '/item/[itemId]', params: { itemId: item.id, language } });
  }

  if (!profile) return <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>;

  if (!language) {
    return (
      <SafeAreaView style={styles.center}>
        <Ionicons name="albums-outline" size={44} color={colors.primary} />
        <Text style={styles.emptyTitle}>{t('No active study language')}</Text>
        <Text style={styles.emptyText}>{t('Activate or add a target language in Settings first.')}</Text>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.screen}>
      <AppHeader
        language={language}
        onLanguageChange={activeLanguages.length > 1 ? chooseLanguage : undefined}
      />
      <FlatList
      data={filtered}
      keyExtractor={(card) => card.id}
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching || review.isRefetching}
          onRefresh={() => Promise.all([query.refetch(), review.refetch()])}
          tintColor={colors.primary}
        />
      }
      ListHeaderComponent={
        <View style={styles.header}>
          {missingReview ? <Text style={styles.hero}>{t('You’re offline.')}</Text> : <>
          <Text style={styles.hero}>
            {review.isLoading ? t('Gathering what is due') : due ? t('{count, plural, one {# word is due} other {# words are due}}', { count: due }) : t('You are clear for now')}
          </Text>
          <Text style={styles.subhead}>
            {review.isLoading ? t('Your schedule is kept across every device.') : due ? t('{count} make a session. Nothing is lost by stopping.', { count: review.data?.sessionSize ?? Math.min(10, due) }) : t('Reading a page will give Almo more to ask you.')}
          </Text>
          {review.isLoading ? <ActivityIndicator style={styles.loader} color={colors.primary} />
            : due ? <Button onPress={() => router.push({ pathname: '/review', params: { language } })}>{t('Start review')}</Button>
              : <View style={styles.caughtUp}><Almo pose="asleep" height={84} /></View>}
          </>}
          <View style={styles.listHead}>
            <SectionLabel>{t('Saved words')}{query.data?.length ? ` · ${query.data.length}` : ''}</SectionLabel>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push({ pathname: '/item/new', params: { language } })} style={({ pressed }) => pressed && styles.pressed}>
              <Text style={styles.add}>{t('Add a word')}</Text>
            </Pressable>
          </View>
          <View style={styles.search}>
            <Ionicons name="search" size={19} color={colors.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              accessibilityLabel={t('Search words, translations, or tags')}
              placeholder={width / fontScale < 340 ? t('Search') : t('Search words, translations, or tags')}
              placeholderTextColor={colors.muted}
              style={styles.searchInput}
            />
          </View>
          {(query.isError || review.isError) && (query.data || review.data) && (
            <Text style={styles.offline}>{t('Showing available review details. Reconnect to refresh the schedule.')}</Text>
          )}
        </View>
      }
      renderItem={({ item }) => (
        <Pressable onPress={() => openItem(item)} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
          <View style={styles.cardCopy}>
            <Text style={styles.entry}>{item.entry}</Text>
            <Text style={styles.translation} numberOfLines={2}>
              {item.translations.map((translation) => translation.translation).join(' · ')}
            </Text>
            {!!item.tags?.some((tag) => tag.text) && (
              <Text style={styles.tagLine} numberOfLines={1}>
                {item.tags.filter((tag) => tag.text).map((tag) => `#${tag.text}`).join('  ')}
              </Text>
            )}
          </View>
        </Pressable>
      )}
      ListEmptyComponent={
        query.isPaused && !query.data ? (missingReview ? null : <Text style={styles.offline}>{t('You’re offline.')}</Text>) : query.isLoading ? (
          <ActivityIndicator style={styles.loader} size="large" color={colors.primary} />
        ) : (
          <View style={styles.emptyInline}>
            <Ionicons name="layers-outline" size={38} color={colors.primary} />
            <Text style={styles.emptyTitle}>{search ? t('No matching items') : t('Your first word goes here')}</Text>
            <Text style={styles.emptyText}>
              {query.isError && !query.data
                ? query.error instanceof Error ? query.error.message : t('Could not load your saved items.')
                : search ? t('Try a different search.') : t('Keep a word, then begin a short review.')}
            </Text>
            {!search && <Button onPress={() => router.push({ pathname: '/item/new', params: { language } })}>{t('Keep a word')}</Button>}
          </View>
        )
      }
      />
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.canvas },
  list: { flexGrow: 1, padding: 16, paddingBottom: 32, backgroundColor: colors.canvas },
  header: { gap: 10, paddingBottom: 12 },
  hero: { color: colors.ink, fontFamily: fonts.serif, fontSize: 26, lineHeight: titleLineHeight(26), fontWeight: '600' },
  subhead: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  caughtUp: { alignItems: 'center' },
  listHead: { minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, alignItems: 'center', justifyContent: 'space-between', paddingTop: 10 },
  add: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 14 },
  search: { minHeight: 44, borderRadius: 999, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16, gap: 9, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface },
  searchInput: { flex: 1, color: colors.ink, fontSize: 15 },
  offline: { color: colors.primaryDark, fontSize: 12, fontWeight: '600', backgroundColor: colors.accentSoft, borderRadius: 10, padding: 10 },
  card: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border },
  cardCopy: { gap: 2 },
  entry: { color: colors.ink, fontFamily: fonts.serif, fontSize: 17, lineHeight: titleLineHeight(17) },
  translation: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  tagLine: { color: colors.primary, fontSize: 11, fontWeight: '600', paddingTop: 2 },
  pressed: { opacity: 0.78 },
  loader: { marginTop: 50 },
  center: { flex: 1, padding: 32, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.canvas },
  emptyInline: { alignItems: 'center', gap: 10, paddingVertical: 48, paddingHorizontal: 20 },
  emptyTitle: { color: colors.ink, fontWeight: '600', fontSize: 20, textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
}));
