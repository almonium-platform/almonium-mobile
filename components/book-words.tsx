import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BookCover } from '@/components/book-cover';
import { LoadingMark } from '@/components/loading-mark';
import { Body, Button, SectionLabel } from '@/components/ui';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth-context';
import { savedChapters, type BookWord, type ReviewBook } from '@/src/book-words';
import { passageOf } from '@/src/reader-passage';
import { createThemedStyles, fonts, titleLineHeight } from '@/src/theme';

export function useBookWords(language: string, bookId?: string) {
  const { firebaseUser } = useAuth();
  return useQuery({
    queryKey: ['book-words', firebaseUser?.uid, language, bookId],
    queryFn: () => api.bookWords(language, bookId!),
    enabled: Boolean(firebaseUser && language && bookId),
    staleTime: 0,
  });
}

export function BookPractice({ words, onDone }: { words: BookWord[]; onDone(): void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(false);
  const word = words[index];
  if (!word) return null;
  return (
    <View style={styles.stack} accessibilityLiveRegion="polite">
      <Body muted>{t('Practice · {position} of {total} · Your schedule stays the same', { position: index + 1, total: words.length })}</Body>
      <Text style={styles.title}>{word.entry}</Text>
      {!!word.context && <Text style={styles.sentence}>{word.context}</Text>}
      {shown ? (
        <>
          <Body>{word.meaning}</Body>
          {index + 1 < words.length && (
            <Button variant="secondary" onPress={() => { setIndex(index + 1); setShown(false); }}>{t('Next word')}</Button>
          )}
        </>
      ) : <Button variant="secondary" onPress={() => setShown(true)}>{t('Show meaning')}</Button>}
      <Button variant="text" onPress={onDone}>{t('Done')}</Button>
    </View>
  );
}

function Chapters({ book, language }: { book: ReviewBook; language: string }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const query = useBookWords(language, book.bookId);
  const [open, setOpen] = useState<number | null>();
  const [practice, setPractice] = useState<BookWord[]>();
  if (query.isError || query.isPaused) return <Button variant="text" onPress={() => query.refetch()}>{t('Retry loading saved words')}</Button>;
  if (!query.data) return <LoadingMark />;
  if (practice) return <BookPractice words={practice} onDone={() => setPractice(undefined)} />;
  return (
    <View>
      {savedChapters(query.data).map(({ chapter, items }) => (
        <View key={chapter ?? 'other'} style={styles.rule}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === chapter }}
            style={styles.row} onPress={() => setOpen(open === chapter ? undefined : chapter)}>
            <Text style={styles.action}>{chapter === null ? t('Other saves') : t('Chapter {number}', { number: chapter })} · {items.length}</Text>
            <Text style={styles.action}>{open === chapter ? '−' : '+'}</Text>
          </Pressable>
          {open === chapter && (
            <>
              <Button variant="text" onPress={() => setPractice(items)}>{t('Practise these words')}</Button>
              {items.map(word => (
                <View key={word.itemId} style={[styles.rule, styles.stack]}>
                  <Text style={styles.title}>{word.entry}</Text>
                  <Body>{word.meaning}</Body>
                  {!!word.context && <Text style={styles.sentence}>{word.context}</Text>}
                  {book.editionSlug && word.sequence != null && (
                    <Button variant="text" onPress={() => router.push({ pathname: '/reader/[bookId]', params: {
                      bookId: book.bookId, slug: book.editionSlug!, language, title: book.title ?? '',
                      chapter: String(word.sequence), passage: passageOf(word.context ?? ''),
                    } })}>{t('Open in book')}</Button>
                  )}
                </View>
              ))}
            </>
          )}
        </View>
      ))}
    </View>
  );
}

export function ReviewBooks({ language, onReview }: { language: string; onReview(id: string): void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { firebaseUser } = useAuth();
  const [selected, setSelected] = useState<string>();
  const books = useQuery({
    queryKey: ['review-books', firebaseUser?.uid, language],
    queryFn: () => api.reviewBooks(language),
    enabled: Boolean(firebaseUser && language),
    staleTime: 0,
  });
  if (books.isError || books.isPaused) return <Button variant="text" onPress={() => books.refetch()}>{t('Retry loading saved words')}</Button>;
  if (books.isLoading) return <LoadingMark />;
  if (!books.data?.length) return null;
  const active = books.data.find(book => book.bookId === selected);
  return (
    <View style={styles.stack}>
      <SectionLabel>{t('Words from your books')}</SectionLabel>
      {(active ? [active] : books.data).map(book => (
        <Pressable key={book.bookId} accessibilityRole="button" accessibilityState={{ expanded: !!active }}
          style={({ pressed }) => [styles.row, styles.rule, pressed && styles.pressed]}
          onPress={() => setSelected(active ? undefined : book.bookId)}>
          <BookCover title={book.title ?? ''} author={book.author ?? ''} workSlug={book.workSlug ?? ''} coverUrl={null} width={54} height={81} />
          <View style={styles.copy}>
            <Text style={styles.title}>{book.title || t('Untitled book')}</Text>
            <Body muted>{t('{saved} saved · {due} due', { saved: book.saved, due: book.due })}</Body>
          </View>
          <Text style={styles.action}>{active ? '−' : '+'}</Text>
        </Pressable>
      ))}
      {active && active.due > 0 && <Button variant="secondary" onPress={() => onReview(active.bookId)}>{t('Review due words')}</Button>}
      {active && <Chapters key={active.bookId} book={active} language={language} />}
    </View>
  );
}

const useStyles = createThemedStyles(colors => ({
  stack: { gap: 10, paddingVertical: 12 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  row: { flexDirection: 'row', gap: 14, alignItems: 'center', justifyContent: 'space-between', minHeight: 46, paddingVertical: 10 },
  copy: { flex: 1, gap: 4 },
  pressed: { opacity: 0.65 },
  title: { fontFamily: fonts.serif, color: colors.ink, fontSize: 18, lineHeight: titleLineHeight(18) },
  sentence: { fontFamily: fonts.serifRegular, color: colors.ink, fontSize: 16, lineHeight: 25 },
  action: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 16 },
}));
