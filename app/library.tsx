import { Collections, useCollections } from '@/components/book-discovery';
import { useQuery } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { BookCover } from '@/components/book-cover';
import { LibraryLink, useDirectory } from '@/components/book-connections';
import { LibraryControls } from '@/components/library-controls';
import { CatalogResults } from '@/components/catalog-results';
import { Button } from '@/components/ui';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth-context';
import { languageName } from '@/src/languages';
import { downloadedBooks } from '@/src/offline-books';
import { allEditions, type LibraryEntry, editionLabel, filterLibrary, libraryEntries, presentLevels, shelfRows, thousands } from '@/src/shelf';
import { createThemedStyles, fonts, serifLineHeight, shadows, useTheme } from '@/src/theme';

/**
 * The library (design 4a): every work in this language, one row each, pushed from the shelf.
 * Only levels with books appear. Sorted by level then title. A search also lists, under the
 * library, the notable books it does not have yet; the header leads to the Wanted queue.
 */
export default function LibraryScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useTheme();
  const { firebaseUser, profile } = useAuth();
  const params = useLocalSearchParams<{ language?: string; subject?: string }>();
  const language = params.language || profile?.learners.find((learner) => learner.active)?.language || '';
  const { data: directory } = useDirectory();
  const [filters, setFilters] = useState(allEditions);

  const query = useQuery({
    queryKey: ['bookshelf', firebaseUser?.uid, language],
    queryFn: () => api.bookshelf(language),
    enabled: Boolean(language && firebaseUser),
  });
  const downloads = useQuery({ queryKey: ['offline-books'], queryFn: downloadedBooks });
  const books = useMemo(() => query.data
    ? [...query.data.available, ...query.data.favorites, ...query.data.continueReading] : [], [query.data]);
  const shelfIds = useMemo(() => new Set(shelfRows(query.data?.continueReading ?? [], downloads.data ?? [], language)
    .map(row => row.book.id)), [downloads.data, language, query.data]);
  const levels = useMemo(() => presentLevels(libraryEntries(books)), [books]);
  const shelf = useCollections(books, params.subject);
  const rows = useMemo(() => libraryEntries(filterLibrary(shelf.selected, filters, directory), shelfIds), [directory, shelf.selected, filters, shelfIds]);

  function open(entry: LibraryEntry) {
    const { book } = entry;
    router.push({ pathname: '/book/[bookId]', params: { bookId: book.id, language, ...(book.editionSlug ? { slug: book.editionSlug } : {}) } });
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: '',
          headerBackTitle: t('Shelf'),
          headerShadowVisible: false,
          // The public queue of books readers want (W3), next to the search that adds to it.
          headerRight: () => (
            <Pressable accessibilityRole="link" hitSlop={6} onPress={() => router.push({ pathname: '/wanted', params: language ? { language } : {} })} style={({ pressed }) => [styles.headerLink, pressed && styles.pressed]}>
              <Text style={styles.headerLinkText}>{t('Wanted')}</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={styles.heading}>
          <Text style={styles.eyebrow}>{t('LIBRARY · {language}', { language: languageName(language).toUpperCase() })}</Text>
          <Text style={styles.title}>{t('{count, plural, one {# book} other {# books}}', { count: rows.length })}</Text>
        </View>
        <LibraryLink label={t('Browse authors')} onPress={() => router.push('/authors')} />
        <View style={styles.controls}><LibraryControls directory={directory} filters={filters} levels={levels} onChange={setFilters} /></View>
        <View style={styles.controls}><Collections shelf={shelf} /></View>
        {query.isLoading && !query.data ? (
          <ActivityIndicator color={colors.primary} style={styles.loading} />
        ) : query.isError && !query.data ? (
          <View style={styles.empty}>
            <Text style={styles.status}>{query.error instanceof Error ? query.error.message : t('The library would not open.')}</Text>
            <Button onPress={() => query.refetch()}>{t('Try again')}</Button>
          </View>
        ) : rows.length ? (
          <View style={styles.card}>
            {rows.map((item, index) => (
              <Pressable
                key={item.workSlug}
                accessibilityRole="button"
                onPress={() => open(item)}
                style={({ pressed }) => [styles.row, index > 0 && styles.rowRule, pressed && styles.pressed]}>
                <BookCover title={item.title} author={item.author} workSlug={item.workSlug} coverUrl={item.book.coverUrl} width={44} height={64} />
                <View style={styles.rowCopy}>
                  <Text style={styles.rowTitle} numberOfLines={2}>{item.title}</Text>
                  <Text style={styles.rowAuthor} numberOfLines={1}>{item.author}</Text>
                  {!!item.hook && <Text style={styles.rowHook} numberOfLines={2}>{item.hook}</Text>}
                  <Text style={styles.rowMeta} numberOfLines={1}>
                    {[...item.editions.map((edition) => editionLabel(t, edition)), t('{count} words', { count: thousands(item.wordCount) }), item.onShelf ? t('on your shelf') : null].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.status}>{books.length ? t('No matching books') : t('No books here yet')}</Text>
            {!!books.length && <Button variant="secondary" onPress={() => { shelf.select(undefined); setFilters(allEditions); }}>{t('Clear filters')}</Button>}
          </View>
        )}
        {/* Every notable book the library does not have, as rows under it (W1, W2). */}
        <CatalogResults query={filters.search} language={language} />
      </ScrollView>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingTop: 8, paddingBottom: 40, gap: 14 },
  heading: { gap: 5, paddingHorizontal: 16 },
  eyebrow: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 11, letterSpacing: 1.5 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 28, lineHeight: serifLineHeight(28) },
  controls: { paddingHorizontal: 16 },
  pressed: { opacity: 0.7 },
  headerLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  headerLinkText: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 14 },
  card: { marginHorizontal: 16, paddingHorizontal: 18, paddingVertical: 4, borderRadius: 24, backgroundColor: colors.surface, ...shadows.card },
  row: { paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowRule: { borderTopWidth: 1, borderTopColor: colors.line },
  rowCopy: { flex: 1, gap: 3 },
  rowTitle: { color: colors.ink, fontFamily: fonts.serif, fontSize: 16, lineHeight: serifLineHeight(16) },
  rowAuthor: { color: colors.muted, fontSize: 13 },
  // The line that sells the book, when it has one: quieter than the title it sits under.
  rowHook: { color: colors.muted, fontFamily: fonts.serifRegular, fontSize: 13, lineHeight: serifLineHeight(13) },
  rowMeta: { color: colors.muted, fontFamily: fonts.sans, fontSize: 11 },
  loading: { paddingVertical: 40 },
  empty: { gap: 8, paddingVertical: 32, paddingHorizontal: 24 },
  status: { color: colors.ink, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  statusNote: { color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
}));
