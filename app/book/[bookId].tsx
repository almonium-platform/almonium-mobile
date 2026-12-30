import { LoadingMark } from '@/components/loading-mark';
import { BookDiscovery } from '@/components/book-discovery';
import { Byline, Connections } from '@/components/book-connections';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getLocales } from 'expo-localization';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Pressable, Text, View } from 'react-native';

import { AlignmentRow } from '@/components/alignment-request';
import { AuthSheet, type AuthReason } from '@/components/auth-sheet';
import { GuestHeaderActions } from '@/components/guest-header';
import { RightsReportSheet } from '@/components/rights-report-sheet';
import { BookCover } from '@/components/book-cover';
import { Screen } from '@/components/screen';
import { LevelChip } from '@/components/book-tile';
import { Button, SectionLabel } from '@/components/ui';
import { UnavailableInCountry } from '@/components/unavailable-in-country';
import { ShareToChat } from '@/components/share-to-chat';
import { config } from '@/src/config';
import { api } from '@/src/api';
import { sampleLabel } from '@/src/book-sample';
import { bookPitch } from '@/src/book-pitch';
import { useAuth } from '@/src/auth-context';
import { isUnavailableInCountry } from '@/src/http-errors';
import { languageName } from '@/src/languages';
import { useShelfAction } from '@/src/use-shelf-action';
import { spellingLabel, spellingNote } from '@/src/edition-spelling';
import { downloadBook, downloadedBooks, formattedDownloadSize, removeDownloadedBook } from '@/src/offline-books';
import { createThemedStyles, fonts, titleLineHeight, useTheme } from '@/src/theme';
import { editionKind, kindName, pagesOf } from '@/src/shelf';
import { isUuid } from '@/src/uuid';
import { readGuestProgress } from '@/src/guest';
import { chapterLevelRange, type ChapterEnrichment } from '@/src/reader-chapters';
import { groupChapters, groupTitle } from '@/src/chapter-outline';
import { byCefrLevel, companionEditions, originalEditionLink, ownLanguageCompanion, translatedEditions, translationCredit } from '@/src/reader-editions';
import type { BookDetails, BookEditionVariant } from '@/src/types';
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
  // Without an account the book is its public edition: addressed by slug, read without a token.
  const guest = !authLoading && !firebaseUser;
  const slug = params.slug;
  const language =
    params.language ||
    profile?.learners.find((learner) => learner.active)?.language ||
    '';

  const publicEdition = guest || (!!slug && !!profile && !profile.learners.some(learner => learner.language === language));
  const [auth, setAuth] = useState<AuthReason | null>(null);
  const [devicePosition, setDevicePosition] = useState(0);
  const [reporting, setReporting] = useState(false);
  useEffect(() => {
    if (guest && slug) void readGuestProgress(slug).then(setDevicePosition);
  }, [guest, slug]);
  const query = useQuery({
    queryKey: publicEdition ? ['public-book', slug] : ['book', firebaseUser?.uid, bookId, language],
    queryFn: () => (publicEdition ? api.publicBook(slug!) : api.book(bookId, language)),
    enabled: publicEdition ? Boolean(slug) : Boolean(firebaseUser) && validBookId && Boolean(language),
  });

  const shelf = useShelfAction(language);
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
  function confirmRemoveDownload() {
    Alert.alert(t('Remove the offline copy?'), t('The book stays on your shelf and needs a connection to open.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Remove'), style: 'destructive', onPress: () => removeDownloadMutation.mutate() },
    ]);
  }
  function confirmReset(title: string) {
    Alert.alert(t('Reset reading progress?'), t('{title} will return to the beginning.', { title }), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Reset'), style: 'destructive', onPress: () => shelf.mutate({ id: bookId, action: 'RESET' }) },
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
        <LoadingMark size={48} accessibilityLabel={t('Opening book details…')} />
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

  if (query.isPaused && !query.data) {
    return <Screen contentStyle={styles.center}><Text style={styles.errorText}>{t('You’re offline.')}</Text></Screen>;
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
  // Editions in this language are the rows of one list. Another language is a chip under it, for a member only
  // when it is one they learn; the rest stay available as companions.
  const others = book.languageVariants.filter((variant) => variant.language !== book.language
    && (guest || profile?.learners.some((learner) => learner.active && learner.language === variant.language)));
  const openWebEdition = (editionSlug: string) => void Linking.openURL(`${config.webBaseUrl}/books/${encodeURIComponent(editionSlug)}`);
  const originalLink = originalEditionLink(book, others);
  const originalTitle = book.originalTitle !== book.title ? book.originalTitle : null;
  const openVariant = (variant: BookEditionVariant) => router.replace({
    pathname: '/book/[bookId]',
    params: { bookId: String(variant.id), language: variant.language, ...(variant.editionSlug ? { slug: variant.editionSlug } : {}) },
  });
  const spelling = spellingLabel(book.spelling);
  const respelled = spellingNote(book.spelling, book.spellingUpdated);
  const pitch = bookPitch(book);
  const credit = translationCredit(t, book);
  // Open to guests too: anyone who sees the book can say its rights are wrong.
  const reportSlug = book.editionSlug ?? slug;
  const readerParams = { bookId: String(book.id), language: language || book.language, title: book.title, ...(book.editionSlug ? { slug: book.editionSlug } : {}) };
  // The reader's own language, one tap from the top of the page instead of a chip further down.
  const ownCompanion = guest ? undefined : ownLanguageCompanion(book.languageVariants, book.id, book.language, profile?.fluentLangs ?? [],
    getLocales().map((locale) => locale.languageCode?.toUpperCase() ?? ''));

  return (
    <Screen contentStyle={styles.page}>
      <Stack.Screen options={{ title: '', headerRight: () => guest ? <View style={styles.headerGuest}><GuestHeaderActions onSignIn={() => setAuth({ kind: 'signin' })} /></View> : publicEdition ? null : (
        <Pressable accessibilityRole="button" accessibilityState={{ selected: book.favorite }} accessibilityLabel={book.favorite ? t('Saved to favorites') : t('Save to favorites')}
          disabled={favoriteMutation.isPending} onPress={() => favoriteMutation.mutate()} style={({ pressed }) => [styles.headerAction, pressed && styles.pressed]}>
          <Ionicons name={book.favorite ? 'bookmark' : 'bookmark-outline'} size={22} color={colors.primary} />
        </Pressable>
      ) }} />
      <View style={styles.hero}>
        <BookCover title={book.title} author={book.author} workSlug={book.workSlug} coverUrl={book.coverUrl} width={104} height={156} />
        <View style={styles.heroCopy}>
          <Text style={styles.title}>{book.title}</Text>
          {originalLink ? (
            <Pressable accessibilityRole="link" style={({ pressed }) => [styles.originalLink, pressed && styles.pressed]}
              onPress={() => originalLink.native ? openVariant(originalLink.original)
                : openWebEdition(originalLink.original.editionSlug!)}>
              <Text style={styles.originalTitle}>{originalTitle || [languageName(originalLink.original.language), t('Original')].join(' · ')}</Text>
            </Pressable>
          ) : originalTitle ? <Text style={styles.meta}>{originalTitle}</Text> : null}
          <Byline book={book} />
          <View style={styles.facts}>
            <LevelChip>{book.cefrLevel}</LevelChip>
            {!!book.sample && <Text style={styles.meta}>{book.sample.oneStory
              ? t('{count, plural, one {One story from this book} other {# stories from this book}}', { count: book.sample.chapters })
              : t('{count, plural, one {First chapter of {of}} other {First # chapters of {of}}}', { count: book.sample.chapters, of: book.sample.of })}</Text>}
            <Text style={styles.meta}>{[languageName(book.language), t('{count} pages', { count: pagesOf(book.wordCount) }), book.publicationYear || null].filter(Boolean).join(' · ')}</Text>
          </View>
          {credit ? <Text style={styles.meta}>{credit}</Text> : null}
        </View>
      </View>

      {!!profile && !!reportSlug && <ShareToChat url={`${config.webBaseUrl}/books/${reportSlug}`} />}
      <View style={styles.actions}>
        <Button onPress={() => router.push({ pathname: '/reader/[bookId]', params: readerParams })}>
          {guest
            ? devicePosition > 0 ? t('Continue reading') : t('Start reading')
            : book.progressPercentage ? t('Continue at {percentage}%', { percentage: book.progressPercentage }) : t('Start reading')}
        </Button>
        {!guest && (
          <View style={styles.quietActions}>
            {!publicEdition && <QuietAction icon={book.onShelf ? 'remove-circle-outline' : 'add-circle-outline'}
              label={book.onShelf ? t('Remove from shelf') : t('Add to shelf')} disabled={shelf.isPending}
              onPress={() => shelf.mutate({ id: book.id, action: book.onShelf ? 'REMOVE' : 'ADD' })} />}
            {ownCompanion?.editionSlug && (
              <QuietAction icon="language-outline" label={t('Read with {language}', { language: languageName(ownCompanion.language) })}
                onPress={() => router.push({ pathname: '/reader/[bookId]', params: { ...readerParams, parallel: ownCompanion.editionSlug! } })} />
            )}
            {downloaded ? (
              <QuietAction icon="checkmark-circle" label={t('Offline · {size}', { size: formattedDownloadSize(downloaded.size) })} hint={t('Removes the offline copy')}
                disabled={removeDownloadMutation.isPending} onPress={() => confirmRemoveDownload()} />
            ) : (
              <QuietAction icon="download-outline" label={downloadMutation.isPending ? t('Downloading…') : t('Download')} disabled={downloadMutation.isPending} onPress={() => downloadMutation.mutate()} />
            )}
          </View>
        )}
        {(downloadMutation.isError || removeDownloadMutation.isError) && (
          <Text accessibilityRole="alert" style={styles.downloadError}>
            {(downloadMutation.error || removeDownloadMutation.error) instanceof Error
              ? (downloadMutation.error || removeDownloadMutation.error)?.message
              : t('The offline copy could not be changed.')}
          </Text>
        )}
      </View>

      {/* Why to open it: one line, then a short paragraph. A book with neither shows nothing here. */}
      {pitch && (
        <View style={styles.pitch}>
          {!!pitch.hook && <Text style={styles.pitchHook}>{pitch.hook}</Text>}
          {!!pitch.whyRead && <Text style={styles.pitchText}>{pitch.whyRead}</Text>}
        </View>
      )}

      <Editions book={book} others={others} onOpen={openVariant} onOpenWeb={openWebEdition}
        note={[spelling ? t(spelling) : null, respelled ? t(respelled) : null].filter(Boolean).join(' · ')} />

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

      {chaptersQuery.data && chaptersQuery.data.length > 0 && (
        <Contents chapters={chaptersQuery.data} onOpen={(sequence) => router.push({ pathname: '/reader/[bookId]', params: { ...readerParams, chapter: String(sequence) } })} />
      )}
      <BookDiscovery book={book} />
      <Connections id={book.id} />

      {!guest && !!book.progressPercentage && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: shelf.isPending }}
          disabled={shelf.isPending}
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

function QuietAction({ icon, label, hint, disabled, onPress }: { icon: ComponentProps<typeof Ionicons>['name']; label: string; hint?: string; disabled?: boolean; onPress(): void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityHint={hint} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.quietAction, (pressed || disabled) && styles.pressed]}>
      <Ionicons name={icon} size={17} color={colors.primary} />
      <Text style={styles.quietActionText} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/**
 * One list to choose an edition from (as on the web's book page): what it is, its level and the words it asks
 * for. The bars compare the editions with each other, so an only edition has its figure and no bar.
 */
function Editions({ book, others, note, onOpen, onOpenWeb }: {
  book: BookDetails; others: BookEditionVariant[]; note: string;
  onOpen(variant: BookEditionVariant): void; onOpenWeb(slug: string): void;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { data: shelf } = useQuery({ queryKey: ['public-books'], queryFn: api.publicBooks, staleTime: 10 * 60_000 });
  const translations = translatedEditions(book, shelf ?? []);
  const also = others.filter(variant => !translations.some(edition => edition.id === variant.id));
  const here = book.languageVariants.filter((variant) => variant.language === book.language);
  const own: BookEditionVariant = here.find((variant) => variant.id === book.id) ?? book;
  const editions = here.some((variant) => variant.id === book.id) ? here : [own, ...here];
  const counted = compareVocabulary(editions);
  const rows = [...editions].sort(byCefrLevel);
  const facts = book.vocabulary ? [
    t('{words} words', { words: roundWords(book.vocabulary.words).toLocaleString() }),
    t('{headwords} different ones', { headwords: roundWords(book.vocabulary.headwords).toLocaleString() }),
    ...(book.vocabulary.sentenceWords === null ? [] : [t('about {count} words a sentence', { count: Math.round(book.vocabulary.sentenceWords) })]),
  ].join(' · ') : '';
  if (rows.length < 2 && !counted && !translations.length && !also.length && !note) return null;
  return (
    <View style={styles.block}>
      {(rows.length > 1 || counted) && (
        <View>
          <View style={styles.editionHead}>
            <SectionLabel>{rows.length > 1 ? t('Edition') : t('Words you need')}</SectionLabel>
            {rows.length > 1 && !!counted && <SectionLabel>{t('Words you need')}</SectionLabel>}
          </View>
          {rows.map((edition) => {
            const current = edition.id === book.id;
            const row = counted?.find((entry) => entry.edition.id === edition.id);
            return (
              <Pressable key={edition.id} accessibilityRole="button" accessibilityState={{ selected: current }} disabled={current} onPress={() => onOpen(edition)}
                style={({ pressed }) => [styles.edition, current && rows.length > 1 && styles.editionOn, pressed && styles.pressed]}>
                <Text style={[styles.editionName, current && styles.editionTextOn]} numberOfLines={2}>{[kindName(t, editionKind(edition.editionType, false, edition.literaryRegister)), sampleLabel(t, edition)].filter(Boolean).join(', ')}</Text>
                <Text style={styles.editionLevel}>{edition.cefrLevel}</Text>
                <View style={styles.editionTrack}>
                  {!!row && rows.length > 1 && <View style={[styles.editionBar, current && styles.editionBarOn, { width: `${Math.round(row.share * 100)}%` }]} />}
                </View>
                <Text style={[styles.editionWords, current && styles.editionTextOn]}>{row ? `${row.words.toLocaleString()}${row.beyond ? '+' : ''}` : ''}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {!!counted && (
        <Text style={styles.note}>
          {t('With that many of the most common {language} words you know {percent}% of the text, not counting names.', { language: languageName(book.language), percent: KNOWN_PERCENT })}
        </Text>
      )}
      {!!(facts || note) && <Text style={styles.note}>{[facts, note].filter(Boolean).join('\n')}</Text>}
      {translations.length > 0 && (
        <View>
          <SectionLabel>{t('Translations')}</SectionLabel>
          {translations.map(edition => {
            const native = others.find(variant => variant.id === edition.id);
            return (
              <Pressable key={edition.id} accessibilityRole="link" onPress={() => native ? onOpen(native) : onOpenWeb(edition.editionSlug)}
                style={({ pressed }) => [styles.edition, pressed && styles.pressed]}>
                <Text style={styles.editionName}>{languageName(edition.language)}</Text>
                <Text style={styles.editionLevel}>{edition.cefrLevel ?? '—'}</Text>
                <Text style={styles.translationTitle}>{edition.title}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {also.length > 0 && (
        <View style={styles.also}>
          <SectionLabel>{t('Also in')}</SectionLabel>
          <View style={styles.variants}>
            {also.map((variant) => (
              <Pressable key={variant.id} accessibilityRole="button" onPress={() => onOpen(variant)} style={({ pressed }) => [styles.variant, pressed && styles.pressed]}>
                <Text style={styles.variantText}>{[languageName(variant.language), variant.cefrLevel, sampleLabel(t, variant)].filter(Boolean).join(' · ')}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </View>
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
  const rows = all ? groups : groups.slice(0, 6);
  return (
    <View style={styles.contents}>
      <View style={styles.contentsHead}>
        <Text style={styles.heading}>{t('Contents')}</Text>
        <Text style={styles.contentsRange}>{[t('{count, plural, one {# section} other {# sections}}', { count: groups.length }), range].filter(Boolean).join(' · ')}</Text>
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
    <View style={styles.also}>
      <SectionLabel>{t('Parallel text')}</SectionLabel>
      <View style={styles.variants}>
        {companions.map((variant) => (
          <Pressable key={variant.id} accessibilityRole="button" onPress={() => onOpenParallel(variant.editionSlug!)} style={({ pressed }) => [styles.variant, pressed && styles.pressed]}>
            <Text style={styles.variantText}>{companions.some((other) => other.id !== variant.id && other.language === variant.language) ? [languageName(variant.language), variant.cefrLevel].filter(Boolean).join(' · ') : languageName(variant.language)}</Text>
          </Pressable>
        ))}
        {canRequest && <Pressable accessibilityRole="button" onPress={() => onRequest(target)} style={({ pressed }) => [styles.variant, styles.variantAsk, pressed && styles.pressed]}>
          <Ionicons name="add" size={14} color={colors.primary} />
          <Text style={styles.variantText}>{t('Request a translation')}</Text>
        </Pressable>}
      </View>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  errorTitle: { color: colors.ink, fontSize: 21, fontWeight: '600', textAlign: 'center' },
  errorText: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  page: { padding: 16, gap: 24 },
  headerGuest: { paddingRight: 16 },
  headerAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  hero: { flexDirection: 'row', gap: 18, alignItems: 'center' },
  heroCopy: { flex: 1, gap: 6 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 22, lineHeight: titleLineHeight(22) },
  facts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 },
  originalLink: { minHeight: 44, justifyContent: 'center' },
  originalTitle: { color: colors.primary, fontSize: 15, textDecorationLine: 'underline' },
  meta: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  actions: { gap: 6 },
  quietActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 22 },
  quietAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7 },
  quietActionText: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 14 },
  pitch: { gap: 7 },
  pitchHook: { color: colors.ink, fontFamily: fonts.serif, fontSize: 18, lineHeight: titleLineHeight(18) },
  pitchText: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  heading: { color: colors.ink, fontFamily: fonts.serif, fontSize: 20, lineHeight: titleLineHeight(20) },
  block: { gap: 10 },
  also: { gap: 10 },
  editionHead: { flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 4 },
  edition: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: -10, paddingHorizontal: 10, borderRadius: 8 },
  translationTitle: { flex: 1, color: colors.primary, fontFamily: fonts.serif, fontSize: 15 },
  editionOn: { backgroundColor: colors.accentSoft },
  editionName: { width: 104, color: colors.ink, fontSize: 14 },
  editionTextOn: { color: colors.primary, fontFamily: fonts.sansSemibold },
  editionLevel: { width: 26, color: colors.muted, fontFamily: fonts.sansSemibold, fontSize: 12 },
  editionTrack: { flex: 1, height: 4, overflow: 'hidden', borderRadius: 2 },
  editionBar: { height: 4, borderRadius: 2, backgroundColor: colors.primary, opacity: 0.4 },
  editionBarOn: { opacity: 1 },
  editionWords: { minWidth: 52, color: colors.ink, fontSize: 14, textAlign: 'right' },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  variants: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  variant: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  variantAsk: { borderStyle: 'dashed', backgroundColor: 'transparent' },
  variantText: { color: colors.ink, fontFamily: fonts.sansMedium, fontSize: 13 },
  contents: { gap: 2 },
  contentsHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingBottom: 6 },
  contentsRange: { color: colors.muted, fontFamily: fonts.sans, fontSize: 12 },
  contentsRow: { minHeight: 44, flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.line },
  contentsPart: { minHeight: 44, flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingLeft: 40, paddingRight: 4, paddingVertical: 8 },
  contentsPartName: { minWidth: 44, color: colors.ink, fontSize: 13 },
  contentsPartText: { flex: 1, color: colors.muted, fontSize: 13 },
  contentsParts: { color: colors.primary, fontSize: 12 },
  contentsRowPressed: { backgroundColor: colors.accentSoft },
  contentsNumber: { width: 20, color: colors.metadata, fontFamily: fonts.sans, fontSize: 11 },
  contentsCopy: { flex: 1, gap: 2 },
  contentsTitle: { color: colors.ink, fontFamily: fonts.serif, fontSize: 15 },
  contentsTitleFront: { color: colors.muted },
  contentsDescription: { color: colors.muted, fontSize: 13 },
  contentsLevel: { minWidth: 18, color: colors.muted, fontFamily: fonts.sans, fontSize: 11, textAlign: 'right' },
  contentsMore: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  contentsMoreText: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  resetAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  resetActionPressed: { opacity: 0.7 },
  resetActionText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  rightsAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  rightsActionText: { color: colors.muted, fontSize: 13, textDecorationLine: 'underline' },
  downloadError: { color: colors.danger, fontSize: 12, lineHeight: 18, textAlign: 'center' },
}));
