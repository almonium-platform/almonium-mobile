import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';

import { LoadingMark } from '@/components/loading-mark';
import { AuthSheet, type AuthReason } from '@/components/auth-sheet';
import { LibraryLink, openEdition, useDirectory } from '@/components/book-connections';
import { BookCover } from '@/components/book-cover';
import { Chip } from '@/components/library-controls';
import { Screen } from '@/components/screen';
import { WantButton } from '@/components/want-button';
import { api } from '@/src/api';
import { sampleLabel } from '@/src/book-sample';
import { useAuth } from '@/src/auth-context';
import { config } from '@/src/config';
import { lifeOf, openingLanguage, sequence, shelfLanguages, shelfRow, startingPoint, type Volume } from '@/src/directory';
import { languageName } from '@/src/languages';
import { useNotice } from '@/src/notice-context';
import { bookHook } from '@/src/book-pitch';
import { editionKind, kindName, pagesOf } from '@/src/shelf';
import { createThemedStyles, fonts, titleLineHeight } from '@/src/theme';
import type { BookSummary } from '@/src/types';

/** An author or a series (as on the web): who it is, one language for the whole shelf, one row a work. */
export default function CollectionScreen() {
  const params = useLocalSearchParams<{ author?: string; series?: string; language?: string }>();
  const directory = useDirectory();
  const shelf = useQuery({ queryKey: ['public-books'], queryFn: api.publicBooks, staleTime: 60000 });
  const [chosen, setChosen] = useState('');
  const [auth, setAuth] = useState<AuthReason | null>(null);
  const { t } = useTranslation();
  const styles = useStyles();
  const { firebaseUser, profile } = useAuth();
  const author = directory.data?.authors.find((entry) => entry.slug === params.author);
  const series = directory.data?.series.find((entry) => entry.slug === params.series);
  const group = author ?? series;
  const books = useMemo(() => shelf.data?.filter((book) => group?.works.includes(book.workSlug)) ?? [], [shelf.data, group]);
  const languages = shelfLanguages(books);
  const language = chosen || openingLanguage(books, [
    params.language ?? '', ...(profile?.learners.filter(learner => learner.active).map(learner => learner.language) ?? []),
  ]);
  const signIn = () => setAuth({ kind: 'signin' });
  const wanted = useQuery({
    queryKey: ['wanted', firebaseUser?.uid, true], queryFn: () => api.wanted(true),
    enabled: !!firebaseUser && !!series?.volumes?.some((volume) => volume.requestable),
  });
  const requests = wanted.data ? [...wanted.data.beingPrepared, ...wanted.data.queue] : [];
  const ordered = series?.order === 'ordered';
  const rows = group ? sequence(group).map((volume, index) => ({
    volume, number: index + 1, row: volume.workSlug ? shelfRow(volume.workSlug, books, language) : null,
  })) : [];
  // An author's books in the order they were written; a series keeps its own.
  const shown = author ? [...rows].sort((a, b) => (a.row?.book.publicationYear ?? 0) - (b.row?.book.publicationYear ?? 0)) : rows;
  const works = rows.filter(({ row }) => row).length;
  const start = author && works > 1 ? startingPoint(books.filter((book) => book.language === language)) : undefined;
  const life = author ? lifeOf(author.description) : null;
  const sets = author ? directory.data?.series.filter((entry) => entry.works.some((work) => author.works.includes(work))) ?? [] : [];
  const writers = series ? directory.data?.authors.filter((entry) => entry.works.some((work) => series.works.includes(work))) ?? [] : [];

  return (
    <Screen contentStyle={styles.page}>
      <Stack.Screen options={{ title: '' }} />
      {(directory.isPaused && !directory.data) || (shelf.isPaused && !shelf.data) ?
        <Text style={styles.body}>{t('You’re offline.')}</Text> : directory.isPending || shelf.isPending ? <LoadingMark /> : !group || !books.length ? (
        <Text style={styles.body}>{t('This collection is unavailable.')}</Text>
      ) : <>
        <View style={styles.head}>
          <View style={styles.person}>
            {author?.portrait && (
              <Pressable accessibilityRole="link" accessibilityLabel={t('Portrait source on Wikimedia Commons')}
                onPress={() => { if (author.credit) void Linking.openURL(author.credit); }}>
                <Image style={styles.photo} source={{ uri: config.apiBaseUrl + '/public/library/portraits/' + encodeURIComponent(author.portrait) }} />
              </Pressable>
            )}
            <View style={styles.copy}>
              <Text accessibilityRole="header" style={styles.name}>{group.name}</Text>
              {life && <Text style={styles.note}>{[life.role, life.years].filter(Boolean).join(' · ')}</Text>}
              {writers.map((writer) => (
                <Text key={writer.slug} accessibilityRole="link" style={styles.link} onPress={() => router.push({ pathname: '/collection', params: { author: writer.slug } })}>{writer.name}</Text>
              ))}
              <Text style={styles.note}>{t('{count, plural, one {# book on the shelf} other {# books on the shelf}}', { count: works })}</Text>
              {author?.wikidataId && (firebaseUser
                ? <AuthorFollow key={author.wikidataId} person={author.wikidataId} uid={firebaseUser.uid} />
                : <FollowPill label={t('Follow')} onPress={signIn} />)}
            </View>
          </View>
          {!!author?.guide && <Text style={styles.body}>{author.guide}</Text>}
          {series && <Text style={styles.body}>{series.order === 'ordered' ? t('Read these books in order.') :
            series.order === 'independent' ? t('Each book stands on its own, so start with any of them.') : t('Shown in catalogue order. Reading order is unknown.')}</Text>}
          {sets.length > 0 && (
            <View style={styles.sets}>
              {sets.map((set) => (
                <Text key={set.slug} accessibilityRole="link" style={styles.link} onPress={() => router.push({ pathname: '/collection', params: { series: set.slug } })}>
                  {t('{name} series', { name: set.name })} →
                </Text>
              ))}
            </View>
          )}
        </View>

        {languages.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.languages} contentContainerStyle={styles.choices}>
            {languages.map((entry) => (
              <Chip key={entry.language} label={`${languageName(entry.language)} ${entry.count}`} selected={language === entry.language} onPress={() => setChosen(entry.language)} />
            ))}
          </ScrollView>
        )}

        <View>
          {shown.map(({ volume, number, row }) => row
            ? <WorkRow key={volume.workSlug} row={row} number={ordered ? number : null} start={row.editions.some((edition) => edition.id === start?.id)} language={language} />
            : volume.catalogWorkId ? <MissingRow key={volume.catalogWorkId} volume={volume} number={ordered ? number : null}>
              {volume.requestable && (!firebaseUser ? <LibraryLink label={t('Sign in to request this book')} onPress={signIn} />
                : wanted.isPaused && !wanted.data ? <Text style={styles.note}>{t('You’re offline.')}</Text>
                : wanted.isError ? <LibraryLink label={t('Try again')} onPress={() => void wanted.refetch()} />
                : wanted.isPending ? <LoadingMark /> : (
                  <WantButton queueLink catalogWorkId={volume.catalogWorkId} language={language}
                    wanted={requests.some((request) => request.catalogWorkId === volume.catalogWorkId && request.language === language && request.wantedByMe)}
                    labels={{ want: t('Request in {language}', { language: languageName(language) }), wanted: t('Wanted in {language}', { language: languageName(language) }) }} />
                ))}
            </MissingRow> : null)}
        </View>
      </>}
      <AuthSheet reason={auth} onClose={() => setAuth(null)} onSignedIn={() => setAuth(null)} />
    </Screen>
  );
}

