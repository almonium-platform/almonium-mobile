import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Image, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDirectory } from '@/components/book-connections';
import { Chip } from '@/components/library-controls';
import { LibraryLanguages } from '@/components/library-languages';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth-context';
import { LibraryTabs } from '@/components/library-tabs';
import { Button } from '@/components/ui';
import { config } from '@/src/config';
import { authorShelf, lifeOf, type Author } from '@/src/directory';
import { createThemedStyles, fonts, titleLineHeight, useTheme } from '@/src/theme';

export default function AuthorsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const { language, browse } = useLocalSearchParams<{ language?: string; browse?: string }>();
  const { profile } = useAuth();
  const [choice, setChoice] = useState(browse === 'all' ? '' : browse);
  const selected = choice ?? language ?? profile?.learners.find(learner => learner.active)?.language ?? '';
  const books = useQuery({ queryKey: ['public-books'], queryFn: api.publicBooks, staleTime: 10 * 60_000 });
  const languages = useMemo(() => [...new Set(books.data?.map(book => book.language))], [books.data]);
  const directory = useDirectory();
  const [query, setQuery] = useState('');
  const [mostBooks, setMostBooks] = useState(false);
  const list = useRef<FlatList<Author>>(null);
  const authors = useMemo(() => authorShelf(directory.data?.authors ?? [], query, mostBooks, books.data, selected),
    [directory.data, query, mostBooks, books.data, selected]);

  const filter = (text: string, byCount: boolean) => {
    setQuery(text);
    setMostBooks(byCount);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  return (
    <SafeAreaView edges={['left', 'bottom', 'right']} style={styles.screen}>
      <Stack.Screen options={{ title: t('Library') }} />
      <View style={styles.tabs}><LibraryTabs current="authors" language={language} browse={selected} /></View>
      <LibraryLanguages languages={languages} selected={selected} onChange={code => {
        setChoice(code);
        list.current?.scrollToOffset({ offset: 0, animated: false });
      }} />
      {!directory.data || (selected && !books.data) ? (
        <View style={styles.message}>
          {(directory.isPaused && !directory.data) || (books.isPaused && !books.data && selected) ?
            <Text style={styles.note}>{t('You’re offline.')}</Text> : directory.isError || books.isError ? <>
            <Text accessibilityRole="alert" style={styles.note}>{t('We couldn’t load the authors.')}</Text>
            <Button onPress={() => { void directory.refetch(); void books.refetch(); }}>{t('Try again')}</Button>
          </> : <ActivityIndicator accessibilityLabel={t('Loading…')} color={colors.primary} />}
        </View>
      ) : <>
        <View style={styles.search}>
          <Ionicons name="search-outline" size={18} color={colors.muted} />
          <TextInput accessibilityLabel={t('Search authors')} placeholder={t('Search authors')}
            placeholderTextColor={colors.muted} style={styles.input} value={query}
            autoCorrect={false} returnKeyType="search" onChangeText={text => filter(text, mostBooks)} />
          {!!query && (
            <Pressable accessibilityRole="button" accessibilityLabel={t('Clear search')}
              onPress={() => filter('', mostBooks)} style={({ pressed }) => [styles.clear, pressed && styles.pressed]}>
              <Ionicons name="close-circle" color={colors.muted} size={20} />
            </Pressable>
          )}
        </View>
        <View style={styles.options}>
          <Chip label={t('By name')} selected={!mostBooks} onPress={() => filter(query, false)} />
          <Chip label={t('Most books')} selected={mostBooks} onPress={() => filter(query, true)} />
          <Text accessibilityLiveRegion="polite" style={styles.note}>
            {t('{count, plural, one {# author} other {# authors}}', { count: authors.length })}
          </Text>
        </View>
        <FlatList style={styles.list} ref={list} data={authors} keyExtractor={item => item.slug}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          renderItem={({ item }) => <AuthorRow author={item} language={selected} />}
          ListEmptyComponent={<View style={styles.message}>
            <Text style={styles.note}>{directory.data.authors.length ? t('No authors found.') : t('No authors are available here yet.')}</Text>
          </View>} />
      </>}
    </SafeAreaView>
  );
}

function AuthorRow({ author, language }: { author: Author; language: string }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [broken, setBroken] = useState(false);
  return (
    <Pressable accessibilityRole="link" style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      onPress={() => router.push({ pathname: '/collection', params: { author: author.slug, language } })}>
      {author.portrait && !broken
        ? <Image style={styles.photo} onError={() => setBroken(true)}
            source={{ uri: config.apiBaseUrl + '/public/library/portraits/' + encodeURIComponent(author.portrait) }} />
        : <View style={styles.photo}><Text accessible={false} style={styles.name}>{author.name.slice(0, 1)}</Text></View>}
      <View style={styles.copy}>
        <Text style={styles.name}>{author.name}</Text>
        <Text style={styles.note}>{[lifeOf(author.description).years, t('{count, plural, one {# book} other {# books}}', { count: author.works.length })].filter(Boolean).join(' · ')}</Text>
      </View>
    </Pressable>
  );
}

const useStyles = createThemedStyles(colors => ({
  screen: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: 16, gap: 12 },
  tabs: { marginBottom: -2 },
  search: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, borderRadius: 999,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  input: { flex: 1, color: colors.ink, minHeight: 42, fontSize: 15, paddingVertical: 0 },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  options: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  list: { flex: 1 },
  row: { flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: colors.border },
  photo: { width: 52, height: 64, borderRadius: 8, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 4 },
  name: { color: colors.ink, fontFamily: fonts.serif, fontSize: 17, lineHeight: titleLineHeight(17) },
  note: { color: colors.muted, fontFamily: fonts.sans, fontSize: 13 },
  message: { alignItems: 'center', padding: 28, gap: 16 },
  pressed: { opacity: 0.6 },
}));
