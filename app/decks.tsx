import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Sheet } from '@/components/sheet';
import { Body, Button, Field, SectionLabel, Title } from '@/components/ui';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth-context';
import { describe, meaningCard, toggle, type Deck, type Facet, type Library, type Meaning } from '@/src/decks';
import { languageName } from '@/src/languages';
import { createThemedStyles, fonts, shadows, titleLineHeight, useTheme } from '@/src/theme';

export default function DecksScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const { language: param } = useLocalSearchParams<{ language?: string }>();
  const { firebaseUser, profile } = useAuth();
  const language = profile?.learners.find(l => l.language === param)?.language
    ?? profile?.learners.find(l => l.active)?.language ?? '';
  const fluent = profile?.fluentLangs.find(code => code !== language) ?? (language === 'EN' ? 'UK' : 'EN');
  const client = useQueryClient();
  const scroll = useRef<ScrollView>(null);
  const [query, setQuery] = useState('');
  const [deck, setDeck] = useState<Deck>();
  const [draft, setDraft] = useState<Deck>();
  const [offset, setOffset] = useState(0);
  const [practice, setPractice] = useState(-1);
  const [revealed, setRevealed] = useState(false);
  const [kept, setKept] = useState<string[]>([]);
  const libraryKey = ['study-decks', firebaseUser?.uid, language];
  const library = useQuery({
    queryKey: libraryKey, queryFn: () => api.decks(language), enabled: !!firebaseUser && !!language, staleTime: 0,
  });
  const data = library.data;
  const page = useQuery({
    queryKey: ['deck-page', firebaseUser?.uid, language, fluent, deck?.rules, offset],
    queryFn: () => api.deckPage(language, fluent, deck!.rules, offset),
    enabled: !!firebaseUser && !!deck && !!language, staleTime: 0, gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const save = useMutation({
    mutationFn: (value: Deck) => api.saveDeck(language, value),
    onSuccess(saved, value) {
      client.setQueryData<Library>(libraryKey, old => old && ({
        ...old, saved: [saved, ...old.saved.filter(d => d.id !== saved.id)],
      }));
      setDeck(current => current === value ? saved : current);
    },
    onError: () => Alert.alert(t('Couldn’t save this deck. Try again.')),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.deleteDeck(language, id),
    onSuccess(_, id) {
      client.setQueryData<Library>(libraryKey, old => old && ({ ...old, saved: old.saved.filter(d => d.id !== id) }));
      setDeck(current => current?.id === id ? undefined : current);
    },
    onError: () => Alert.alert(t('Couldn’t delete this deck. Try again.')),
  });
  const keep = useMutation({
    mutationFn: (item: Meaning) => api.createCard(meaningCard(language, item)),
    onSuccess(_, item) {
      setKept(before => [...before, item.key]);
      for (const name of ['cards', 'review-summary']) {
        void client.invalidateQueries({ queryKey: [name, firebaseUser?.uid, language] });
      }
    },
    onError: () => Alert.alert(t('Couldn’t keep this meaning. Try again.')),
  });

  function open(next?: Deck, start = 0, practising = false) {
    setDeck(next);
    setOffset(start);
    setPractice(practising ? 0 : -1);
    setRevealed(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  function keepAction(item: Meaning) {
    if (kept.includes(item.key) || page.data?.kept.includes(item.key)) return <Body muted>{t('Kept')}</Body>;
    if (!data?.active) return null;
    return <Button variant="text" loading={keep.isPending && keep.variables.key === item.key}
      onPress={() => keep.mutate(item)}>{t('Keep for review')}</Button>;
  }

  function confirmDelete(id: string, title: string) {
    Alert.alert(t('Delete “{title}”?', { title }), t('Words kept for review will stay.'), [
      {text: t('Cancel'), style: 'cancel'},
      {text: t('Delete deck'), style: 'destructive', onPress: () => remove.mutate(id)},
    ]);
  }

  function shelf(title: string, decks: Deck[]) {
    if (!decks.length) return null;
    return <View style={styles.group}>
      <Text style={styles.heading}>{title}</Text>
      {decks.map(d => <Pressable key={d.id ?? d.title} accessibilityRole="button" onPress={() => open(d)}
        style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
        <Ionicons name="albums-outline" size={28} color={colors.primary} />
        <View style={styles.copy}>
          <Text style={styles.deckTitle}>{d.title}</Text>
          <Text numberOfLines={2} style={styles.meta}>{describe(d.rules, facets)}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.primary} />
      </Pressable>)}
    </View>;
  }

  const facets = data?.catalogue.facets ?? [];
  const matches = (d: Deck) => (d.title + ' ' + describe(d.rules, facets)).toLowerCase().includes(query.trim().toLowerCase());
  const mine = data?.saved.filter(matches) ?? [];
  const starters = data?.catalogue.starters.filter(matches) ?? [];
  const result = page.data;
  const current = result?.items[practice];
  const dirty = deck?.id && JSON.stringify(data?.saved.find(d => d.id === deck.id)) !== JSON.stringify(deck);

  return <SafeAreaView style={styles.screen}>
    <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.row}>
        <Pressable accessibilityRole="button" style={styles.back} onPress={() => {
          if (current) setPractice(-1);
          else if (deck) open();
          else if (router.canGoBack()) router.back();
          else router.replace('/(tabs)/home');
        }}>
          <Ionicons name="chevron-back" size={20} color={colors.primary} />
          <Text style={styles.link}>{current ? t('Back to meanings') : deck ? t('All decks') : t('Back')}</Text>
        </Pressable>
        {!!language && <SectionLabel>{languageName(language)}</SectionLabel>}
      </View>
      <Title>{deck?.title ?? t('Decks')}</Title>
      {!firebaseUser || !language ? <Body>{t('Choose an active language and try again.')}</Body>
        : !data && library.isPaused ? <Body>{t('You’re offline.')}</Body>
        : !data && library.isError ? <>
          <Body>{t('Couldn’t load your decks.')}</Body>
          <Button onPress={() => library.refetch()}>{t('Try again')}</Button>
        </> : !data ? <ActivityIndicator color={colors.primary} />
        : !deck ? <>
          <Body muted>{t('Practise a few meanings now. Keep the ones you want to see again in Review.')}</Body>
          <Button onPress={() => setDraft({title: '', rules: {}})}>{t('Build a deck')}</Button>
          <Field placeholder={t('Search decks and topics')} accessibilityLabel={t('Search decks and topics')}
            value={query} onChangeText={setQuery} />
          {shelf(t('My decks'), mine)}
          {shelf(t('Ready to practise'), starters)}
          {!mine.length && !starters.length && <Body>{t('No decks found. Try a different search or build a deck.')}</Body>}
        </> : <>
          {!data.active && <Body muted>{t('This language is set aside. Make it active to save decks or keep words.')}</Body>}
          {!current && <>
            <Body muted>{describe(deck.rules, facets)}</Body>
            {!!result?.items.length && <Button onPress={() => open(deck, offset, true)}>{t('Practise')}</Button>}
            <View style={styles.tools}>
              <Button variant="text" onPress={() => setDraft(deck)}>{t('Edit filters')}</Button>
              {data.active && (!deck.id || dirty) &&
                <Button variant="text" loading={save.isPending} onPress={() => save.mutate(deck)}>
                  {deck.id ? t('Save changes') : t('Save deck')}
                </Button>}
              {data.active && !!deck.id && !dirty && <Body muted>{t('Saved')}</Body>}
            </View>
          </>}
          {!result && page.isPaused ? <Body>{t('You’re offline.')}</Body> : !result && page.isError ? <>
            <Body>{t('Couldn’t load these meanings.')}</Body>
            <Button onPress={() => page.refetch()}>{t('Try again')}</Button>
          </> : !result ? <ActivityIndicator color={colors.primary} />
          : current ? <View style={styles.practice}>
            <Text style={styles.meta}>{offset + practice + 1} / {result.total} · {current.level} {current.pos}</Text>
            <Text style={styles.word}>{current.word}</Text>
            {!!current.example && <Text style={styles.example}>{current.example}</Text>}
            {!revealed ? <Button onPress={() => setRevealed(true)}>{t('Show meaning')}</Button>
              : <>
                {!!current.translation && <Text style={styles.link}>{current.translation}</Text>}
                <Body>{current.definition}</Body>
                {keepAction(current)}
                <Button onPress={() => {
                  setRevealed(false);
                  if (practice + 1 < result.items.length) setPractice(practice + 1);
                  else if (offset + result.items.length < result.total) open(deck, offset + result.items.length, true);
                  else setPractice(-1);
                }}>{offset + practice + 1 < result.total ? t('Next') : t('Finish')}</Button>
              </>}
          </View> : <>
            {result.items.length ? <>
              <Text style={styles.heading}>{t('{count, plural, one {# meaning} other {# meanings}}', {count: result.total})}</Text>
              {result.items.map(item => <View key={item.key} style={styles.meaning}>
                <Text style={styles.heading}>{item.word}</Text>
                <Text style={styles.meta}>{item.level} {item.pos}</Text>
                {!!item.translation && <Text style={styles.link}>{item.translation}</Text>}
                <Body>{item.definition}</Body>
                {!!item.example && <Text style={styles.example}>{item.example}</Text>}
                {keepAction(item)}
              </View>)}
              <View style={styles.row}>
                {offset > 0 && <Button variant="text" onPress={() => open(deck, offset - 20)}>{t('Previous')}</Button>}
                <Text style={styles.meta}>{offset + 1}–{offset + result.items.length} / {result.total}</Text>
                {offset + result.items.length < result.total &&
                  <Button variant="text" onPress={() => open(deck, offset + result.items.length)}>{t('Next')}</Button>}
              </View>
            </> : <>
              <Body>{t('No meanings match yet. Try removing a filter or choosing another level.')}</Body>
              {offset > 0 && <Button variant="text" onPress={() => open(deck)}>{t('First page')}</Button>}
            </>}
            {data.active && !!deck.id && <Button variant="danger" loading={remove.isPending}
              onPress={() => confirmDelete(deck.id!, deck.title)}>{t('Delete deck')}</Button>}
          </>}
        </>}
    </ScrollView>
    {draft && firebaseUser && !!language && <Builder uid={firebaseUser.uid} language={language}
      initial={draft} facets={facets} close={() => setDraft(undefined)}
      preview={value => { setDraft(undefined); open(value); }} />}
  </SafeAreaView>;
}

function Builder({uid, language, initial, facets, close, preview}: {
  uid: string; language: string;
  initial: Deck; facets: Facet[]; close: () => void; preview: (deck: Deck) => void;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useTheme();
  const [title, setTitle] = useState(initial.title);
  const [rules, setRules] = useState(initial.rules);
  const [expanded, setExpanded] = useState('level');
  const [query, setQuery] = useState('');
  const search = query.trim().toLowerCase();
  const summary = describe(rules, facets);
  const [settled, setSettled] = useState<typeof rules>();
  useEffect(() => {
    if (!Object.keys(rules).length) return;
    const timer = setTimeout(() => setSettled(rules), 250);
    return () => clearTimeout(timer);
  }, [rules]);
  const count = useQuery({
    queryKey: ['deck-count', uid, language, rules],
    queryFn: ({signal}) => api.deckCount(language, rules, signal),
    enabled: settled === rules && !!summary, retry: false, gcTime: 0, staleTime: 0,
    refetchOnWindowFocus: false,
  });
  const visible = facets.map(f => ({ ...f, options: f.options.filter(o =>
    (o.name + ' ' + f.name).toLowerCase().includes(search)) })).filter(f => f.options.length);

  return <Sheet visible onClose={close} scroll={false} contentStyle={{flexShrink: 1}}>
    <View style={styles.row}>
      <Text style={styles.heading}>{t('Deck filters')}</Text>
      <Button variant="text" onPress={close}>{t('Cancel')}</Button>
    </View>
    <Field accessibilityLabel={t('Deck name')} placeholder={t('Deck name')} autoCapitalize="sentences"
      maxLength={80} value={title} onChangeText={setTitle} />
    <Text style={styles.meta}>{t('Choose any options within a filter. A meaning must match every filter you use.')}</Text>
    <Field accessibilityLabel={t('Search filters')} placeholder={t('Search filters')} value={query} onChangeText={setQuery} />
    <ScrollView style={styles.options} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      {visible.map(facet => {
        const open = !!search || expanded === facet.id;
        const count = rules[facet.id]?.length;
        return <View key={facet.id}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
            onPress={() => { setQuery(''); setExpanded(open && !search ? '' : facet.id); }}
            style={({pressed}) => [styles.row, styles.facet, pressed && styles.pressed]}>
            <Text style={styles.link}>{facet.name}{count ? ' (' + count + ')' : ''}</Text>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.primary} />
          </Pressable>
          {open && <View style={styles.tools}>
            {facet.options.map(option => {
              const selected = rules[facet.id]?.includes(option.id) ?? false;
              return <Pressable key={option.id} accessibilityRole="checkbox" accessibilityState={{ checked: selected }}
                onPress={() => setRules(old => toggle(old, facet.id, option.id))}
                style={({pressed}) => [styles.chip, selected && styles.selected, pressed && styles.pressed]}>
                <Text style={selected ? styles.selectedText : styles.option}>{option.name}</Text>
              </Pressable>;
            })}
          </View>}
        </View>;
      })}
      {!visible.length && <Body muted>{t('No filters found.')}</Body>}
    </ScrollView>
    {summary ? <>
      <View>
        <Text accessibilityLiveRegion="polite" style={styles.link}>
          {count.data
            ? t('{words, plural, one {# word} other {# words}} · {meanings, plural, one {# meaning} other {# meanings}}', {
                words: count.data.words, meanings: count.data.meanings,
              })
            : count.isPaused ? t('You’re offline.') : count.isError ? t('Count unavailable') : t('Counting…')}
        </Text>
        <Text numberOfLines={2} style={styles.meta}>{summary}</Text>
      </View>
      <View style={styles.row}>
        <Button variant="text" onPress={() => setRules({})}>{t('Clear all')}</Button>
        <Button onPress={() => preview({id: initial.id, title: title.trim() || t('My deck'), rules})}>{t('See matches')}</Button>
      </View>
    </> : <Body muted>{t('Choose a filter to see matching meanings.')}</Body>}
  </Sheet>;
}

const useStyles = createThemedStyles(colors => ({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 20, gap: 16, paddingBottom: 52 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  link: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 15 },
  group: { gap: 12, marginTop: 8 },
  heading: { fontFamily: fonts.serif, fontSize: 20, lineHeight: titleLineHeight(20), color: colors.ink },
  tile: { flexDirection: 'row', alignItems: 'center', padding: 18, gap: 14, borderRadius: 16, backgroundColor: colors.surface, ...shadows.card },
  copy: { flex: 1, gap: 6 },
  deckTitle: { fontFamily: fonts.serif, fontSize: 17, lineHeight: titleLineHeight(17), color: colors.ink },
  meta: { fontSize: 13, lineHeight: 19, color: colors.muted },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  meaning: { paddingVertical: 12, gap: 6, borderBottomWidth: 1, borderBottomColor: colors.line, alignItems: 'flex-start' },
  practice: { alignItems: 'center', gap: 18, borderRadius: 16, padding: 24, backgroundColor: colors.surface, ...shadows.card },
  word: { fontSize: 26, lineHeight: titleLineHeight(26), fontFamily: fonts.serif, color: colors.ink, textAlign: 'center' },
  example: { color: colors.muted, fontSize: 16, fontFamily: fonts.serifItalic, lineHeight: 25 },
  facet: { minHeight: 48, borderBottomColor: colors.line, borderBottomWidth: 1 },
  chip: { minHeight: 44, borderRadius: 100, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', paddingHorizontal: 12 },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  selectedText: { color: colors.onPrimary, fontSize: 15 },
  option: { color: colors.ink, fontSize: 15 },
  options: { flexShrink: 1, minHeight: 80 },
  pressed: { opacity: 0.68 },
}));
