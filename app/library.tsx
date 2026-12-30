import { Collections, useCollections } from '@/components/book-discovery';
import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';

import { BookTile, tileGap, useTileGrid } from '@/components/book-tile';
import { LibraryTabs } from '@/components/library-tabs';
import { LibraryLanguages } from '@/components/library-languages';
import { openEdition, useDirectory } from '@/components/book-connections';
import { LibraryControls } from '@/components/library-controls';
import { CatalogResults } from '@/components/catalog-results';
import { Button, SectionLabel } from '@/components/ui';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth-context';
import { downloadedBooks } from '@/src/offline-books';
import { allEditions, libraryBooks, filterLibrary, libraryEntries, pagesOf, presentLevels, shelfRows } from '@/src/shelf';
import { createThemedStyles, useTheme } from '@/src/theme';

/**
 * The library: every published work as a grid of covers, like the web's, pushed from the shelf.
 * One search field and one Filters button; the tabs lead to the authors and to the Wanted queue. A
 * search also lists, under the grid, the notable books the library does not have yet.
 */
export default function LibraryScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useTheme();
  const { firebaseUser, profile } = useAuth();
  const params = useLocalSearchParams<{ language?: string; browse?: string; subject?: string }>();
  const language = profile?.learners.find(learner => learner.active && learner.language === params.language)?.language
    || profile?.learners.find(learner => learner.active)?.language || '';
  const [choice, setChoice] = useState(params.browse === 'all' ? '' : params.browse ?? params.language);
  const selected = choice ?? language;
  const catalogue = useQuery({ queryKey: ['public-books'], queryFn: api.publicBooks, staleTime: 10 * 60_000 });
  const { data: directory } = useDirectory();
  const [filters, setFilters] = useState(allEditions);

  const query = useQuery({
    queryKey: ['bookshelf', firebaseUser?.uid, language],
    queryFn: () => api.bookshelf(language),
    enabled: Boolean(language && firebaseUser),
  });
  const downloads = useQuery({ queryKey: ['offline-books'], queryFn: downloadedBooks });
  const editions = useMemo(() => libraryBooks(catalogue.data ?? [], query.data), [catalogue.data, query.data]);
  const languages = useMemo(() => [...new Set(editions.map(book => book.language))], [editions]);
  const books = useMemo(() => editions.filter(book => !selected || book.language === selected), [editions, selected]);
  const shelfIds = useMemo(() => new Set(shelfRows(query.data?.continueReading ?? [], downloads.data ?? [], language)
    .map(row => row.book.id)), [downloads.data, language, query.data]);
  const levels = useMemo(() => presentLevels(libraryEntries(books)), [books]);
  const shelf = useCollections(books, params.subject);
  const rows = useMemo(() => libraryEntries(filterLibrary(shelf.selected, filters, directory), shelfIds), [directory, shelf.selected, filters, shelfIds]);

  function chooseLanguage(code: string) {
    setChoice(code);
    shelf.select(undefined);
    setFilters({ ...filters, level: null });
  }

  const { columns, tile } = useTileGrid();
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: t('Library') }} />
      <FlatList
        key={columns}
        numColumns={columns}
        data={rows}
        keyExtractor={(item) => item.workSlug}
        initialNumToRender={6}
        columnWrapperStyle={styles.tiles}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={
          <View style={styles.top}>
            <LibraryTabs current="books" language={language} browse={selected} />
            <LibraryLanguages languages={languages} selected={selected} onChange={chooseLanguage} />
            <LibraryControls directory={directory} filters={filters} levels={levels} onChange={setFilters} />
            <Collections shelf={shelf} />
            {rows.length > 0 && <SectionLabel>{t('{count, plural, one {# book} other {# books}}', { count: rows.length })}</SectionLabel>}
          </View>
        }
        renderItem={({ item }) => (
          <BookTile width={tile} title={item.title} author={item.author} workSlug={item.workSlug} coverUrl={item.book.coverUrl} levels={item.levels} hook={item.hook}
            note={item.onShelf ? t('on your shelf') : t('{count} pages', { count: pagesOf(item.wordCount) })} onPress={() => openEdition(item.book)} />
        )}
        ListEmptyComponent={(catalogue.isLoading || query.isLoading) && !books.length ? (
          <ActivityIndicator color={colors.primary} style={styles.loading} />
        ) : catalogue.isPaused && !catalogue.data && !books.length ? (
          <Text style={styles.status}>{t('You’re offline.')}</Text>
        ) : catalogue.isError && !books.length ? (
          <View style={styles.empty}>
            <Text style={styles.status}>{catalogue.error instanceof Error ? catalogue.error.message : t('The library would not open.')}</Text>
            <Button onPress={() => catalogue.refetch()}>{t('Try again')}</Button>
          </View>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.status}>{editions.length ? t('No matching books') : t('No books here yet')}</Text>
            {!!selected && <Button variant="secondary" onPress={() => chooseLanguage('')}>{t('Search all languages')}</Button>}
            {!!books.length && <Button variant="secondary" onPress={() => { shelf.select(undefined); setFilters(allEditions); }}>{t('Clear filters')}</Button>}
          </View>
        )}
        // Every notable book the library does not have, as rows under it (W1, W2).
        ListFooterComponent={<View style={styles.catalog}><CatalogResults query={filters.search} language={language} /></View>}
      />
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 16, paddingTop: 0, paddingBottom: 40, gap: 26 },
  top: { gap: 14 },
  tiles: { gap: tileGap },
  loading: { paddingVertical: 40 },
  empty: { gap: 12, paddingVertical: 24 },
  status: { color: colors.muted, fontSize: 15, textAlign: 'center' },
  catalog: { marginHorizontal: -16 },
}));
