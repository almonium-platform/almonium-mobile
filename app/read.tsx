import { Collections, useCollections } from '@/components/book-discovery';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { getLocales } from 'expo-localization';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from 'react-native';

import { AuthSheet, type AuthReason } from '@/components/auth-sheet';
import { BookTile, tileGap, useTileGrid } from '@/components/book-tile';
import { LibraryTabs } from '@/components/library-tabs';
import { useDirectory } from '@/components/book-connections';
import { Chip, LibraryControls } from '@/components/library-controls';
import { allEditions, filterLibrary, libraryEntries, pagesOf, presentLevels } from '@/src/shelf';
import { GuestHeader } from '@/components/guest-header';
import { Button } from '@/components/ui';
import { api } from '@/src/api';
import { defaultGuestLanguage, readGuestLastRead, type GuestLastRead } from '@/src/guest';
import { languageName } from '@/src/languages';
import { createThemedStyles, darkColors, fonts, titleLineHeight, useTheme } from '@/src/theme';
import type { BookSummary } from '@/src/types';

/**
 * The front door when nobody is signed in: every published edition, filtered by language, with
 * the one book this phone was reading on top. No tab bar; the app is a stack from here.
 */
export default function GuestLibraryScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const books = useQuery({ queryKey: ['public-books'], queryFn: api.publicBooks, staleTime: 10 * 60_000 });
  const { data: directory } = useDirectory();
  const [filters, setFilters] = useState(allEditions);
  const params = useLocalSearchParams<{ language?: string; subject?: string }>();
  const [language, setLanguage] = useState<string | null>(params.language ?? null);
  const [lastRead, setLastRead] = useState<GuestLastRead | null>(null);
  const [auth, setAuth] = useState<AuthReason | null>(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    void readGuestLastRead().then((value) => { if (active) setLastRead(value); });
    return () => { active = false; };
  }, []));

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const book of books.data ?? []) map.set(book.language, (map.get(book.language) ?? 0) + 1);
    return map;
  }, [books.data]);
  const languages = useMemo(() => [...counts.keys()].sort((a, b) => languageName(a).localeCompare(languageName(b))), [counts]);
  const selected = language && counts.has(language) ? language : defaultGuestLanguage(counts, getLocales().map((locale) => locale.languageTag));
  const editions = useMemo(() => (books.data ?? []).filter(book => book.language === selected), [books.data, selected]);
  const levels = useMemo(() => presentLevels(libraryEntries(editions)), [editions]);
  const shelf = useCollections(editions, params.subject);
  const filtering = Boolean(shelf.active || filters.author || filters.search.trim() || filters.type !== 'all' || filters.level || filters.length || filters.parallel);
  const rows = useMemo(() => libraryEntries(filterLibrary(shelf.selected, filters, directory)
    .filter(book => filtering || book.editionSlug !== lastRead?.slug)), [directory, shelf.selected, filters, filtering, lastRead?.slug]);

  const { columns, tile } = useTileGrid();

  function open(book: BookSummary) {
    router.push({ pathname: '/book/[bookId]', params: { bookId: String(book.id), language: book.language, ...(book.editionSlug ? { slug: book.editionSlug } : {}) } });
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <GuestHeader onSignIn={() => setAuth({ kind: 'signin' })} />
      <FlatList
        key={columns}
        numColumns={columns}
        columnWrapperStyle={styles.tiles}
        initialNumToRender={6}
        data={rows}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        keyExtractor={(row) => row.workSlug}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.top}>
            {lastRead && !filtering ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/reader/[bookId]', params: { bookId: lastRead.bookId, language: lastRead.language, title: lastRead.title, slug: lastRead.slug } })}
                  style={({ pressed }) => [styles.continueCard, pressed && styles.pressed]}>
                  <View style={styles.continueCopy}>
                    <Text style={styles.continueEyebrow}>{t('Continue')}</Text>
                    <Text style={styles.continueTitle} numberOfLines={2}>{lastRead.title}</Text>
                    <Text style={styles.continueMeta} numberOfLines={1}>
                      {lastRead.chapterTitle ? `${lastRead.chapterTitle} · ` : ''}{t('{percentage}% of the book', { percentage: String(lastRead.percentage) })}
                    </Text>
                    <View style={styles.continueTrack}><View style={[styles.continueBar, { width: `${lastRead.percentage}%` }]} /></View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={darkColors.metadata} />
                </Pressable>
                <Text style={styles.libraryTitle}>{t('Library')}</Text>
              </>
            ) : (
              <View style={styles.promise}>
                <Text style={styles.title}>{t('Read books in the language you’re learning')}</Text>
                <Text style={styles.subtitle}>{t('Tap any word for its meaning. Every book here is free to read.')}</Text>
              </View>
            )}
            <LibraryTabs current="books" language={selected ?? undefined} />
            {languages.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {languages.map((code) => {
                  const active = code === selected;
                  return (
                    <Chip key={code} label={languageName(code)} selected={active} onPress={() => { shelf.select(undefined); setLanguage(code); setFilters({ ...filters, level: null }); }} />
                  );
                })}
              </ScrollView>
            )}
            {!!languages.length && <LibraryControls directory={directory} filters={filters} levels={levels} onChange={setFilters} />}
            <Collections shelf={shelf} />
          </View>
        }
        renderItem={({ item }) => (
          <BookTile width={tile} title={item.title} author={item.author} workSlug={item.workSlug} coverUrl={item.book.coverUrl} hook={item.hook}
            levels={item.levels} note={t('{count} pages', { count: pagesOf(item.wordCount) })} onPress={() => open(item.book)} />
        )}
        ListEmptyComponent={
          books.isLoading ? (
            <ActivityIndicator color={colors.primary} style={styles.loading} />
          ) : books.isError ? (
            <View style={styles.empty}>
              <Text style={styles.status}>{books.error instanceof Error ? books.error.message : t('The library would not open.')}</Text>
              <Button onPress={() => books.refetch()}>{t('Try again')}</Button>
            </View>
          ) : filtering ? (
            <View style={styles.empty}>
              <Text style={styles.status}>{t('No matching books')}</Text>
              <Button variant="secondary" onPress={() => { shelf.select(undefined); setFilters(allEditions); }}>{t('Clear filters')}</Button>
            </View>
          ) : lastRead && editions.length ? null : (
            <Text style={styles.status}>{t('No published books yet.')}</Text>
          )
        }
      />
      <AuthSheet reason={auth} onClose={() => setAuth(null)} onSignedIn={() => { setAuth(null); router.replace('/'); }} />
    </View>
  );
}