function WorkRow({ row: { book, editions }, number, start, language }: { row: { book: BookSummary; editions: BookSummary[] }; number: number | null; start: boolean; language: string }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const hook = bookHook(book);
  const facts = [
    number ? t('Book {number}', { number }) : null,
    book.publicationYear > 0 ? String(book.publicationYear) : null,
    book.wordCount > 0 ? t('{count} pages', { count: pagesOf(book.wordCount) }) : null,
  ].filter(Boolean).join(' · ');
  return (
    <View style={styles.row}>
      <Pressable accessible={false} onPress={() => openEdition(book)} style={!editions.length && styles.absent}>
        <BookCover title={book.title} author={book.author} workSlug={book.workSlug} coverUrl={book.coverUrl} width={72} height={108} />
      </Pressable>
      <View style={styles.copy}>
        <Pressable accessibilityRole="link" onPress={() => openEdition(book)} style={({ pressed }) => [styles.rowCopy, pressed && styles.pressed]}>
          {start && <Text style={styles.start}>{t('A good place to start')}</Text>}
          <Text style={styles.title}>{book.title}</Text>
          <Text style={styles.note}>{facts}</Text>
          {!!hook && <Text style={styles.hook} numberOfLines={3}>{hook}</Text>}
        </Pressable>
        {editions.length ? (
          <View style={styles.editions}>
            {editions.map((edition) => (
              <Pressable key={edition.id} accessibilityRole="link" hitSlop={{ top: 5, bottom: 5 }} onPress={() => openEdition(edition)} style={({ pressed }) => [styles.edition, pressed && styles.pressed]}>
                <Text style={styles.editionText}>
                  {!edition.levelProvisional && <Text style={styles.editionLevel}>{edition.cefrLevel} </Text>}
                  {[kindName(t, editionKind(edition.editionType, edition.isTranslation, edition.literaryRegister)), sampleLabel(t, edition)].filter(Boolean).join(', ')}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <Text style={styles.note}>
            {t('Not in {language} yet.', { language: languageName(language) })}{' '}
            <Text accessibilityRole="link" style={styles.link} onPress={() => openEdition(book)}>{t('Read it in {language}', { language: languageName(book.language) })}</Text>
          </Text>
        )}
      </View>
    </View>
  );
}

function MissingRow({ volume, number, children }: { volume: Volume; number: number | null; children: React.ReactNode }) {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <View style={styles.gap} />
      <View style={[styles.copy, styles.rowCopy]}>
        <Text style={[styles.title, styles.missing]}>{volume.title}</Text>
        <Text style={styles.note}>{[number ? t('Book {number}', { number }) : null, t('Not on the shelf yet')].filter(Boolean).join(' · ')}</Text>
        {children}
      </View>
    </View>
  );
}

function FollowPill({ label, selected = false, busy = false, onPress }: { label: string; selected?: boolean; busy?: boolean; onPress(): void }) {
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected, busy }} disabled={busy} hitSlop={6} onPress={onPress} style={({ pressed }) => [styles.follow, selected && styles.following, (pressed || busy) && styles.pressed]}>
      <Text style={styles.followText}>{label}</Text>
    </Pressable>
  );
}

