import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { BookCover } from './book-cover';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth-context';
import { collectionsOn, discover, tagId, tags } from '@/src/discovery';
import { createThemedStyles, fonts, titleLineHeight } from '@/src/theme';
import type { BookSummary } from '@/src/types';

export function useCollections(books: BookSummary[], subject?: string) {
  const [choice, select] = useState(subject);
  const rows = useMemo(() => collectionsOn(books), [books]);
  const active = useMemo(() => {
    if (!choice) return;
    const row = rows.find(item => item.label === choice);
    if (row) return row;
    const works = new Map<string, BookSummary>();
    let label;
    for (const book of books) {
      const tag = tags(book.subjects).find(item => tagId(item) === choice);
      if (tag) {
        works.set(book.workSlug, book);
        label = tag.label;
      }
    }
    return label ? { works, label } : undefined;
  }, [books, choice, rows]);
  const selected = useMemo(() => active ? books.filter(book => active.works.has(book.workSlug)) : books, [active, books]);
  return { rows, active, select, selected };
}

export function Collections({ shelf }: { shelf: ReturnType<typeof useCollections> }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { active, rows, select } = shelf;
  if (active) return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('Remove {name}', { name: t(active.label) })}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]} onPress={() => select(undefined)}>
      <Text style={styles.label}>{t(active.label)} ×</Text>
    </Pressable>
  );
  if (!rows.length) return null;
  return (
    <View style={styles.group}>
      <Text style={styles.heading}>{t('Collections')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.railBox} contentContainerStyle={styles.rail}>
        {rows.map(row => (
          <Pressable key={row.label} accessibilityRole="button" onPress={() => select(row.label)}
            style={({ pressed }) => [styles.row, styles.collection, pressed && styles.pressed]}>
            <Cover book={row.covers[0]} />
            <View style={styles.copy}>
              <Text style={styles.title}>{t(row.label)}</Text>
              <Text style={styles.label}>{t('{count, plural, one {# book} other {# books}}', { count: row.works.size })}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <Text style={styles.credit}>{t('Book subjects from Thema by EDItEUR')}</Text>
    </View>
  );
}

function Cover({ book }: { book: BookSummary }) {
  return <BookCover title={book.title} author={book.author} workSlug={book.workSlug} coverUrl={book.coverUrl} width={44} height={66} />;
}

export function BookDiscovery({ book }: { book: BookSummary }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { firebaseUser, profile } = useAuth();
  const { language } = book;
  const level = profile?.learners.find(item => item.language === language)?.selfReportedLevel;
  const { data } = useQuery({
    queryKey: ['public-books'], queryFn: api.publicBooks, staleTime: 10 * 60_000,
  });
  const { links, similar } = useMemo(() => discover(book, data ?? [], level), [book, data, level]);
  if (!links.length) return null;
  return (
    <View style={styles.group}>
      <View style={styles.tags}>
        {links.slice(0, 6).map(tag => (
          <Pressable key={tagId(tag)} accessibilityRole="link" hitSlop={5} style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
            onPress={() => router.push({ pathname: firebaseUser ? '/library' : '/read', params: { language, subject: tagId(tag) } })}>
            <Text style={styles.label}>{t(tag.label)}</Text>
          </Pressable>
        ))}
      </View>
      {!!similar.length && <Text style={[styles.heading, styles.more]}>{t('More like this')}</Text>}
      {similar.map(({ book: other, reasons }) => (
        <Pressable key={other.workSlug} accessibilityRole="link" style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          onPress={() => router.push({ pathname: '/book/[bookId]', params: { bookId: other.id, slug: other.editionSlug, language } })}>
          <Cover book={other} />
          <View style={styles.copy}>
            <Text style={styles.title}>{other.title}</Text>
            <Text style={styles.author}>{[other.author, !other.levelProvisional && other.cefrLevel].filter(Boolean).join(' · ')}</Text>
            <Text style={styles.author} numberOfLines={1}>{reasons.map(reason => t(reason)).join(' · ')}</Text>
          </View>
        </Pressable>
      ))}
      <Text style={styles.credit}>{t('Book subjects from Thema by EDItEUR')}</Text>
    </View>
  );
}

const useStyles = createThemedStyles(colors => ({
  group: { gap: 10 },
  railBox: { marginHorizontal: -16 },
  rail: { gap: 12, paddingHorizontal: 16 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 34, borderRadius: 999, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border },
  label: { fontFamily: fonts.sansSemibold, fontSize: 13, color: colors.primary },
  heading: { fontFamily: fonts.serif, fontSize: 20, lineHeight: titleLineHeight(20), color: colors.ink },
  more: { paddingTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  collection: { width: 225, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, backgroundColor: colors.surface },
  copy: { flex: 1, gap: 3 },
  title: { color: colors.ink, fontFamily: fonts.serif, fontSize: 16, lineHeight: titleLineHeight(16) },
  author: { color: colors.muted, fontSize: 13 },
  credit: { color: colors.muted, fontSize: 11 },
  pressed: { opacity: 0.65 },
}));
