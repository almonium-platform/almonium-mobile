import { BookDiscovery } from '@/components/book-discovery';
import { Byline, Connections } from '@/components/book-connections';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getLocales } from 'expo-localization';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, Text, View } from 'react-native';

import { AlignmentRow } from '@/components/alignment-request';
import { AuthSheet, type AuthReason } from '@/components/auth-sheet';
import { GuestHeaderActions } from '@/components/guest-header';
import { RightsReportSheet } from '@/components/rights-report-sheet';
import { BookCover } from '@/components/book-cover';
import { Screen } from '@/components/screen';
import { Button, Card } from '@/components/ui';
import { UnavailableInCountry } from '@/components/unavailable-in-country';
import { api } from '@/src/api';
import { bookPitch } from '@/src/book-pitch';
import { useAuth } from '@/src/auth-context';
import { isUnavailableInCountry } from '@/src/http-errors';
import { languageName } from '@/src/languages';
import { useNotice } from '@/src/notice-context';
import { spellingLabel, spellingNote } from '@/src/edition-spelling';
import { downloadBook, downloadedBooks, formattedDownloadSize, removeDownloadedBook } from '@/src/offline-books';
import { createThemedStyles, fonts, serifLineHeight, useTheme } from '@/src/theme';
import { isUuid } from '@/src/uuid';
import { readGuestProgress } from '@/src/guest';
import { chapterLevelRange, type ChapterEnrichment } from '@/src/reader-chapters';
import { groupChapters, groupTitle } from '@/src/chapter-outline';
import { companionEditions, editionLabel, ownLanguageCompanion } from '@/src/reader-editions';
import type { BookDetails } from '@/src/types';
import { compareVocabulary, KNOWN_PERCENT, roundWords } from '@/src/vocabulary';