function AuthorFollow({ person, uid }: { person: string; uid: string }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const notice = useNotice();
  const client = useQueryClient();
  const queryKey = ['author-follows', uid];
  const query = useQuery({ queryKey, queryFn: api.following });
  const following = query.data?.includes(person) ?? false;
  const update = useMutation({
    mutationFn: (follow: boolean) => api.followAuthor(person, follow),
    onSuccess: (_, follow) => {
      if (follow) notice({ title: t('You’ll be notified when a new book arrives.'), tone: 'success' });
      return client.invalidateQueries({ queryKey });
    },
    onError: () => notice({ title: t('Something went wrong. Try again.'), tone: 'error' }),
  });
  if (query.isPaused && !query.data) return <Text style={styles.note}>{t('You’re offline.')}</Text>;
  if (query.isError) return <LibraryLink label={t('Try again')} onPress={() => void query.refetch()} />;
  return <FollowPill label={following ? t('Following') : t('Follow')} selected={following} busy={query.isPending || update.isPending} onPress={() => update.mutate(!following)} />;
}

const useStyles = createThemedStyles((colors) => ({
  page: { padding: 16, gap: 20 },
  head: { gap: 14 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  photo: { width: 96, height: 120, borderRadius: 12, backgroundColor: colors.accentSoft },
  copy: { flex: 1, gap: 6 },
  rowCopy: { gap: 4 },
  name: { color: colors.ink, fontFamily: fonts.serif, fontSize: 24, lineHeight: titleLineHeight(24) },
  body: { color: colors.ink, fontSize: 15, lineHeight: 23 },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  link: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 14, lineHeight: 20 },
  sets: { gap: 8 },
  follow: { alignSelf: 'flex-start', minHeight: 34, justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 14, marginTop: 2, backgroundColor: colors.surface },
  following: { borderColor: colors.primary, backgroundColor: colors.accentSoft },
  followText: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 13 },
  languages: { marginHorizontal: -16, flexGrow: 0 },
  choices: { gap: 8, paddingHorizontal: 16 },
  row: { flexDirection: 'row', gap: 14, paddingVertical: 16, borderTopWidth: 1, borderTopColor: colors.border },
  absent: { opacity: 0.45 },
  gap: { width: 72, height: 108, borderRadius: 4, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border },
  start: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 12 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 17, lineHeight: titleLineHeight(17) },
  missing: { color: colors.muted },
  hook: { color: colors.muted, fontFamily: fonts.serifItalic, fontSize: 14, lineHeight: 20 },
  editions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 2 },
  edition: { minHeight: 32, justifyContent: 'center', borderRadius: 8, paddingHorizontal: 7, backgroundColor: colors.accentSoft },
  editionText: { color: colors.primary, fontSize: 12.5 },
  editionLevel: { color: colors.primary, fontFamily: fonts.sansSemibold },
  pressed: { opacity: 0.6 },
}));
