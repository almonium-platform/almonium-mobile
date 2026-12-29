import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { BookCover } from '@/components/book-cover';
import { api } from '@/src/api';
import { nextWork, preferred, sequence } from '@/src/directory';
import { createThemedStyles, fonts, titleLineHeight } from '@/src/theme';
import type { BookSummary } from '@/src/types';

export function useDirectory() {
  return useQuery({ queryKey: ['library-directory'], queryFn: api.directory, staleTime: 60000 });
}

export function openEdition(book: BookSummary) {
  router.push({ pathname: '/book/[bookId]', params: { bookId: book.id, slug: book.editionSlug, language: book.language } });
}

export function LibraryLink({ label, onPress }: { label: string; onPress(): void }) {
  const styles = useStyles();
  return <Pressable accessibilityRole="link" style={({ pressed }) => [styles.link, pressed && styles.pressed]} onPress={onPress}>
    <Text style={styles.label}>{label}</Text>
  </Pressable>;
}

export function Byline({ book }: { book: BookSummary }) {
  const { data } = useDirectory();
  const styles = useStyles();
  const { t } = useTranslation();
  const authors = data?.authors.filter(a => a.works.includes(book.workSlug)) ?? [];
  return <View>
    {authors.length ? authors.map(a => <LibraryLink key={a.slug} label={authors.length === 1 ? book.author || a.name : a.name}
      onPress={() => router.push({ pathname: '/collection', params: { author: a.slug } })} />) : <Text style={styles.text}>{book.author}</Text>}
    {data?.series.filter(s => s.works.includes(book.workSlug)).map(s => <LibraryLink key={s.slug}
      label={s.order === 'ordered' ? t('{name} · Book {n} of {count}', { name: s.name, n: sequence(s).findIndex(v => v.workSlug === book.workSlug) + 1, count: sequence(s).length }) : s.name}
      onPress={() => router.push({ pathname: '/collection', params: { series: s.slug } })} />)}
  </View>;
}

export function Connections({ id, onContinue }: { id: string; onContinue?: () => void }) {
  const { data } = useDirectory();
  const { data: shelf } = useQuery({ queryKey: ['public-books'], queryFn: api.publicBooks, staleTime: 60000 });
  const styles = useStyles();
  const { t } = useTranslation();
  const book = shelf?.find(b => b.id === id);
  if (!book || !data || !shelf) return null;
  const work = book.workSlug;
  const resolve = (slug: string) => preferred(shelf.filter(b => b.workSlug === slug), book);
  const next = data.series.filter(s => s.works.includes(work)).flatMap(s => {
    const slug = nextWork(s, work);
    const b = slug && resolve(slug);
    return b ? [b] : [];
  });
  const more = onContinue ? [] : data.authors.filter(a => a.works.includes(work) && a.works.length > 1);
  if (!next.length && !more.length) return null;
  return <View>
    {next.map(b => <LibraryLink key={b.id} label={t('Continue the series · {title} ({language})', { title: b.title, language: b.language })}
      onPress={() => { onContinue?.(); openEdition(b); }} />)}
    {more.map(a => <View key={a.slug}>
      <View style={styles.headingRow}>
        <Text style={styles.heading}>{t('More by {name}', { name: a.name })}</Text>
        <LibraryLink label={t('All works')} onPress={() => router.push({ pathname: '/collection', params: { author: a.slug } })} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.covers}>
        {a.works.filter(w => w !== work && !next.some(b => b.workSlug === w)).slice(0, 8).map(w => {
          const b = resolve(w);
          return b && <Pressable key={w} accessibilityRole="link" accessibilityLabel={b.title} onPress={() => openEdition(b)} style={({ pressed }) => [styles.cover, pressed && styles.pressed]}>
            <BookCover title={b.title} author={b.author} workSlug={b.workSlug} coverUrl={b.coverUrl} width={92} height={138} />
            <Text style={styles.caption} numberOfLines={2}>{b.title}</Text>
          </Pressable>;
        })}
      </ScrollView>
    </View>)}
  </View>;
}

const useStyles = createThemedStyles(colors => ({
  link: { minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.65 },
  text: { color: colors.muted },
  label: { fontFamily: fonts.sansSemibold, color: colors.primary, fontSize: 15 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  heading: { flex: 1, fontFamily: fonts.serif, color: colors.ink, fontSize: 20, lineHeight: titleLineHeight(20) },
  strip: { marginHorizontal: -16 },
  covers: { gap: 14, paddingHorizontal: 16, paddingTop: 6 },
  cover: { width: 92, gap: 7 },
  caption: { color: colors.ink, fontSize: 13, lineHeight: 18 },
}));