const useStyles = createThemedStyles((colors, isDark) => ({
  container: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 16, paddingBottom: 40, gap: 26 },
  top: { gap: 14 },
  promise: { gap: 8, paddingHorizontal: 4, paddingTop: 4 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 26, lineHeight: titleLineHeight(26) },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  libraryTitle: { color: colors.ink, fontFamily: fonts.serif, fontSize: 20, lineHeight: titleLineHeight(20), paddingHorizontal: 4 },
  chips: { gap: 8 },
  tiles: { gap: tileGap },
  continueCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 16, backgroundColor: isDark ? colors.surface : colors.ink },
  continueCopy: { flex: 1, gap: 5 },
  continueEyebrow: { color: darkColors.primary, fontFamily: fonts.sansMedium, fontSize: 13 },
  continueTitle: { color: darkColors.ink, fontFamily: fonts.serif, fontSize: 19, lineHeight: titleLineHeight(19) },
  continueMeta: { color: darkColors.muted, fontSize: 13 },
  continueTrack: { height: 3, borderRadius: 2, marginTop: 6, backgroundColor: darkColors.border, overflow: 'hidden' },
  continueBar: { height: 3, borderRadius: 2, backgroundColor: darkColors.primary },
  pressed: { opacity: 0.8 },
  loading: { paddingVertical: 40 },
  empty: { gap: 14, paddingVertical: 24 },
  status: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
}));
