import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LoadingMark } from '@/components/loading-mark';
import { AppHeader } from '@/components/app-header';
import { BookCover } from '@/components/book-cover';
import { BookTile, tileGap, useTileGrid } from '@/components/book-tile';
import { Sheet } from '@/components/sheet';
import { useOnline } from '@/src/use-online';
import { useShelfAction } from '@/src/use-shelf-action';
import { BookGames } from '@/components/book-games';
import { Button } from '@/components/ui';
import { api } from '@/src/api';
import { sampleLabel } from '@/src/book-sample';
import { useAuth } from '@/src/auth-context';
import { useNotice } from '@/src/notice-context';
import { downloadedBooks } from '@/src/offline-books';
import { libraryEntries, pagesOf, shelfBooks, shelfRows, type ShelfTab, shortTitle, type LibraryEntry, type ShelfRow } from '@/src/shelf';
import { createThemedStyles, fonts, titleLineHeight, useTheme } from '@/src/theme';

const shelfLanguageKey = 'almonium:shelf-language';

/**
 * The Read tab: the books you have started, each once, then the first of the library as the covers it is made of.
 * Search, filters, authors and the Wanted queue live on the library's own pages.
 */
export default function BooksScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const { firebaseUser, profile } = useAuth();
  const showNotice = useNotice();
  const online = useOnline();
  const activeLanguages = useMemo(
    () => profile?.learners.filter((learner) => learner.active).map((learner) => learner.language) || [],
    [profile?.learners],
  );
  const [language, setLanguage] = useState(activeLanguages[0] || '');

  useEffect(() => {
    void AsyncStorage.getItem(shelfLanguageKey).then((stored) => {
      if (stored && activeLanguages.includes(stored)) setLanguage(stored);
    });
  }, [activeLanguages]);
  useEffect(() => {
    if ((!language || !activeLanguages.includes(language)) && activeLanguages[0]) setLanguage(activeLanguages[0]);
  }, [activeLanguages, language]);

  function chooseLanguage(nextLanguage: string) {
    setLanguage(nextLanguage);
    void AsyncStorage.setItem(shelfLanguageKey, nextLanguage);
  }

  const query = useQuery({
    queryKey: ['bookshelf', firebaseUser?.uid, language],
    queryFn: () => api.bookshelf(language),
    enabled: Boolean(language && firebaseUser),
  });
  const downloads = useQuery({ queryKey: ['offline-books'], queryFn: downloadedBooks });
  // Without a connection the shelf is what was cached plus what was downloaded; nothing else changes.
  const offline = !online || (query.isError && Boolean(query.data));

  const [games, setGames] = useState(false);
  const [tab, setTab] = useState<ShelfTab>('reading');
  const [selected, setSelected] = useState<ShelfRow | null>(null);
  const certificateRequest = useRef(0);
  const [certificate, setCertificate] = useState<Awaited<ReturnType<typeof api.certificate>> | null>(null);
  const shelf = useShelfAction(language);
  const tabs = {
    reading: [t('Reading'), t('Books you return to or add to your shelf appear here.')],
    favourites: [t('Favourites'), t('Bookmark a book to keep it here.')],
    finished: [t('Finished'), t('Your completed books and certificates will appear here.')],
    recent: [t('Recent'), t('Your last 30 books appear here when you open the reader.')],
  };
  const dates = new Map(query.data?.finished?.map(item => [item.bookId, item.finishedAt]));
  const reading = query.data?.continueReading.some(book => book.id === selected?.book.id);
  const local = downloads.data?.filter(book => book.language === language) ?? [];
  const rows = shelfRows(shelfBooks(query.data, tab), local, language);
  const library = useMemo(() => {
    if (!query.data) return [] as LibraryEntry[];
    const shelfIds = new Set(query.data.continueReading.map(book => book.id));
    return libraryEntries([...query.data.available, ...query.data.favorites, ...query.data.continueReading], shelfIds);
  }, [query.data]);
  const rail = useMemo(() => library.filter((entry) => !entry.onShelf).slice(0, 8), [library]);
  const { tile } = useTileGrid();

  function act(row: ShelfRow, action: Parameters<typeof shelf.mutate>[0]['action']) {
    setSelected(null);
    const id = row.book.id;
    if (action === 'RESET') {
      Alert.alert(t('Reset reading progress?'), t('{title} will return to the beginning.', { title: row.book.title }), [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Reset'), style: 'destructive', onPress: () => shelf.mutate({ id, action }) },
      ]);
    } else {
      shelf.mutate({ id, action }, { onSuccess: () => { if (action === 'REREAD') openRow(row); } });
    }
  }

  function clearHistory() {
    Alert.alert(t('Clear history'), t('Clear recent books for this language? Your reading positions will stay saved.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Clear history'), style: 'destructive', onPress: () => shelf.mutate({ id: '', action: 'CLEAR' }) },
    ]);
  }

  function showCertificate(row: ShelfRow) {
    setSelected(row);
    const request = ++certificateRequest.current;
    void api.certificate(row.book.id).then(value => {
      if (request === certificateRequest.current) setCertificate(value);
    }).catch(() => {
      showNotice({ title: t('Could not load certificate'), tone: 'error' });
    });
  }

  function closeMenu() {
    setSelected(null);
    certificateRequest.current++;
    setCertificate(null);
  }

  function option(label: string, run: () => void) {
    return <Pressable accessibilityRole="button" onPress={run} disabled={shelf.isPending}
      style={({ pressed }) => [styles.option, pressed && styles.pressed]}><Text style={styles.libraryLink}>{label}</Text></Pressable>;
  }

  function openRow(row: ShelfRow) {
    if (offline && !row.offline) return;
    const { book } = row;
    router.push({ pathname: '/reader/[bookId]', params: { bookId: book.id, language, title: book.title, ...(book.editionSlug ? { slug: book.editionSlug } : {}) } });
  }

  function openEntry(entry: LibraryEntry) {
    const { book } = entry;
    router.push({ pathname: '/book/[bookId]', params: { bookId: book.id, language, ...(book.editionSlug ? { slug: book.editionSlug } : {}) } });
  }

  if (!language) {
    return (
      <SafeAreaView style={styles.empty}>
        <Ionicons name="language" size={42} color={colors.primary} />
        <Text style={styles.emptyTitle}>{t('Choose a reading language')}</Text>
        <Text style={styles.emptyText}>{t('Activate a target language in Settings to build this shelf.')}</Text>
      </SafeAreaView>
    );
  }

  if (query.isLoading && !downloads.data?.length) {
    return (
      <View style={styles.loading}>
        <LoadingMark size={48} />
      </View>
    );
  }

  if (query.isError && !query.data && !downloads.data?.length) {
    return (
      <SafeAreaView style={styles.empty}>
        <Ionicons name="cloud-offline-outline" size={42} color={colors.primary} />
        <Text style={styles.emptyTitle}>{t('Your shelf is out of reach')}</Text>
        <Text style={styles.emptyText}>
          {query.error instanceof Error ? query.error.message : t('Check your connection and try again.')}
        </Text>
        <Button onPress={() => query.refetch()}>{t('Try again')}</Button>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.screen}>
      <Sheet visible={games} onClose={() => setGames(false)}>
        {games && <BookGames onClose={() => setGames(false)} />}
      </Sheet>
      <AppHeader language={language} onLanguageChange={activeLanguages.length > 1 ? chooseLanguage : undefined} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={query.refetch} tintColor={colors.primary} />}>
        {offline && <Text style={styles.subhead}>{t('No connection. Downloaded books open as usual.')}</Text>}

        {/* Several books read at once are a list, so they lie on the page with hairlines (one book is Home's card). */}
        <View>
          <Text style={styles.title}>{t('Your books')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
            {(Object.keys(tabs) as ShelfTab[]).map(key => (
              <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: key === tab }}
                style={({ pressed }) => [styles.tab, key === tab && styles.activeTab, pressed && styles.pressed]}
                onPress={() => setTab(key)}>
                <Text style={key === tab ? styles.libraryLink : styles.subhead}>{tabs[key][0]}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Button variant="text" onPress={() => setGames(true)}>{t('Book games')}</Button>
          {tab === 'recent' && !offline && rows.length > 0 && option(t('Clear history'), clearHistory)}
          {rows.map((row, index) => {
            const dim = offline && !row.offline;
            const { place, chapterCount } = row.book;
            const line = [
              row.book.author,
              row.book.cefrLevel,
              sampleLabel(t, row.book),
              dim ? t('needs connection') : row.offline ? t('offline') : null,
            ].filter(Boolean).join(' · ');
            return (
              <View key={row.book.id} style={[styles.line, index > 0 && styles.rowRule]}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: dim }}
                onPress={() => openRow(row)}
                onLongPress={offline ? undefined : () => setSelected(row)}
                style={({ pressed }) => [styles.row, dim && styles.rowDim, pressed && !dim && styles.pressed]}>
                <BookCover title={row.book.title} author={row.book.author} workSlug={row.book.workSlug} coverUrl={row.book.coverUrl} width={56} height={84} />
                <View style={styles.rowCopy}>
                  <Text style={styles.rowTitle} numberOfLines={2}>{shortTitle(row.book.title)}</Text>
                  <Text style={styles.rowMeta} numberOfLines={1}>{line}</Text>
                  {tab === 'finished' ? (
                    <Text style={styles.rowMeta}>{new Date(dates.get(row.book.id)!).toLocaleDateString()}</Text>
                  ) : <>
                  <View style={styles.track}><View style={[styles.bar, { width: `${row.progress}%` }]} /></View>
                  <Text style={styles.rowMeta} numberOfLines={1}>
                    {place && chapterCount
                      ? t('{percentage}% · section {chapter} of {total}', { percentage: row.progress, chapter: place.chapter, total: chapterCount })
                      : t('{percentage}%', { percentage: row.progress })}
                  </Text>
                  </>}
                </View>
              </Pressable>
              {!offline && <Pressable accessibilityRole="button" accessibilityLabel={t('Actions for {title}', { title: row.book.title })}
                onPress={() => setSelected(row)} style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
                <Ionicons name="ellipsis-horizontal" size={22} color={colors.primary} />
              </Pressable>}
              </View>
            );
          })}
          {!rows.length && <Text style={styles.emptyRowText}>{tabs[tab][1]}</Text>}
        </View>

        {local.length > 0 && (
          <View>
            <Text style={styles.title}>{t('Downloads')}</Text>
            {local.map(book => <View key={book.id}>{option(book.title, () => openRow({ book, progress: book.progressPercentage ?? 0, offline: true }))}</View>)}
          </View>
        )}
        <View style={styles.library}>
          <View style={styles.libraryHead}>
            <Text style={styles.title}>{t('Library')}</Text>
            {offline || !library.length ? (
              <Text style={styles.libraryNote}>{offline ? t('Back when you reconnect') : ''}</Text>
            ) : (
              <Pressable
                accessibilityRole="link"
                hitSlop={10}
                onPress={() => router.push({ pathname: '/library', params: { language } })}
                style={({ pressed }) => pressed && styles.pressed}>
                <Text style={styles.libraryLink}>{t('All {count, plural, one {# book} other {# books}}', { count: library.length })}</Text>
              </Pressable>
            )}
          </View>
          {!offline && rail.length > 0 && (
            <View style={styles.tiles}>
              {rail.map((entry) => (
                <BookTile key={entry.workSlug} width={tile} title={entry.title} author={entry.author} workSlug={entry.workSlug} coverUrl={entry.book.coverUrl}
                  levels={entry.levels} hook={entry.hook} note={t('{count} pages', { count: pagesOf(entry.wordCount) })} onPress={() => openEntry(entry)} />
              ))}
            </View>
          )}
          {!offline && library.length > rail.length && (
            <Button variant="secondary" onPress={() => router.push({ pathname: '/library', params: { language } })}>{t('Search the whole library')}</Button>
          )}
        </View>
      </ScrollView>
      <Sheet visible={!!selected} onClose={closeMenu}>
        {selected && (certificate ? (
          <View style={styles.library}>
            <Text style={styles.subhead}>{t('Read to the end')}</Text>
            <Text style={styles.title}>{certificate.title}</Text>
            <Text style={styles.subhead}>@{certificate.username} · {selected.book.cefrLevel} · {new Date(certificate.finishedAt).toLocaleDateString()}</Text>
            <Text style={styles.subhead}>{t('{count} words read', { count: certificate.wordsRead })} · {t('{count} saved', { count: certificate.wordsSaved })}</Text>
            {option(certificate.publicPage ? t('Make certificate private') : t('Make certificate public'), () => {
              void api.certificateVisibility(selected.book.id, !certificate.publicPage)
                .then(() => setCertificate(current => current === certificate ? { ...certificate, publicPage: !certificate.publicPage } : current))
                .catch(() => showNotice({ title: t('Could not update certificate'), tone: 'error' }));
            })}
            {option(t('Close'), closeMenu)}
          </View>
        ) : (
          <View>
            <Text style={styles.title}>{selected.book.title}</Text>
            {tab === 'finished' && option(t('Certificate'), () => showCertificate(selected))}
            {tab === 'finished' && option(t('Read again'), () => act(selected, 'REREAD'))}
            {option(reading ? t('Remove from shelf') : t('Add to shelf'), () => act(selected, reading ? 'REMOVE' : 'ADD'))}
            {tab === 'recent' && option(t('Remove from Recent'), () => act(selected, 'FORGET'))}
            {tab === 'favourites' && option(t('Remove from favourites'), () => act(selected, 'UNFAVOURITE'))}
            {!selected.book.sample && (!dates.has(selected.book.id) || reading) && option(t('Mark as finished'), () => act(selected, 'FINISH'))}
            {(selected.progress > 0 || selected.book.currentChapter != null) && option(t('Reset reading progress'), () => act(selected, 'RESET'))}
            {option(t('Cancel'), closeMenu)}
          </View>
        ))}
      </Sheet>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.canvas },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.canvas },
  content: { padding: 16, paddingTop: 20, paddingBottom: 32, gap: 30 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 22, lineHeight: titleLineHeight(22) },
  subhead: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  tabs: { gap: 18, paddingTop: 6 },
  tab: { minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderColor: 'transparent' },
  activeTab: { borderColor: colors.primary },
  option: { minHeight: 46, justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center' },
  more: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  rowRule: { borderTopWidth: 1, borderTopColor: colors.line },
  rowDim: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  rowCopy: { flex: 1, gap: 4 },
  rowTitle: { color: colors.ink, fontFamily: fonts.serif, fontSize: 17, lineHeight: titleLineHeight(17) },
  rowMeta: { color: colors.muted, fontSize: 12 },
  track: { height: 3, marginTop: 4, marginBottom: 2, borderRadius: 999, backgroundColor: colors.track, overflow: 'hidden' },
  bar: { height: 3, backgroundColor: colors.primary },
  emptyRowText: { color: colors.muted, fontSize: 14, lineHeight: 21, paddingTop: 6 },
  library: { gap: 16 },
  libraryHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  libraryLink: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 13 },
  libraryNote: { color: colors.muted, fontSize: 13 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', columnGap: tileGap, rowGap: 26 },
  empty: { flex: 1, padding: 32, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.canvas },
  emptyTitle: { color: colors.ink, fontWeight: '600', fontSize: 20 },
  emptyText: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
}));
