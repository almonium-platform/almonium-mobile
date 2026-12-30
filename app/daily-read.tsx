import {useInfiniteQuery, useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {randomUUID} from 'expo-crypto';
import {router, useLocalSearchParams} from 'expo-router';
import {useEffect, useMemo, useRef, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {AppState, Pressable, ScrollView, Text, View} from 'react-native';

import { LoadingMark } from '@/components/loading-mark';
import {PaywallModal} from '@/components/paywall-modal';
import {Sheet} from '@/components/sheet';
import {Body, Button, Card, SectionLabel, Title, Toggle} from '@/components/ui';
import {api, ApiError} from '@/src/api';
import {useAuth} from '@/src/auth-context';
import {type DailyShelf, inView, type Issue, partsOf} from '@/src/daily-read';
import {initialSenseIndex} from '@/src/discover';
import {languageName} from '@/src/languages';
import {createThemedStyles, fonts, serifLineHeight} from '@/src/theme';
import {useLearningActivity} from '@/src/use-activity';
import {WordSheet} from './(tabs)/lookup';

type Tab = 'today' | 'history' | 'saved';
const date = (day: string) => new Date(day + 'T12:00:00').toLocaleDateString(undefined, {dateStyle: 'long'});

export default function DailyReadScreen() {
  const {t} = useTranslation();
  const {firebaseUser, profile} = useAuth();
  const {language: selected} = useLocalSearchParams<{language?: string}>();
  const active = profile?.learners.filter(l => l.active);
  const language = active?.find(l => l.language === selected)?.language ?? active?.[0]?.language;
  if (!firebaseUser || !language) return <Body>{t('Choose a learning language')}</Body>;
  return <Daily key={firebaseUser.uid + language} uid={firebaseUser.uid} language={language} />;
}

function Daily({uid, language}: {uid: string; language: string}) {
  const {t} = useTranslation();
  const styles = useStyles();
  const cache = useQueryClient();
  const [tab, setTab] = useState<Tab>('today');
  const [id, setId] = useState('');
  const [queue, setQueue] = useState(true);
  const key = ['daily-read', uid, language];
  const shelf = useQuery({
    queryKey: [...key, 'today'], queryFn: () => api.dailyRead(language), enabled: tab === 'today',
    staleTime: 0, retry: false,
  });
  const archive = useInfiniteQuery({
    queryKey: [...key, tab, 'list'], queryFn: ({pageParam}) => api.dailyHistory(language, tab === 'saved', pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: last => last.more ? last.items.at(-1)?.day : undefined,
    enabled: tab !== 'today' && !id, staleTime: 0, retry: false,
  });
  const older = useQuery({
    queryKey: [...key, 'issue', id], queryFn: () => api.openDailyRead(language, id),
    enabled: !!id, staleTime: 0, retry: false,
  });
  const create = useMutation({
    mutationFn: (useQueue: boolean) => api.createDailyRead(language, useQueue),
    onSuccess: story => {
      cache.setQueryData<DailyShelf>([...key, 'today'], data => data && {...data, today: story});
      void cache.invalidateQueries({queryKey: key, refetchType: 'active'});
    },
  });
  const data = shelf.data;
  const story = tab === 'today' ? data?.today : id ? older.data : null;
  const query = tab === 'today' ? shelf : id ? older : archive;
  const items = archive.data?.pages.flatMap(page => page.items) ?? [];
  const tabs = {today: t('Today'), history: t('History'), saved: t('Bookmarks')};
  function choose(next: Tab) {
    setTab(next);
    setId('');
    if (next === 'today' && tab === 'today') void shelf.refetch();
  }
  return <View style={styles.screen}>
    <View style={styles.tabs}>
      {(Object.keys(tabs) as Tab[]).map(option =>
        <Pressable key={option} accessibilityRole="tab" accessibilityState={{selected: tab === option}}
          style={({pressed}) => [styles.tab, tab === option && styles.selected, pressed && styles.pressed]}
          onPress={() => choose(option)}><Text style={styles.link}>{tabs[option]}</Text></Pressable>)}
    </View>
    {!!id && <Button variant="text" onPress={() => setId('')}>{t('← Back to list')}</Button>}
    {story ? <Story key={story.id} issue={story} uid={uid} language={language} /> :
      <ScrollView key={tab} contentContainerStyle={styles.content}>
        {query.isPaused && !query.data ? <Body>{t('You’re offline.')}</Body>
          : query.isError ? <Button variant="text" onPress={() => void query.refetch()}>{t('Couldn’t load your reads. Try again')}</Button>
          : query.isPending ? <LoadingMark size={48} accessibilityLabel={t('Opening story…')} />
          : tab === 'today' && data ? <>
            <Title>{t('A story for {day}', {day: date(data.day)})}</Title>
            <Body>{t('Read a short story in {language} at {level}. Tap any word to explore its meaning.', {language: languageName(language), level: data.level})}</Body>
            <Card>
              {data.interests.length ? <>
                <SectionLabel>{t('Your interests')}</SectionLabel>
                <Body>{data.interests.join(' · ')}</Body>
              </> : <>
                <Body>{t('Today’s story will be about everyday life.')}</Body>
                <Button variant="text" onPress={() => router.push({pathname: '/(tabs)/settings', params: {tab: 'profile'}})}>{t('Choose interests')}</Button>
              </>}
              {data.candidates ? <>
                <Choice label={t('Use words from my review queue')} value={queue} change={setQueue} />
                <Body muted>{queue ? t('Due and difficult words help shape the topic.') : t('Only your level and interests will guide the story.')}</Body>
              </> : <Body muted>{t('No review words yet. We’ll use your level and interests.')}</Body>}
            </Card>
            {create.error && <Body>{create.error instanceof ApiError && create.error.status === 503
              ? t('Daily Read is temporarily unavailable. This didn’t use an attempt. Please try again later.') : create.error instanceof ApiError && create.error.status === 429
              ? t('Couldn’t finish today’s story. Come back tomorrow.') : create.error instanceof ApiError && create.error.status === 409
                ? t('Your story is still being written. Try again in a moment.') : t('Couldn’t write your story. Please try again.')}</Body>}
            {create.isPending ? <><LoadingMark size={40} /><Body>{t('Writing your story…')}</Body></>
              : <Button onPress={() => create.mutate(queue && !!data.candidates)}>{t('Create today’s read')}</Button>}
            <Body muted>{t('One AI story a day. Find it again in History.')}</Body>
          </> : <>
            <Title>{tab === 'saved' ? t('Bookmarks') : t('Reading history')}</Title>
            {!items.length && <Body>{tab === 'saved' ? t('Bookmark a story to keep it here.') : t('Your daily stories will appear here.')}</Body>}
            {items.map(item => <Pressable key={item.id} accessibilityRole="button" onPress={() => setId(item.id)}
              style={({pressed}) => [styles.row, pressed && styles.pressed]}>
              <Text style={styles.link}>{item.title}</Text><Body muted>{date(item.day)}</Body>
            </Pressable>)}
            {archive.hasNextPage && <Button variant="text" loading={archive.isFetchingNextPage}
              onPress={() => void archive.fetchNextPage()}>{t('Earlier reads')}</Button>}
          </>}
      </ScrollView>}
  </View>;
}

function Choice({label, value, change}: {label: string; value: boolean; change: (next: boolean) => void}) {
  const styles = useStyles();
  return <View style={styles.choice}>
    <Text style={styles.choiceText}>{label}</Text>
    <Toggle accessibilityLabel={label} value={value} onValueChange={change} />
  </View>;
}

type Selection = {entry: string; context?: string; start?: number; language?: string; sense?: string; resolved?: boolean};

function Story({issue, language, uid}: {issue: Issue; language: string; uid: string}) {
  const {t} = useTranslation();
  const styles = useStyles();
  const cache = useQueryClient();
  const {passage} = issue;
  const [highlight, setHighlight] = useState(false);
  const [selection, setSelection] = useState<Selection>();
  const activity = useLearningActivity('READ', language);
  const paragraphs = useMemo(() => passage.paragraphs.map(p => partsOf(p, language, passage.words)), [passage, language]);
  const [visit] = useState(() => randomUUID());
  const seen = useRef(new Set<string>());
  const layouts = useRef<{top?: number; lines?: Parameters<typeof inView>[1]}[]>([]);
  const [viewport, setViewport] = useState({top: 0, height: 0});
  const [revision, update] = useState(0);
  const bookmark = useMutation({
    mutationFn: () => api.bookmarkDailyRead(language, issue.id, !issue.bookmarked),
    onSuccess: () => cache.invalidateQueries({queryKey: ['daily-read', uid, language]}),
  });

  useEffect(() => {
    if (selection || !viewport.height || !passage.words.length) return;
    const timer = setTimeout(() => {
      if (AppState.currentState !== 'active') return;
      const entries: string[] = [];
      layouts.current.forEach(({top, lines}, i) => {
        if (top == null || !lines) return;
        const start = viewport.top - top;
        for (const word of inView(paragraphs[i], lines, start, start + viewport.height)) {
          if (seen.current.has(word)) continue;
          seen.current.add(word);
          entries.push(word);
        }
      });
      if (entries.length) void api.recordEncounter({language, entries, source: 'READER', kind: 'DISPLAYED',
        bookTitle: passage.title, visit}).catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [viewport, revision, visit, language, passage, paragraphs, selection]);

  return <>
    <ScrollView contentContainerStyle={styles.content} scrollEventThrottle={100}
      onLayout={event => {const height = event.nativeEvent.layout.height; setViewport(old => ({...old, height}));}}
      onScroll={event => {const top = event.nativeEvent.contentOffset.y; setViewport(old => ({...old, top})); activity.tick();}}>
      <Title>{passage.title}</Title>
      <Body muted>{[date(issue.day), languageName(language), passage.level, passage.interest, t('AI story')].filter(Boolean).join(' · ')}</Body>
      {passage.words.length ? <Choice label={t('Highlight {count, plural, one {# review word} other {# review words}}', {count: passage.words.length})}
        value={highlight} change={setHighlight} /> : <Body muted>{passage.queueRequested
          ? t('No review words fit today’s story.') : t('Written without your review queue.')}</Body>}
      {paragraphs.map((parts, i) => <Text key={i} style={styles.prose}
        onLayout={event => {
          if (layouts.current[i]?.top === event.nativeEvent.layout.y) return;
          layouts.current[i] = {...layouts.current[i], top: event.nativeEvent.layout.y};
          update(n => n + 1);
        }}
        onTextLayout={event => {
          const lines = event.nativeEvent.lines;
          const previous = layouts.current[i]?.lines;
          if (previous?.length === lines.length && lines.every((line, j) =>
            previous[j].text === line.text && previous[j].height === line.height && previous[j].y === line.y)) return;
          layouts.current[i] = {...layouts.current[i], lines};
          update(n => n + 1);
        }}>
        {parts.map(part => part.word ?
          <Text key={part.index} style={highlight && part.target ? styles.mark : undefined}
            onPress={() => {activity.tick(); setSelection({entry: part.text, context: passage.paragraphs[i], start: part.start});}}>
            {part.text}
          </Text> : part.text)}
      </Text>)}
      <Body muted>{t('Tap any word to see its meaning or save it for review.')}</Body>
      <Button variant="secondary" loading={bookmark.isPending} onPress={() => bookmark.mutate()}>
        {issue.bookmarked ? t('Remove bookmark') : t('Bookmark')}
      </Button>
      {bookmark.isError && <Body>{t('Couldn’t update this bookmark. Please try again.')}</Body>}
    </ScrollView>
    {!!selection && <DailyWord selection={selection} language={language} title={passage.title}
      open={setSelection} close={() => setSelection(undefined)} />}
  </>;
}

function DailyWord({selection, language, title, open, close}: {
  selection: Selection; language: string; title: string; open: (next: Selection) => void; close: () => void;
}) {
  const {t} = useTranslation();
  const {profile, firebaseUser} = useAuth();
  const [limit, setLimit] = useState(false);
  const heading = useRef<View>(null);
  const recorded = useRef<Selection | null>(null);
  const target = selection.language ?? language;
  const fluent = profile?.fluentLangs.find(code => code !== target) ?? (target === 'EN' ? 'UK' : 'EN');
  const lookup = useQuery({
    queryKey: ['daily-read', firebaseUser?.uid, 'lookup', target, fluent, selection],
    queryFn: () => api.discover(selection.entry, target, fluent, selection.context, !selection.resolved, selection.sense, selection.resolved, selection.start),
    retry: false, gcTime: 0,
  });
  const word = lookup.data;
  useEffect(() => {
    if (!word || recorded.current === selection) return;
    recorded.current = selection;
    void api.recordEncounter({language: word.language, entries: [word.entry], source: 'READER', kind: 'INSPECTED',
      context: selection.context, bookTitle: title}).catch(() => {});
  }, [selection, word, title]);
  return <>
    <Sheet visible={!limit} onClose={close}>
      {word ? <WordSheet key={word.entry} lookup={{...word, sourceContext: selection.context ?? word.sourceContext}}
        contextEntry={selection.entry} wordStart={selection.start}
        sourceTitle={selection.context ? title : undefined} language={target}
        startingSense={initialSenseIndex(word, selection.context, selection.sense, selection.resolved)}
        focusedGroup={null} targetHeading={heading}
        openWord={(entry, context, code, sense, resolved) => open({entry, context, language: code, sense, resolved})}
        openPart={entry => open({entry})} onLimit={() => setLimit(true)} requestEntry={null}>
        <Button variant="text" onPress={close}>{t('Back to the story')}</Button>
      </WordSheet> : lookup.isPaused ? <Body>{t('You’re offline.')}</Body> : lookup.isError ?
        <Button variant="text" onPress={() => void lookup.refetch()}>{t('Couldn’t open this word. Try again')}</Button>
        : <LoadingMark accessibilityLabel={t('Opening the entry…')} />}
    </Sheet>
    <PaywallModal visible={limit} context="item-cap" onClose={() => setLimit(false)} />
  </>;
}

const useStyles = createThemedStyles(colors => ({
  screen: {flex: 1, backgroundColor: colors.canvas},
  tabs: {flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, borderBottomColor: colors.line, borderBottomWidth: 1},
  tab: {flexGrow: 1, paddingHorizontal: 5, minHeight: 46, justifyContent: 'center', alignItems: 'center'},
  selected: {borderBottomWidth: 2, borderBottomColor: colors.primary},
  content: {padding: 22, gap: 16, paddingBottom: 72},
  row: {borderBottomColor: colors.line, borderBottomWidth: 1, paddingVertical: 12, gap: 4},
  link: {color: colors.primary, fontSize: 15, fontFamily: fonts.sansSemibold},
  pressed: {opacity: 0.65},
  choice: {flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46},
  choiceText: {flex: 1, color: colors.ink, fontSize: 15, fontFamily: fonts.sansMedium},
  prose: {fontFamily: fonts.serifRegular, color: colors.ink, fontSize: 19, lineHeight: serifLineHeight(21)},
  mark: {textDecorationLine: 'underline', textDecorationStyle: 'dashed', color: colors.primary},
}));