export default function BookDetailsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const params = useLocalSearchParams<{ bookId: string; language?: string; slug?: string }>();
  const bookId = params.bookId;
  const validBookId = isUuid(bookId);
  const { firebaseUser, profile, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const showNotice = useNotice();
  // Without an account the book is its public edition: addressed by slug, read without a token.
  const guest = !authLoading && !firebaseUser;
  const slug = params.slug;
  const language =
    params.language ||
    profile?.learners.find((learner) => learner.active)?.language ||
    '';

  const [auth, setAuth] = useState<AuthReason | null>(null);
  const [devicePosition, setDevicePosition] = useState(0);
  const [reporting, setReporting] = useState(false);
  useEffect(() => {
    if (guest && slug) void readGuestProgress(slug).then(setDevicePosition);
  }, [guest, slug]);
  const query = useQuery({
    queryKey: guest ? ['public-book', slug] : ['book', firebaseUser?.uid, bookId, language],
    queryFn: () => (guest ? api.publicBook(slug!) : api.book(bookId, language)),
    enabled: guest ? Boolean(slug) : Boolean(firebaseUser) && validBookId && Boolean(language),
  });

  const favoriteMutation = useMutation({
    mutationFn: async () => {
      if (!query.data) return;
      await api.setFavorite(query.data.id, language, !query.data.favorite);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['book', firebaseUser?.uid, bookId] }),
        queryClient.invalidateQueries({ queryKey: ['bookshelf', firebaseUser?.uid] }),
      ]);
    },
  });
  // The contents (J1): titles, levels and one-line descriptions from the public chapter projection.
  const editionSlug = query.data?.editionSlug ?? slug;
  const chaptersQuery = useQuery({
    queryKey: ['book-chapters', undefined, editionSlug],
    queryFn: () => api.bookChapters(editionSlug!),
    enabled: Boolean(editionSlug),
    staleTime: 10 * 60_000,
    retry: false,
  });
  const downloadsQuery = useQuery({ queryKey: ['offline-books'], queryFn: downloadedBooks });
  const downloaded = downloadsQuery.data?.find((entry) => entry.id === bookId);
  const downloadMutation = useMutation({
    mutationFn: async () => {
      if (!query.data) return;
      await downloadBook(query.data, await api.bookText(query.data.id));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['offline-books'] }),
  });
  const removeDownloadMutation = useMutation({
    mutationFn: () => removeDownloadedBook(bookId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['offline-books'] }),
  });
  // Reset has its visible home here (design 4a, correction 6); the shelf's long-press is only a shortcut to the same alert.
  const resetMutation = useMutation({
    mutationFn: () => api.deleteProgress(bookId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['book', firebaseUser?.uid, bookId] }),
        queryClient.invalidateQueries({ queryKey: ['bookshelf', firebaseUser?.uid] }),
      ]);
    },
    onError: (error) => showNotice({ title: t('Could not reset progress'), message: error instanceof Error ? error.message : t('Try again.'), tone: 'error' }),
  });
  function confirmReset(title: string) {
    Alert.alert(t('Reset reading progress?'), t('{title} will return to the beginning.', { title }), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Reset'), style: 'destructive', onPress: () => resetMutation.mutate() },
    ]);
  }

  if (guest ? !slug : !validBookId || !language) {
    return (
      <Screen contentStyle={styles.center}>
        <Text style={styles.errorTitle}>{t('This book link is invalid.')}</Text>
        <Button onPress={() => router.back()}>{t('Back to library')}</Button>
      </Screen>
    );
  }

  if (query.isLoading || authLoading) {
    return (
      <Screen contentStyle={styles.center}>
        <Text style={styles.loading}>{t('Opening book details…')}</Text>
      </Screen>
    );
  }

  if (isUnavailableInCountry(query.error)) {
    return (
      <Screen scroll={false}>
        <Stack.Screen options={{ title: '' }} />
        <UnavailableInCountry guest={guest} />
      </Screen>
    );
  }

  if (query.isError || !query.data) {
    return (
      <Screen contentStyle={styles.center}>
        <Ionicons name="book-outline" size={42} color={colors.primary} />
        <Text style={styles.errorTitle}>{t('This book would not open.')}</Text>
        <Text style={styles.errorText}>
          {query.error instanceof Error ? query.error.message : t('Please try again.')}
        </Text>
        <Button onPress={() => query.refetch()}>{t('Try again')}</Button>
      </Screen>
    );
  }

  const book = query.data;
  // A member needs a learner in the new reading language. Other editions stay available as companions.
  const readingEditions = book.languageVariants.filter(variant => guest || variant.language === book.language
    || profile?.learners.some(learner => learner.active && learner.language === variant.language));
  const pages = Math.max(1, Math.ceil(book.wordCount / 250));
  const spelling = spellingLabel(book.spelling);
  const respelled = spellingNote(book.spelling, book.spellingUpdated);
  const pitch = bookPitch(book);
  // Open to guests too: anyone who sees the book can say its rights are wrong.
  const reportSlug = book.editionSlug ?? slug;
  const readerParams = { bookId: String(book.id), language: language || book.language, title: book.title, ...(book.editionSlug ? { slug: book.editionSlug } : {}) };
  // The reader's own language, one tap from the top of the page instead of a chip further down.
  const ownCompanion = guest ? undefined : ownLanguageCompanion(book.languageVariants, book.id, book.language, profile?.fluentLangs ?? [],
    getLocales().map((locale) => locale.languageCode?.toUpperCase() ?? ''));

  return (
    <Screen>
      <Stack.Screen options={{ title: book.title, headerRight: guest ? () => <GuestHeaderActions onSignIn={() => setAuth({ kind: 'signin' })} onReadFree={() => setAuth({ kind: 'place', book: book.title })} /> : undefined }} />
      <View style={styles.hero}>
        <BookCover
          title={book.title}
          author={book.author}
          workSlug={book.workSlug}
          coverUrl={book.coverUrl}
          width={126}
          height={184}
        />
        <View style={styles.heroCopy}>
          <Text style={styles.title}>{book.title}</Text>
          {book.originalTitle && <Text style={styles.meta}>{book.originalTitle}</Text>}
          <Byline book={book} />
          <Text style={styles.meta}>{book.publicationYear}</Text>
          {spelling ? <Text style={styles.meta}>{t(spelling)}</Text> : null}
          {respelled ? <Text style={styles.note}>{t(respelled)}</Text> : null}
          {!guest && <Pressable
            disabled={favoriteMutation.isPending}
            onPress={() => favoriteMutation.mutate()}
            style={styles.favorite}>
            <Ionicons
              name={book.favorite ? 'bookmark' : 'bookmark-outline'}
              size={20}
              color={colors.primary}
            />
            <Text style={styles.favoriteText}>
              {book.favorite ? t('Saved to favorites') : t('Save to favorites')}
            </Text>
          </Pressable>}
        </View>
      </View>

      {/* Why to open it, before the button that does: one line, then a short paragraph. A book with neither shows nothing here. */}
      {pitch && (
        <View style={styles.pitch}>
          {!!pitch.hook && <Text style={styles.pitchHook}>{pitch.hook}</Text>}
          {!!pitch.whyRead && <Text style={styles.pitchText}>{pitch.whyRead}</Text>}
        </View>
      )}

      <Button onPress={() => router.push({ pathname: '/reader/[bookId]', params: readerParams })}>
        {guest
          ? devicePosition > 0 ? t('Continue reading') : t('Start reading')
          : book.progressPercentage ? t('Continue at {percentage}%', { percentage: book.progressPercentage }) : t('Start reading')}
      </Button>
      {ownCompanion?.editionSlug && (
        <Button variant="secondary" onPress={() => router.push({ pathname: '/reader/[bookId]', params: { ...readerParams, parallel: ownCompanion.editionSlug! } })}>
          {t('Read with {language}', { language: languageName(ownCompanion.language) })}
        </Button>
      )}

      {guest ? null : downloaded ? (
        <View style={styles.downloadRow}>
          <View style={styles.downloadCopy}>
            <Ionicons name="checkmark-circle" size={20} color={colors.success} />
            <Text style={styles.downloadText}>{t('Available offline · {size}', { size: formattedDownloadSize(downloaded.size) })}</Text>
          </View>
          <Pressable disabled={removeDownloadMutation.isPending} onPress={() => removeDownloadMutation.mutate()} hitSlop={8}>
            <Text style={styles.removeDownload}>{t('Remove')}</Text>
          </Pressable>
        </View>
      ) : (
        <Button variant="secondary" loading={downloadMutation.isPending} onPress={() => downloadMutation.mutate()}>
          {t('Download for offline reading')}
        </Button>
      )}
      {(downloadMutation.isError || removeDownloadMutation.isError) && (
        <Text accessibilityRole="alert" style={styles.downloadError}>
          {(downloadMutation.error || removeDownloadMutation.error) instanceof Error
            ? (downloadMutation.error || removeDownloadMutation.error)?.message
            : t('The offline copy could not be changed.')}
        </Text>
      )}

      <Card>
        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statValue}>
              {book.cefrLevel}
            </Text>
            <Text style={styles.statLabel}>{t('Level')}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.stat}>
            <Text style={styles.statValue}>{pages}</Text>
            <Text style={styles.statLabel}>{t('Est. pages')}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.stat}>
            <Text style={styles.statValue}>{languageName(book.language)}</Text>
            <Text style={styles.statLabel}>{t('Language')}</Text>
          </View>
        </View>
      </Card>

      <Card>
        {guest ? (
          <GuestParallelRow
            book={book}
            onOpenParallel={(parallel) => router.push({ pathname: '/reader/[bookId]', params: { ...readerParams, parallel } })}
            onRequest={(target) => setAuth({ kind: 'translation', book: book.title, language: target })}
          />
        ) : (
          <AlignmentRow
            book={book}
            onOpenParallel={(parallel) => router.push({ pathname: '/reader/[bookId]', params: { ...readerParams, parallel } })}
          />
        )}
        {readingEditions.length > 1 && (
          <>
            <Text style={styles.sectionTitle}>{t('Read it in')}</Text>
            <View style={styles.variants}>
              {readingEditions.map((variant) => (
                <Pressable
                  key={`${variant.id}-${variant.language}`}
                  onPress={() =>
                    router.replace({
                      pathname: '/book/[bookId]',
                      params: { bookId: String(variant.id), language: variant.language, ...(variant.editionSlug ? { slug: variant.editionSlug } : {}) },
                    })
                  }
                  style={[
                    styles.variant,
                    variant.id === book.id && styles.variantActive,
                  ]}>
                  <Text
                    style={[
                      styles.variantText,
                      variant.id === book.id && styles.variantTextActive,
                    ]}>
                    {editionLabel(variant)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </Card>

      <WordsNeeded book={book} />
      <Connections id={book.id} />
      <BookDiscovery book={book} />

      {book.translator && (
        <Card>
          <Text style={styles.sectionTitle}>{t('Translation')}</Text>
          <Text style={styles.translator}>{t('Translated by {translator}', { translator: book.translator })}</Text>
        </Card>
      )}

      {chaptersQuery.data && chaptersQuery.data.length > 0 && (
        <Contents chapters={chaptersQuery.data} onOpen={(sequence) => router.push({ pathname: '/reader/[bookId]', params: { ...readerParams, chapter: String(sequence) } })} />
      )}
      {!guest && !!book.progressPercentage && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: resetMutation.isPending }}
          disabled={resetMutation.isPending}
          onPress={() => confirmReset(book.title)}
          style={({ pressed }) => [styles.resetAction, pressed && styles.resetActionPressed]}>
          <Text style={styles.resetActionText}>{t('Reset reading progress')}</Text>
        </Pressable>
      )}

      {!!reportSlug && (
        <Pressable accessibilityRole="button" onPress={() => setReporting(true)} style={({ pressed }) => [styles.rightsAction, pressed && styles.resetActionPressed]}>
          <Text style={styles.rightsActionText}>{t('Report a problem with this book’s rights')}</Text>
        </Pressable>
      )}

      <AuthSheet reason={auth} onClose={() => setAuth(null)} onSignedIn={() => setAuth(null)} />
      {!!reportSlug && (
        <RightsReportSheet visible={reporting} onClose={() => setReporting(false)} editionSlug={reportSlug} bookTitle={book.title} guest={guest} />
      )}
    </Screen>
  );
}

/**
 * What each edition in this language asks of a reader, counted: the same share of the text for
 * every row, one bar each against the edition that needs the most words.
 */
function WordsNeeded({ book }: { book: BookDetails }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const counted = book.vocabulary;
  const editions = book.languageVariants.filter((variant) => variant.language === book.language);
  const rows = counted ? compareVocabulary(editions) : null;
  if (!counted || !rows) return null;
  const facts = [
    t('{words} words', { words: roundWords(counted.words).toLocaleString() }),
    t('{headwords} different ones', { headwords: roundWords(counted.headwords).toLocaleString() }),
    ...(counted.sentenceWords === null ? [] : [t('about {count} words a sentence', { count: Math.round(counted.sentenceWords) })]),
  ];
  return (
    <Card>
      <Text style={styles.sectionTitle}>{t('Words you need')}</Text>
      {rows.map((row) => {
        const current = row.edition.id === book.id;
        return (
          <View key={row.edition.id} accessible style={styles.wordsRow}>
            <View style={styles.wordsHead}>
              <Text style={[styles.wordsLabel, current && styles.wordsCurrent]}>{editionLabel(row.edition)}</Text>
              <Text style={[styles.wordsLabel, current && styles.wordsCurrent]}>{`${row.words.toLocaleString()}${row.beyond ? '+' : ''}`}</Text>
            </View>
            {rows.length > 1 && (
              <View style={styles.wordsTrack}>
                <View style={[styles.wordsBar, current && styles.wordsBarCurrent, { width: `${Math.round(row.share * 100)}%` }]} />
              </View>
            )}
          </View>
        );
      })}
      <Text style={styles.wordsNote}>
        {t('With that many of the most common {language} words you know {percent}% of the text, not counting names.', { language: languageName(book.language), percent: KNOWN_PERCENT })}
      </Text>
      <Text style={styles.wordsNote}>{facts.join(' · ')}</Text>
    </Card>
  );
}

/**
 * The contents under the parallel row (J1): number, title, one line of description and the
 * chapter's estimate in mono. Eight rows, then the rest in place. A row opens the reader there;
 * a chapter cut by size opens onto its parts first.
 */
function Contents({ chapters, onOpen }: { chapters: ChapterEnrichment[]; onOpen(sequence: number): void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [all, setAll] = useState(false);
  const [toggled, setToggled] = useState<Record<number, boolean>>({});
  const rangeOf = (some: ChapterEnrichment[]) =>
    chapterLevelRange(some.map((row) => ({ index: row.sequence - 1, anchor: `chapter-${row.sequence}`, title: row.title })), some);
  const range = rangeOf(chapters);
  const groups = groupChapters(chapters, (row) => row.part);
  const rows = all ? groups : groups.slice(0, 8);
  return (
    <View style={styles.contents}>
      <View style={styles.contentsHead}>
        <Text style={styles.contentsEyebrow}>{t('CONTENTS')}</Text>
        {!!range && <Text style={styles.contentsRange}>{range}</Text>}
      </View>
      {rows.map((group) => {
        const opening = group.parts[0];
        const inParts = group.parts.length > 1;
        const open = inParts && (toggled[group.number] ?? groups.length === 1);
        const complete = opening.analysisStatus === 'complete';
        const description = complete && !open ? opening.descriptions.join(' ') : '';
        return (
          <Fragment key={group.number}>
            <Pressable accessibilityRole="button" accessibilityState={inParts ? { expanded: open } : undefined}
              onPress={() => inParts ? setToggled((current) => ({ ...current, [group.number]: !open })) : onOpen(opening.sequence)}
              style={({ pressed }) => [styles.contentsRow, pressed && styles.contentsRowPressed]}>
              <Text style={styles.contentsNumber}>{group.number}</Text>
              <View style={styles.contentsCopy}>
                <Text style={[styles.contentsTitle, !description && !inParts && styles.contentsTitleFront]}>{groupTitle(group, t)}</Text>
                {!!description && <Text style={styles.contentsDescription} numberOfLines={1}>{description}</Text>}
              </View>
              {inParts && <Text style={styles.contentsParts}>{t('{count, plural, one {# part} other {# parts}}', { count: group.parts.length })} {open ? '▴' : '▾'}</Text>}
              <Text style={styles.contentsLevel}>{(inParts ? rangeOf(group.parts) : opening.cefrEstimate) ?? (complete ? '' : '–')}</Text>
            </Pressable>
            {open && group.parts.map((part, index) => (
              <Pressable key={part.sequence} accessibilityRole="button" onPress={() => onOpen(part.sequence)}
                style={({ pressed }) => [styles.contentsPart, pressed && styles.contentsRowPressed]}>
                <Text style={styles.contentsPartName}>{t('Part {number}', { number: index + 1 })}</Text>
                <Text style={styles.contentsPartText} numberOfLines={1}>{part.descriptions.join(' ')}</Text>
              </Pressable>
            ))}
          </Fragment>
        );
      })}
      {!all && groups.length > rows.length && (
        <Pressable accessibilityRole="button" onPress={() => setAll(true)} style={styles.contentsMore}>
          <Text style={styles.contentsMoreText}>{t('All {count} sections', { count: groups.length })}</Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * The parallel-text row for a guest: the companions that exist open in one tap; asking for a new
 * one is keeping, so the chip opens the auth screens and returns here.
 */
function GuestParallelRow({ book, onOpenParallel, onRequest }: { book: BookDetails; onOpenParallel(parallel: string): void; onRequest(language: string): void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const companions = companionEditions(book.languageVariants, book.id);
  // The ask names a language: the phone's, unless the book is already in it.
  const target = getLocales().map((locale) => locale.languageCode?.toUpperCase() ?? '').find((code) => code && code !== book.language) ?? (book.language === 'EN' ? 'UK' : 'EN');
  const canRequest = !book.languageVariants.some(variant => variant.language === target);
  if (!companions.length && !canRequest) return null;
  return (
    <>
      <Text style={styles.sectionTitle}>{t('Parallel text')}</Text>
      <View style={styles.variants}>
        {companions.map((variant) => (
          <Pressable key={variant.id} accessibilityRole="button" onPress={() => onOpenParallel(variant.editionSlug!)} style={styles.variant}>
            <Text style={styles.variantText}>{editionLabel(variant)}</Text>
          </Pressable>
        ))}
        {canRequest && <Pressable accessibilityRole="button" onPress={() => onRequest(target)} style={[styles.variant, styles.variantAsk]}>
          <Ionicons name="add" size={14} color={colors.primary} />
          <Text style={styles.variantText}>{t('Request a translation')}</Text>
        </Pressable>}
      </View>

    </>
  );
}

const useStyles = createThemedStyles((colors) => ({
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  loading: { color: colors.muted, fontSize: 16 },
  errorTitle: { color: colors.ink, fontSize: 21, fontWeight: '600', textAlign: 'center' },
  errorText: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  hero: { flexDirection: 'row', gap: 18, alignItems: 'flex-start' },
  heroCopy: { flex: 1, gap: 9, paddingTop: 4 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 27, lineHeight: serifLineHeight(27), fontWeight: '600' },
  author: { color: colors.muted, fontFamily: fonts.serif, fontSize: 18 },
  meta: { color: colors.muted, fontWeight: '600' },
  // What we did to the text, said once and quietly under the facts about it.
  note: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  favorite: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingTop: 5 },
  favoriteText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  pitch: { gap: 8 },
  pitchHook: { color: colors.ink, fontFamily: fonts.serif, fontSize: 19, lineHeight: serifLineHeight(19) },
  pitchText: { color: colors.ink, fontFamily: fonts.sans, fontSize: 15, lineHeight: 23 },
  stats: { flexDirection: 'row', alignItems: 'center' },
  stat: { flex: 1, gap: 3, alignItems: 'center' },
  divider: { width: 1, height: 32, backgroundColor: colors.line },
  statValue: { color: colors.ink, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  statLabel: { color: colors.muted, fontSize: 11 },
  sectionTitle: { color: colors.ink, fontSize: 18, fontWeight: '600' },
  variants: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  variant: { borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8, backgroundColor: colors.canvas },
  variantActive: { backgroundColor: colors.primary },
  variantText: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  variantTextActive: { color: colors.onPrimary },
  variantAsk: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, backgroundColor: 'transparent' },
  wordsRow: { gap: 6 },
  wordsHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  wordsLabel: { color: colors.muted, fontSize: 13 },
  wordsCurrent: { color: colors.ink, fontWeight: '600' },
  wordsTrack: { height: 6, overflow: 'hidden', borderRadius: 3, backgroundColor: colors.canvas },
  wordsBar: { height: 6, borderRadius: 3, backgroundColor: colors.primary, opacity: 0.4 },
  wordsBarCurrent: { opacity: 1 },
  wordsNote: { color: colors.muted, fontSize: 12.5, lineHeight: 18 },
  contents: { gap: 2 },
  contentsHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4, paddingBottom: 6 },
  contentsEyebrow: { color: colors.primary, fontSize: 11, fontWeight: '600', letterSpacing: 1.5 },
  contentsRange: { color: colors.muted, fontFamily: fonts.sans, fontSize: 12 },
  contentsRow: { minHeight: 44, flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingHorizontal: 4, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  contentsPart: { minHeight: 44, flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingLeft: 40, paddingRight: 4, paddingVertical: 8 },
  contentsPartName: { minWidth: 44, color: colors.ink, fontSize: 13 },
  contentsPartText: { flex: 1, color: colors.muted, fontSize: 12.5 },
  contentsParts: { color: colors.primary, fontSize: 12 },
  contentsRowPressed: { backgroundColor: colors.accentSoft },
  contentsNumber: { width: 24, color: colors.metadata, fontFamily: fonts.sans, fontSize: 11 },
  contentsCopy: { flex: 1, gap: 2 },
  contentsTitle: { color: colors.ink, fontFamily: fonts.serifRegular, fontSize: 15 },
  contentsTitleFront: { color: colors.muted },
  contentsDescription: { color: colors.muted, fontSize: 12.5 },
  contentsLevel: { minWidth: 18, color: colors.muted, fontFamily: fonts.sans, fontSize: 11, textAlign: 'right' },
  contentsMore: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  contentsMoreText: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  translator: { color: colors.primary, fontSize: 14, fontStyle: 'italic' },
  resetAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  resetActionPressed: { opacity: 0.7 },
  resetActionText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  rightsAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  rightsActionText: { color: colors.muted, fontSize: 12.5, textDecorationLine: 'underline' },
  downloadRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderRadius: 20, paddingHorizontal: 15, backgroundColor: colors.successSoft },
  downloadCopy: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  downloadText: { flex: 1, color: colors.ink, fontSize: 13, fontWeight: '600' },
  removeDownload: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  downloadError: { color: colors.danger, fontSize: 12, lineHeight: 18, textAlign: 'center' },
}));
