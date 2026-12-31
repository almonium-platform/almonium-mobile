import { InlineTranslation } from '@/components/inline-translation';
import { LoadingMark } from '@/components/loading-mark';
import { ContextPreview } from '@/components/context-preview';
import { MeaningMode, useMeaningMode } from '@/components/meaning-mode';
import { WordHistory } from '@/components/word-history';
import { AffixGuide } from '@/components/affix-guide';
import { affixQuery } from '@/src/affixes';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PronunciationButton, accentName } from '@/components/pronunciation-button';
import { useRecentLookups } from '@/src/use-recent-lookups';
import { useOnline } from '@/src/use-online';
import { usePronunciation } from '@/src/use-pronunciation';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Keyboard,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
  type ViewProps,
} from 'react-native';

import { GrammarNote } from '@/components/context-grammar';
import { AppHeader } from '@/components/app-header';
import { EntryDraft } from '@/components/entry-draft';
import { PaywallModal, type PaywallContext } from '@/components/paywall-modal';
import { Button, SectionLabel } from '@/components/ui';
import { WordContextAction } from '@/components/word-context-action';
import { api, ApiError } from '@/src/api';
import { GoogleTranslateCredit } from '@/components/google-translate-credit';
import { analytics, trackFirst } from '@/src/analytics';
import { useTargetLanguage } from '@/src/target-language';
import { useAuth } from '@/src/auth-context';
import { bookExampleParts, bookExampleReaderParams, bookExamplesFor, bookSourceLine, type BookExample } from '@/src/book-examples';
import { createCardDraft } from '@/src/card-utils';
import { config } from '@/src/config';
import {
  entryPhase,
  initialSenseIndex,
  missCopy,
  normalizedLookupEntry,
  orderedPronunciations,
  passageTokens,
  readingSelection,
  senseMeanings,
  sentenceWords,
  tokenizeSentence,
  wantedLater,
  wantedNext,
  wantedObservation,
  wantedPauseMs,
  wantedPolls,
  WANTED_POLL_LIMIT_MS,
  type DiscoverLookup,
} from '@/src/discover';
import { entryShareMessage } from '@/src/entry-share';
import { citedParts, lexemeFacts, readingLabel, partOfSpeechLabel, senseFacts } from '@/src/entry-shape';
import { Syllables } from '@/components/syllables';
import { ShareSheet } from '@/components/share-to-chat';
import { ShareIcon } from '@/components/share-icon';
import { leadsWithTranscription, readingGroups, transcriptionShown, usePlainLetters } from '@/src/said';
import { languageName } from '@/src/languages';
import { freeSavedItemLimit } from '@/src/limits';
import { useNotice } from '@/src/notice-context';
import { createThemedStyles, fonts, titleLineHeight, shadows, useTheme } from '@/src/theme';
import { translationLine } from '@/src/translation-line';

/** Chinese, Japanese and Korean have no italic of their own: a cited word there stays upright. */
const UPRIGHT = new Set(['JA', 'ZH', 'KO']);

/** A grammar line with the words of the entry's language in it printed apart: "said of montre or horloge", the two nouns in italics. */
function citedLine(line: string, language: string) {
  return citedParts(line).map((part, at) => part.cited && !UPRIGHT.has(language)
    ? <Text key={at} style={{ fontStyle: 'italic' }}>{part.text}</Text>
    : part.text);
}

function PassageTranslation({ passage, sentences, language, fluent }: {
  passage: string;
  sentences: string[];
  language: string;
  fluent: string;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const client = useQueryClient();
  const {firebaseUser} = useAuth();
  const queryKey = ['discover-translation', language, fluent, sentences];
  const cached = useQuery({
    queryKey,
    queryFn: () => api.translatePassage(language, fluent, sentences),
    staleTime: 60_000,
    retry: false,
  });
  const translate = useMutation({
    mutationFn: () => api.translatePassage(language, fluent, sentences, 'discover'),
    onSuccess: lines => {
      client.setQueryData(queryKey, lines);
      if (firebaseUser && lines.length) void api.recordEncounter({
        language, source: 'DISCOVER', kind: 'TRANSLATED', entries: [passage],
      }).catch(() => {});
    },
    retry: false,
  });
  const lines = translate.data ?? cached.data;
  return <>
    {!lines?.length ? <Text style={styles.subhead}>{passage}</Text> : sentences.map((sentence, index) => (
      <View key={index}>
        <Text style={styles.subhead}>{sentence}</Text>
        <Text selectable style={styles.translation}>{lines[index]}</Text>
        <GoogleTranslateCredit />
      </View>
    ))}
    {!lines?.length && !cached.isPending && (
      translate.isPending ? <LoadingMark accessibilityLabel={t('Translating…')} /> :
      translate.error instanceof ApiError && translate.error.status === 429 ?
        <Text accessibilityLiveRegion="polite" style={styles.hint}>{t('Translation limit reached. Try again later.')}</Text> : <>
        {translate.isError && <Text accessibilityLiveRegion="polite" style={styles.hint}>{t('Translation unavailable. Try again.')}</Text>}
        <Pressable accessibilityRole="button" style={styles.breakdownToggle} onPress={() => translate.mutate()}>
          <Text style={styles.breakdownTitle}>{t('Translate into {language} with Google', {language: languageName(fluent)})}</Text>
        </Pressable>
      </>
    )}
  </>;
}

export default function LookupScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const online = useOnline();
  const params = useLocalSearchParams<{ text?: string }>();
  const { firebaseUser, profile } = useAuth();
  const queryClient = useQueryClient();
  const { language: target, activeLanguages, chooseLanguage: setLanguage } = useTargetLanguage();
  const language = target || 'EN';
  const [affix, setAffix] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [passage, setPassage] = useState('');
  const [expandedPassage, setExpandedPassage] = useState('');
  const [showTranslations, setShowTranslations] = useState(false);
  const showBreakdown = !!passage && expandedPassage === passage;
  const resolution = useQuery({
    queryKey: ['discover-resolution', language, passage],
    enabled: Boolean(passage),
    queryFn: () => api.resolvePassage(language, passage),
    refetchInterval: query => query.state.data?.status === 'pending' ? 2000 : false,
    retry: false,
  });
  const resolve = useMutation({
    mutationFn: ({language, passage}: {language: string; passage: string}) => api.requestResolution(language, passage),
    onSuccess: (result, input) => queryClient.setQueryData(['discover-resolution', input.language, input.passage], result),
  });
  const resolvingHere = resolve.variables?.passage === passage && resolve.variables.language === language;
  const unresolved = resolution.data?.status === 'unresolved';
  const tokens = unresolved
    ? sentenceWords(passage).map(({word, wordStart}) => ({word, wordStart, label: word, context: passage, senseId: undefined, unit: undefined, analysis: undefined}))
    : passageTokens(resolution.data);
  const [lookup, setLookup] = useState<DiscoverLookup | null>(null);
  const scroll = useRef<ScrollView>(null);
  const sheetPositions = useRef<number[]>([]);
  const scrollContent = useRef<View>(null!);
  const targetHeading = useRef<View>(null);
  const [focusedGroup, setFocusedGroup] = useState<number | null>(null);
  useEffect(() => {
    if (focusedGroup === null) return;
    const frame = requestAnimationFrame(() => {
      if (scrollContent.current) targetHeading.current?.measureLayout(scrollContent.current,
        (_x, y) => scroll.current?.scrollTo({y, animated: false}));
    });
    return () => cancelAnimationFrame(frame);
  }, [lookup, focusedGroup]);
  const [startingSense, setStartingSense] = useState(0);
  const history = useRecentLookups(firebaseUser?.uid, language);
  const showNotice = useNotice();
  const [paywallContext, setPaywallContext] = useState<PaywallContext | null>(null);
  const handledSharedText = useRef('');
  // Since when the sheet has been waiting for an entry that is being written, how long it pauses before it asks
  // again, and whether it has looked the word up again.
  const waiting = useRef<{ since: number; pause: number; lookedUpAgain: boolean } | null>(null);

  const translationLanguageFor = (target: string) =>
    profile?.fluentLangs.find((code) => code !== target) ?? (target === 'EN' ? 'UK' : 'EN');
  const fluent = translationLanguageFor(language);
  const sentences = resolution.data?.sentences?.length
    ? resolution.data.sentences.map(sentence => sentence.text)
    : passage.trim().replace(/\s+/g, ' ').match(/[^.!?…]+(?:[.!?…]+["»“”’]?|$)/g)?.map(s => s.trim()).filter(Boolean) ?? [passage];
  const matchedIds = [...new Set(tokens.flatMap(token =>
    token.unit?.status === 'matched' && token.senseId ? [token.senseId] : []))];
  const translations = useQuery({
    queryKey: ['passage-translations', language, fluent, matchedIds],
    enabled: showBreakdown && showTranslations && matchedIds.length > 0,
    queryFn: () => api.senseTranslations(language, fluent, matchedIds),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const routeVersion = useRef(0);
  // Changing the target in another tab also retires the old search and any outstanding result.
  const sheetLanguage = useRef(language);
  useEffect(() => {
    if (sheetLanguage.current === language) return;
    sheetLanguage.current = language;
    routeVersion.current++;
    setAffix(null);
    setLookup(null);
    setPassage('');
  }, [language]);
  const lookupMutation = useMutation({
    mutationFn: async ({ entry, sourceContext, targetLanguage, resolved, senseId, wordStart, tokenIndex }: { entry: string; wordStart?: number; refresh?: boolean; tokenIndex?: number; sourceContext?: string; targetLanguage?: string; senseId?: string; targetLexemeId?: string; version: number; resolved?: boolean }) => {
      const asked = targetLanguage ?? language;
      return api.discover(entry, asked, translationLanguageFor(asked), sourceContext, !resolved, senseId, resolved, wordStart,
        tokenIndex == null ? undefined : tokens[tokenIndex]?.unit?.grammar?.verbForm);
    },
    onSuccess: (result, variables) => {
      if (variables.version !== routeVersion.current) return;
      void trackFirst('first_lookup', profile?.id);
      waiting.current = null;
      setLookup(result);
      if (firebaseUser && !variables.refresh) {
        void api.recordEncounter({language: result.language, entries: [result.entry], kind: 'INSPECTED',
          source: 'DISCOVER', context: result.sourceContext || variables.sourceContext})
          .then(() => queryClient.invalidateQueries({queryKey: ['word-history', firebaseUser.uid, result.language, result.entry]}))
          .catch(() => {});
      }
      const group = variables.targetLexemeId ? result.lexemes.find(word => word.id === variables.targetLexemeId)?.index ?? null : null;
      setFocusedGroup(group);
      setStartingSense(group !== null
        ? Math.max(0, result.senses.findIndex(sense => sense.lexeme === group))
        : initialSenseIndex(result, variables.sourceContext, variables.senseId, variables.resolved));
      if (result.language === language && !variables.refresh) history.remember(result.entry);
    },
  });

  const wordTarget = lookupMutation.isSuccess
    && lookupMutation.variables.sourceContext && lookupMutation.variables.version === routeVersion.current
    && lookupMutation.variables.sourceContext.trim().toLowerCase() !== lookupMutation.variables.entry.toLowerCase()
    ? lookupMutation.variables : null;

  const generation = useMutation({
    mutationFn: (shown: DiscoverLookup) => api.requestEntry(shown.entry, shown.language),
    onSuccess: (status, shown) => {
      if (status.state === 'NOT_WANTED') return;
      const wanted = {...status, state: status.state};
      setLookup(current => current === shown ? {...shown, wanted} : current);
    },
  });

  const recognition = useMutation({
    mutationFn: ({text, lang}: {text: string; lang: string}) => api.recognizesEntry(text, lang),
  });

  const {mutate: lookupEntry, reset: resetLookup} = lookupMutation;
  const {mutate: recognizeEntry, reset: resetRecognition} = recognition;
  // Discard an interrupted search so it cannot overwrite a newer entry after reconnect.
  useEffect(() => {
    if (online || !(lookupMutation.isPending || recognition.isPending)) return;
    routeVersion.current++;
    resetRecognition();
    resetLookup();
  }, [online, lookupMutation.isPending, recognition.isPending, resetLookup, resetRecognition]);
  const {refetch: refetchPassage} = resolution;
  const routeInput = useCallback((text: string) => {
    const version = ++routeVersion.current;
    const form = affixQuery(text, language);
    setAffix(form);
    if (form || !online) {
      setPassage('');
      setLookup(null);
      resetLookup();
      return;
    }
    const multiword = tokenizeSentence(text).length > 1 || /[.!?…。！？]$/u.test(text);
    const showPassage = () => {
      setExpandedPassage(text);
      setShowTranslations(false);
      if (passage === text) void refetchPassage();
      else setPassage(text);
      setLookup(null);
    };
    if (!multiword) {
      setPassage('');
      lookupEntry({entry: text, version});
    } else if (text.length > 200 || (/\s/u.test(text) && /[.!?…。！？]$/u.test(text))) showPassage();
    else recognizeEntry({text, lang: language}, {onSuccess: recognized => {
      if (version !== routeVersion.current) return;
      if (recognized) {
        setPassage('');
        lookupEntry({entry: text, version});
      } else showPassage();
    }});
  }, [online, language, passage, refetchPassage, recognizeEntry, lookupEntry, resetLookup]);

  useEffect(() => {
    const sharedText = typeof params.text === 'string' ? params.text.trim().slice(0, 500) : '';
    if (!sharedText || handledSharedText.current === sharedText) return;
    handledSharedText.current = sharedText;
    setSearch(sharedText);
    routeInput(sharedText);
  }, [routeInput, params.text]);

  // While the entry is being written the sheet asks, quietly, how the writing stands, one held request after
  // another, and once it is published looks the word up again, a single time, and shows it. It stops when the
  // reader looks something else up or leaves the tab, and after five minutes says "later" instead.
  const awaited = online && lookup && !lookupMutation.isPending && wantedPolls(lookup) ? lookup : null;
  useFocusEffect(
    useCallback(() => {
      if (!awaited) return;
      const progress = (waiting.current ??= { since: Date.now(), pause: 0, lookedUpAgain: false });
      const written = awaited.wanted?.state === 'WRITTEN';
      if (written && progress.lookedUpAgain) {
        setLookup(wantedLater(awaited));
        return;
      }
      let active = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const request = new AbortController();
      const askAfter = (pause: number) => {
        // An entry just published is looked up whatever the hour; everything else keeps to the limit.
        if ((pause || !written) && Date.now() - progress.since >= WANTED_POLL_LIMIT_MS) {
          setLookup(wantedLater(awaited));
          return;
        }
        timer = setTimeout(() => {
          const asked = Date.now();
          const after = wantedObservation(awaited.wanted);
          const answer = written
            ? api.discover(awaited.entry, awaited.language, awaited.translationLanguage, wordTarget?.sourceContext ?? awaited.sourceContext ?? undefined, true, wordTarget?.senseId, wordTarget?.resolved, wordTarget?.wordStart)
            : api.discoverWanted(awaited.entry, awaited.language, request.signal, after).then((status) => {
                const next = wantedObservation(status);
                if (active) progress.pause = next && next !== after ? 0 : wantedPauseMs(status, Date.now() - asked);
                return wantedNext(awaited, status);
              });
          answer.then(
            (next) => {
              if (!active) return;
              if (written) progress.lookedUpAgain = true;
              setLookup(next);
            },
            () => active && askAfter(wantedPauseMs(null, Date.now() - asked)),
          );
        }, pause);
      };
      askAfter(written ? 0 : progress.pause);
      progress.pause = 0;
      return () => {
        active = false;
        clearTimeout(timer);
        request.abort();
      };
    }, [awaited, wordTarget]),
  );

  function switchLanguageKeepSheet(next: string) {
    routeVersion.current++;
    sheetLanguage.current = next;
    setLanguage(next);
  }

  const searching = lookupMutation.isPending || recognition.isPending;
  function submit() {
    const input = search.trim().replace(/\s+/g, ' ');
    if (!input || searching) return;
    Keyboard.dismiss();
    routeInput(input);
  }

  function clearHistory(entry?: string) {
    history.remove(entry, () => showNotice({title: t('Something went wrong. Try again.'), tone: 'error'}));
  }

  function openPart(value: string) {
    setSearch(value);
    routeInput(value);
    scroll.current?.scrollTo({y: 0, animated: false});
  }

  function openWord(value: string, sourceContext?: string, targetLanguage?: string, senseId?: string, resolved = false, targetLexemeId?: string, wordStart?: number, tokenIndex?: number) {
    routeVersion.current++;
    const entry = normalizedLookupEntry(value);
    if (!entry) return;
    setAffix(null);
    setSearch(entry);
    if (!online) {
      setLookup(null);
      scroll.current?.scrollTo({y: 0, animated: false});
      return;
    }
    lookupMutation.mutate({ version: routeVersion.current, entry, sourceContext, targetLanguage, senseId, resolved, targetLexemeId, wordStart, tokenIndex });
  }

  const separate = useMutation({
    mutationFn: ({word, language}: {word: string; language: string; version: number}) =>
      api.discover(word, language, translationLanguageFor(language), undefined, false),
  });
  const currentPiece = !!wordTarget && separate.variables?.version === wordTarget.version;
  const alone = currentPiece ? separate.data : undefined;
  const grammar = lookup?.contextGrammar ?? (wordTarget?.tokenIndex != null ? tokens[wordTarget.tokenIndex]?.unit?.grammar : undefined);
  const parts = lookup?.contextParts ?? (wordTarget?.tokenIndex != null ? tokens[wordTarget.tokenIndex]?.unit?.parts : undefined);
  const points = Array.from(wordTarget?.sourceContext ?? '');
  const pieces = parts && parts.length > 1 ? [...new Set(parts.map(([a,b]) => points.slice(a,b).join('')))] : [];
  const shown = alone ?? lookup;
  const sheets = shown ? [shown, ...(shown.additionalEntries ?? [])] : [];
  function jumpToEntry(index: number) {
    const top = sheetPositions.current[index];
    if (top === undefined) return;
    Keyboard.dismiss();
    scroll.current?.scrollTo({y: Math.max(0, top - 12), animated: true});
  }

  return (
    <View style={styles.screen}>
      <AppHeader
        language={language}
        onLanguageChange={activeLanguages.length > 1 ? setLanguage : undefined}
      />
      <ScrollView ref={scroll} innerViewRef={scrollContent}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        <View style={styles.searchField}>
          <TextInput
            value={search}
            onChangeText={value => { routeVersion.current++; setSearch(value); }}
            onSubmitEditing={submit}
            placeholder={t('A word or a sentence in {language}', { language: languageName(language) })}
            placeholderTextColor={colors.metadata}
            returnKeyType="search"
            submitBehavior="blurAndSubmit"
            multiline
            maxLength={firebaseUser ? 500 : 400}
            style={styles.input}
          />
          {!!search && (
            <Pressable accessibilityLabel={t('Clear lookup')} hitSlop={10} onPress={() => { routeVersion.current++; setAffix(null); setSearch(''); }}>
              <Ionicons name="close-circle" size={20} color={colors.metadata} />
            </Pressable>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={t('Look up')} accessibilityState={{ busy: searching }}
            disabled={!search.trim() || searching} onPress={submit}
            style={({ pressed }) => [styles.submit, !search.trim() && styles.submitOff, pressed && styles.submitPressed]}>
            <Ionicons name="arrow-forward" size={20} color={search.trim() ? colors.onPrimary : colors.metadata} />
          </Pressable>
        </View>
        {!search.trim() && history.entries.length > 0 && (
          <View style={styles.history}>
            <View style={styles.historyHeader}>
              <SectionLabel>{t('Looked up earlier')}</SectionLabel>
              <Pressable accessibilityRole="button" style={styles.clearHistory}
                onPress={() => clearHistory()}>
                <Text style={styles.clearHistoryText}>{t('Clear history')}</Text>
              </Pressable>
            </View>
            <View style={styles.historyChips}>
              {history.entries.map((item) => (
                <View key={item} style={styles.historyChip}>
                  <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); openWord(item); }} style={styles.openRecent}>
                    <Text style={styles.historyText} numberOfLines={1}>{item}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Remove {name}', { name: item })}
                    onPress={() => clearHistory(item)} style={styles.removeRecent}>
                    <Ionicons name="close" size={17} color={colors.muted} />
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        )}
        {!online && <Text accessibilityLiveRegion="polite" style={styles.subhead}>{t('You’re offline.')}</Text>}
        {online && recognition.isError && <Text style={styles.saveError}>{t('Could not check this expression. Please try again.')}</Text>}

        {(affix || (!lookup && !search.trim() && !passage && !lookupMutation.isPending)) && (
          <AffixGuide key={affix ?? language} language={language} form={affix} open={openPart} />
        )}

        {online && Boolean(passage) && (resolution.isPending || resolution.data?.status === 'pending') && <LoadingMark />}
        {Boolean(passage) && (resolution.isError || resolution.data?.status === 'failed') && (
          <Text style={styles.errorText}>{t('This text could not be broken down. Please try again.')}</Text>
        )}
        {(unresolved || resolution.data?.status === 'completed') && (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>{unresolved ? t('Your sentence') : t('Meanings in context')}</Text>
            <PassageTranslation key={JSON.stringify([language, fluent, sentences])} passage={passage} sentences={sentences}
              language={language} fluent={fluent} />
            {!unresolved && (
              <Pressable accessibilityRole="button" accessibilityState={{expanded: showBreakdown}} style={styles.breakdownToggle}
                onPress={() => setExpandedPassage(showBreakdown ? '' : passage)}>
                <Text style={styles.breakdownTitle}>{showBreakdown ? t('Hide breakdown') : t('Show full breakdown')}</Text>
                <Ionicons name={showBreakdown ? 'chevron-up' : 'chevron-down'} size={16} color={colors.primary} />
              </Pressable>
            )}
            {!unresolved && showBreakdown && <>
              <MeaningMode definitions={!showTranslations} onChange={value => setShowTranslations(!value)} />
              {showTranslations && translations.isFetching && <LoadingMark />}
              {showTranslations && translations.isError && (
                <View>
                  <Text style={styles.hint}>{t('Translations are unavailable. Showing definitions.')}</Text>
                  <Pressable accessibilityRole="button" onPress={() => void translations.refetch()} style={styles.breakdownToggle}>
                    <Text style={styles.breakdownTitle}>{t('Try again')}</Text>
                  </Pressable>
                </View>
              )}
            </>}
            <View style={!unresolved && showBreakdown ? undefined : styles.tokens}>
              {tokens.map((token, index) => {
                const translation = showTranslations && token.senseId && token.unit?.status === 'matched'
                  ? translationLine(translations.data?.[token.senseId] ?? []) : '';
                const active = wordTarget?.sourceContext === token.context && (wordTarget.tokenIndex === index ||
                  (token.wordStart !== undefined && lookup?.contextParts?.some(([a, b]) => a <= token.wordStart! && token.wordStart! < b)));
                return (
                  <Fragment key={`${token.word}-${index}`}>
                    {showBreakdown && token.analysis && <>
                      {sentences.length > 1 && <Text style={styles.tokenText}>{token.context}</Text>}
                      <Text style={styles.eyebrow}>{t('How the sentence works')}</Text>
                      <GrammarNote note={token.analysis} language={language} />
                      <Text style={styles.eyebrow}>{t('Words and phrases')}</Text>
                    </>}
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openWord(token.word, token.context, language, token.senseId, !unresolved, undefined, token.wordStart, index)}
                      style={[showBreakdown && token.unit ? styles.breakdownRow : styles.token, active && styles.tokenActive]}>
                      <Text style={[styles.tokenText, active && styles.tokenTextActive]}>{token.label}</Text>
                      {showBreakdown && token.unit && <>
                        <Text style={styles.subhead}>
                          {translation || token.unit.definition || token.unit.meaning || (
                            token.unit.status === 'matched' ? t('Open dictionary entry') :
                            token.unit.status === 'skip' ? t('Not analyzed') : t('No exact meaning found in this context.')
                          )}
                        </Text>
                        {showTranslations && translations.isSuccess && !translation && !!token.unit.definition &&
                          <Text style={styles.hint}>{t('No translation available')}</Text>}
                        {!!token.unit.meaning && !token.unit.definition && <Text style={styles.hint}>{t('No dictionary match')}</Text>}
                      </>}
                    </Pressable>
                    {showBreakdown && lookup && wordTarget?.tokenIndex === index && (
                      <Pressable accessibilityRole="button" onPress={() => jumpToEntry(0)} style={styles.breakdownToggle}>
                        <Text style={styles.breakdownTitle}>{t('Open dictionary entry')} · {shown?.entry}</Text>
                        <Ionicons name="arrow-down" size={16} color={colors.primary} />
                      </Pressable>
                    )}
                    {showBreakdown && token.unit?.grammar && <GrammarNote note={token.unit.grammar} language={language} />}
                  </Fragment>
                );
              })}
            </View>
            {unresolved && profile?.premium && (
              online && resolvingHere && resolve.isPending ? <LoadingMark /> :
              <Button onPress={() => {
                routeVersion.current++;
                setLookup(null);
                setExpandedPassage(passage);
                resolve.mutate({language, passage});
              }}>{t('Explain the grammar and vocabulary')}</Button>
            )}
            {unresolved && !profile?.premium && (
              <Pressable accessibilityRole="button" style={styles.breakdownToggle} onPress={() => setPaywallContext('general')}>
                <Text style={styles.breakdownTitle}>{t('Explain the grammar and vocabulary with Premium')}</Text>
              </Pressable>
            )}
            {unresolved && resolvingHere && resolve.isError && (
              <Text style={styles.errorText}>{t('Could not find meanings in context. Try again.')}</Text>
            )}
            {!wordTarget && !resolve.isPending && <Text style={styles.hint}>{t('Tap a word to open its dictionary entry.')}</Text>}
          </View>
        )}

        {online && lookupMutation.isPending && (
          <View style={styles.loading}>
            <LoadingMark />
            <Text style={styles.subhead}>{t('Opening the entry…')}</Text>
          </View>
        )}

        {online && lookupMutation.isError && (
          <View style={styles.error}>
            <Ionicons name="cloud-offline-outline" size={22} color={colors.danger} />
            <Text style={styles.errorText}>
              {lookupMutation.error instanceof Error
                ? lookupMutation.error.message
                : t('This word sheet could not be loaded.')}
            </Text>
          </View>
        )}

        {lookup && !lookupMutation.isPending && lookup.requestedLanguage && (
          <View style={styles.correction} accessibilityLiveRegion="polite">
            <Text style={styles.correctionText}>
              {t('Not in {requested} — showing {language} instead.', {
                requested: languageName(lookup.requestedLanguage),
                language: languageName(lookup.language),
              })}
            </Text>
            {(activeLanguages.includes(lookup.language) && language !== lookup.language) || lookup.availableLanguages.length > 0 ? (
              <View style={styles.correctionActions}>
                {activeLanguages.includes(lookup.language) && language !== lookup.language && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => switchLanguageKeepSheet(lookup.language)}
                    style={styles.correctionChip}>
                    <Text style={styles.correctionChipText}>
                      {t('Switch to {language}', { language: languageName(lookup.language) })}
                    </Text>
                  </Pressable>
                )}
                {lookup.availableLanguages.map((other) => (
                  <Pressable
                    key={other}
                    accessibilityRole="button"
                    onPress={() => openWord(lookup.entry, undefined, other)}
                    style={styles.correctionChip}>
                    <Text style={styles.correctionChipText}>
                      {t('Read as {language}', { language: languageName(other) })}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        )}

        {lookup && !lookupMutation.isPending && (
          <>
            {sheets.length > 1 && (
              <View style={styles.entryJumps}>
                {sheets.map((sheet, index) => {
                  const first = sheet.senses[0];
                  const part = partOfSpeechLabel(first?.partOfSpeech ?? null, t);
                  return (
                    <Pressable key={index} testID="entry-jump" accessibilityRole="button"
                      onPress={() => jumpToEntry(index)}
                      style={({pressed}) => [styles.entryJump, pressed && styles.entryJumpPressed]}>
                      <Text style={styles.entryJumpText}>
                        {first?.headword || sheet.entry}
                        {part ? <Text style={styles.entryJumpPart}>{` · ${part}`}</Text> : null}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
            {sheets.map((sheet, index) => (
              <WordSheet
                key={`${lookupMutation.submittedAt}:${index}:${startingSense}:${alone?.entry ?? ''}`}
                onLayout={event => { sheetPositions.current[index] = event.nativeEvent.layout.y; }}
                lookup={sheet}
                contextEntry={wordTarget?.entry}
                contextText={wordTarget?.sourceContext}
                contextParts={alone ? undefined : parts}
                wordStart={wordTarget?.wordStart}
                language={language}
                startingSense={index === 0 && !alone ? startingSense : 0}
                focusedGroup={index === 0 ? focusedGroup : null}
                targetHeading={targetHeading}
                openWord={openWord}
                openPart={openPart}
                onLimit={() => setPaywallContext('item-cap')}
                requestEntry={index === 0 && !alone && (
                  <>
                    {profile?.premium && lookup.miss?.generation === 'ON_DEMAND' && !lookup.wanted && (
                      <Button disabled={generation.isPending} onPress={() => generation.mutate(lookup)}>
                        {t('Generate dictionary entry')}
                      </Button>
                    )}
                    {generation.variables === lookup && (generation.isError || generation.data?.state === 'NOT_WANTED') &&
                      <Text style={styles.saveError}>{t('Could not request this dictionary entry.')}</Text>}
                  </>
                )}>
                {index === 0 && !alone && wordTarget && grammar && (
                  <GrammarNote note={grammar} language={lookup.language} />
                )}
                {index === 0 && wordTarget && pieces.length > 0 && (
                  alone ? <Pressable accessibilityRole="button" style={styles.breakdownToggle} onPress={() => separate.reset()}>
                    <Text style={styles.breakdownTitle}>{t('← Back to “{phrase}” in this sentence', {phrase: lookup.entry})}</Text>
                  </Pressable> : <>
                    <Text style={styles.hint}>{t('Look up separately')}</Text>
                    <View style={styles.tokens}>
                      {pieces.map(word => <Pressable key={word} accessibilityRole="button" style={styles.token}
                        onPress={() => separate.mutate({word, language: lookup.language, version: wordTarget.version})}>
                        <Text style={styles.tokenText}>{word}</Text>
                      </Pressable>)}
                    </View>
                    {currentPiece && separate.isPending && <LoadingMark />}
                    {currentPiece && separate.isError && <Text style={styles.errorText}>{t('This word sheet could not be loaded.')}</Text>}
                  </>
                )}
                {index === 0 && !alone && profile && wordTarget?.sourceContext ? (
                  <WordContextAction
                    target={wordTarget}
                    selectedWord={wordTarget.entry}
                    lookup={lookup}
                    senseId={wordTarget.senseId}
                    resolved={wordTarget.resolved}
                    premium={!!profile.premium}
                    onPremium={() => setPaywallContext('word-context')}
                    onResolve={async () => {
                      await api.requestResolution(wordTarget.targetLanguage ?? language, wordTarget.sourceContext!, wordTarget.entry, wordTarget.wordStart);
                      if (wordTarget.version === routeVersion.current) lookupEntry({...wordTarget, refresh: true});
                    }}
                  />
                ) : null}
              </WordSheet>
            ))}
          </>
        )}
      </ScrollView>
      <PaywallModal
        context={paywallContext ?? 'general'}
        visible={Boolean(paywallContext)}
        onClose={() => setPaywallContext(null)}
      />
    </View>
  );
}

/** Each parent entry owns its selection, pronunciation player, examples and save state. */
export function WordSheet({
  lookup, language, sourceTitle, contextEntry, contextText, contextParts, wordStart, startingSense, focusedGroup, targetHeading, openWord, openPart, onLimit, requestEntry, children, onLayout,
}: {
  onLayout?: ViewProps['onLayout'];
  lookup: DiscoverLookup;
  language: string;
  sourceTitle?: string;
  contextEntry?: string;
  contextText?: string;
  contextParts?: [number, number][];
  wordStart?: number;
  startingSense: number;
  focusedGroup: number | null;
  targetHeading: React.RefObject<View | null>;
  openWord: (word: string, context?: string, language?: string, senseId?: string, resolved?: boolean, lexemeId?: string) => void;
  openPart: (value: string) => void;
  onLimit: () => void;
  requestEntry: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const online = useOnline();
  const { firebaseUser, profile } = useAuth();
  const queryClient = useQueryClient();
  const showNotice = useNotice();
  const meanings = useMeaningMode(lookup, profile);
  const signInForTranslation = profile ? undefined : () => router.push('/(auth)/sign-in');
  const [senseIndex, setSenseIndex] = useState(startingSense);
  /** Where the language does not lead with its transcription, the reader opened it on this sheet. */
  const [transcriptionOpen, setTranscriptionOpen] = useState(false);
  const [plainLetters, togglePlainLetters] = usePlainLetters();
  const [saved, setSaved] = useState(false);
  /** The senses whose book sentences after the first have been opened, by sense key. */
  const [moreFromBooks, setMoreFromBooks] = useState<string[]>([]);
  /** The book sentence whose reader is being opened. */
  const [openingExample, setOpeningExample] = useState<BookExample | null>(null);
  const sheetLanguage = lookup.language || language;
  const selectedSense = lookup.senses[senseIndex];
  const [chatUrl, setChatUrl] = useState('');
  const wordShare = entryShareMessage(config.webBaseUrl, lookup.language, selectedSense, false);
  const learnerVariety = profile?.learners.find((learner) => learner.language === sheetLanguage)?.variety;
  const pronunciations = useMemo(
    () => orderedPronunciations(lookup.pronunciations, learnerVariety),
    [lookup, learnerVariety],
  );
  const { applicable, highlighted } = readingSelection(pronunciations, lookup.senses, selectedSense?.index);
  // Where the language does not lead with its transcription (Ukrainian, Spanish), it waits to be asked for.
  const transcriptionFolds = !leadsWithTranscription(lookup.pronunciationGuide) && pronunciations.some(item => !!item.ipa);
  const showsTranscription = leadsWithTranscription(lookup.pronunciationGuide) || transcriptionOpen;
  const canRespell = pronunciations.some(item => !!item.respelling);
  const searched = (lookup.matchedText ?? lookup.entry).trim().normalize().toLowerCase();
  const usageProps = (phrase: string) => phrase.trim().normalize().toLowerCase() === searched
    ? { testID: 'usage-match', style: styles.usageMatch } : {};
  const player = usePronunciation(selectedSense?.headword || lookup.entry || '', learnerVariety || sheetLanguage.toLowerCase(), lookup);
  const primary = highlighted.find(item => item.form) ?? highlighted[0] ?? applicable[0];
  const entryDetails = [
    partOfSpeechLabel(selectedSense?.partOfSpeech ?? null, t),
    selectedSense?.transcription && !pronunciations.length ? `/${selectedSense.transcription}/` : '',
    lookup.frequency?.band,
  ].filter(Boolean).join(' · ');
  // What each sense and each word says besides the meaning, in words, by its index.
  const facts = useMemo(
    () => ({
      senses: new Map(lookup.senses.map((sense) => [sense.index, senseFacts(sense, lookup.language, t)])),
      lexemes: new Map(lookup.lexemes.map((lexeme) => [lexeme.index, lexemeFacts(lexeme, lookup.language, t, lookup.senses)])),
    }),
    [lookup, t],
  );
  /** "meaning 2", for a reading, spelling, form or relation that belongs to some senses only. */
  const onlyFor = (senses: number[]) =>
    senses.length ? t('{count, plural, one {meaning} other {meanings}} {numbers}', { count: senses.length, numbers: senses.join(', ') }) : '';
  // Sentences from our books, asked for once the sheet is up, so the lookup never waits for them. Only lexicon
  // senses have a key to place a sentence under. A failed or empty answer leaves the sheet as it is, silently.
  const bookExamples = useQuery({
    queryKey: ['discover-book-examples', lookup.language, lookup.entry],
    queryFn: () => api.bookExamples(lookup.entry, lookup.language),
    enabled: Boolean(lookup.senses.some((sense) => sense.key)),
    staleTime: 10 * 60_000,
    retry: false,
  }).data;
  const itemsQuery = useQuery({
    queryKey: ['cards', firebaseUser?.uid, sheetLanguage],
    queryFn: () => api.cards(sheetLanguage),
    enabled: Boolean(firebaseUser && sheetLanguage),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!selectedSense) return;
      // A lexicon sense may have no translation yet: its definition is kept as the meaning then.
      const meanings = senseMeanings(selectedSense);
      const draft = createCardDraft(
        selectedSense.headword || lookup.entry,
        lookup.language,
        meanings.join('\n'),
        '',
        '',
      );
      if (lookup.sourceContext) draft.examples = [{ example: lookup.sourceContext }];
      draft.partOfSpeech = selectedSense.partOfSpeech || undefined;
      draft.selectedSense = `${selectedSense.index}: ${meanings.join(', ')}`;
      draft.sourceContext = lookup.sourceContext || undefined;
      if (sourceTitle) draft.sourceBookTitle = sourceTitle;
      await api.createCard(draft);
    },
    onSuccess: async () => {
      setSaved(true);
      void trackFirst('first_save', profile?.id);
      await queryClient.invalidateQueries({ queryKey: ['cards', firebaseUser?.uid] });
    },
  });

  /** Sends the word, or one meaning of it, with its public page. Open to guests: the page needs no account. */
  async function shareEntry(message: string, kind: 'word' | 'sense') {
    if (profile) {
      setChatUrl(message.slice(message.lastIndexOf('\n') + 1));
      return;
    }
    try {
      const { action } = await Share.share({ message });
      if (action === Share.sharedAction) analytics.track('share_link_created', { kind, method: 'sent' });
    } catch (error) {
      // The browser build reports a sheet that was closed again as an error; nothing went wrong then.
      if (error instanceof Error && error.name === 'AbortError') return;
      showNotice({ title: t('Could not share'), message: t('Try again.'), tone: 'error' });
    }
  }

  function keepWord() {
    if (!profile?.premium && (itemsQuery.data?.length ?? 0) >= freeSavedItemLimit) {
      onLimit();
      return;
    }
    saveMutation.mutate();
  }

  /** Opens the reader at a book sentence. The reader is addressed by the book's id, which the edition's public page gives. */
  async function openBookExample(example: BookExample) {
    if (openingExample) return;
    setOpeningExample(example);
    const editionSlug = example.book.editionSlug;
    try {
      const book = await queryClient.fetchQuery({
        queryKey: ['public-book', editionSlug],
        networkMode: 'always',
        retry: false,
        queryFn: () => api.publicBook(editionSlug),
        staleTime: 10 * 60_000,
      });
      router.push({ pathname: '/reader/[bookId]', params: bookExampleReaderParams(example, book) });
    } catch (error) {
      showNotice({ title: t('Could not load this book'), message: error instanceof Error ? error.message : t('Please try again.'), tone: 'error' });
    } finally {
      setOpeningExample(null);
    }
  }

  return (
    <View testID="word-sheet" style={styles.wordSheet} onLayout={onLayout}>
      {!!chatUrl && <ShareSheet url={chatUrl} onClose={() => setChatUrl('')} />}
      {children}
      <View style={styles.entryHeading}>
        <View style={styles.entryCopy}>
          <Text testID="headword" style={styles.entry}>{selectedSense?.headword || lookup.entry}</Text>
          {!!entryDetails && <Text style={styles.entryMeta}>{entryDetails}</Text>}
        </View>
        <PronunciationButton player={player} reading={primary} compact />
        {wordShare && (
          <Pressable accessibilityRole="button" accessibilityLabel={t('Share this word')}
            onPress={() => void shareEntry(wordShare, 'word')} style={styles.audioButton}>
            <ShareIcon />
          </Pressable>
        )}
      </View>

      {player.failed && <Text accessibilityRole="alert" style={styles.hint}>{t('The clip could not be played. Please try again.')}</Text>}
      {pronunciations.length > 0 && (
        <View style={styles.pronunciations}>
          {readingGroups(pronunciations, plainLetters).map(({ accents, common }, groupIndex) => (
            <View key={groupIndex} style={styles.pronunciations}>
              {common && (
                <View style={styles.sharedReading}>
                  {common.syllables && <Syllables parts={common.syllables} />}
                  {showsTranscription && common.sound && (
                    <Text testID="transcription" style={styles.ipa}>{transcriptionShown(common.sound, plainLetters)}</Text>
                  )}
                </View>
              )}
              <View style={common?.sound && showsTranscription ? styles.sharedReading : styles.pronunciations}>
                {accents.map((item, index) => {
                  const varietyLabel = accentName(lookup.language, item.variety, t);
                  const selected = highlighted.includes(item);
                  return (
                    <View testID="reading" key={`${item.variety ?? 'variety'}-${index}`} accessibilityState={{ selected }} style={[styles.pronunciation, selected && {backgroundColor: colors.accentSoft, borderLeftWidth: 3, borderColor: colors.primary}]}>
                      <View style={common?.sound && showsTranscription ? styles.sharedReading : styles.pronunciationCopy}>
                        <Text style={styles.pronunciationVariety}>{item.form ? readingLabel(item, lookup.lexemes, t) + ' · ' : ''}{varietyLabel}</Text>
                        {!!item.senses?.length && item.senses.length < lookup.senses.length && (
                          <Text style={styles.hint}>{onlyFor(item.senses)}</Text>
                        )}
                        {!!item.spelling && item.spelling !== item.reading && <Text style={styles.wordForm}>{item.spelling}</Text>}
                        {!!item.reading && <Text style={styles.ipa}>{item.reading}</Text>}
                        {!!item.qualifier && <Text style={styles.hint}>{item.qualifier}</Text>}
                        {!common && item.syllables && <Syllables parts={item.syllables} />}
                        {!common?.sound && showsTranscription && !!transcriptionShown(item, plainLetters) && <Text testID="transcription" style={styles.ipa}>{transcriptionShown(item, plainLetters)}</Text>}
                        {!!item.context && <Text style={styles.hint}>{item.context}</Text>}
                        {item.clipStatus === 'unverified' && (
                          <Text style={styles.unverified}>{t('unverified')}</Text>
                        )}
                      </View>
                      <PronunciationButton player={player} reading={item} label={varietyLabel} />
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
          {(transcriptionFolds || (showsTranscription && canRespell)) && (
            <View style={styles.saidAs}>
              {transcriptionFolds && (
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: transcriptionOpen }} hitSlop={8}
                  onPress={() => setTranscriptionOpen(open => !open)}>
                  <Text style={styles.saidAsChoice}>{transcriptionOpen ? t('Hide transcription') : t('Show transcription')}</Text>
                </Pressable>
              )}
              {showsTranscription && canRespell && (
                <Pressable accessibilityRole="button" hitSlop={8} onPress={togglePlainLetters}
                  accessibilityHint={t('Write the transcription out in ordinary letters, like shih-BOO-kuh')}>
                  <Text style={styles.saidAsChoice}>{plainLetters ? t('Phonetic symbols') : t('Plain letters')}</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      )}

      {firebaseUser && <WordHistory language={lookup.language} entry={lookup.entry} revision={saved} />}
      {lookup.provider === 'lexicon' && lookup.language === language && (
        <AffixGuide language={lookup.language} word={lookup.entry} open={openPart} />
      )}
      {!!lookup.homophones?.length && (
        <Text style={styles.wordFact}>
          {t('Sounds like')}{'  '}
          {lookup.homophones.map((other, at) => (
            <Text key={other.word}>
              {at > 0 && '  ·  '}
              <Text accessibilityRole="link" style={styles.wordLink}
                onPress={() => openWord(other.word, undefined, lookup.language)}>{other.word}</Text>
              {pronunciations.some(item => item.variety && !other.varieties.includes(item.variety))
                && other.varieties.length > 0 && ' ' + other.varieties.join(', ')}
              {lookup.senses.some(sense => !other.senses.includes(sense.index))
                && other.senses.length > 0 && ' ' + onlyFor(other.senses)}
            </Text>
          ))}
        </Text>
      )}
      {!!lookup.sourceContext && <>
        <SectionLabel>{t('Where you met it')}</SectionLabel>
        <ContextPreview text={contextText || lookup.sourceContext} parts={contextParts} entry={contextEntry || lookup.entry} wordStart={wordStart} style={styles.context} />
        <InlineTranslation lookup={lookup} text={contextText || lookup.sourceContext} privateContext onSignIn={signInForTranslation} />
      </>}
      {meanings.toggle}
      <View style={styles.senses}>
        {!!lookup.senses.length && wantedPolls(lookup) && !!entryPhase(lookup.wanted?.phase, t) && (
          <Text accessibilityLiveRegion="polite" style={styles.subhead}>{entryPhase(lookup.wanted?.phase, t)}</Text>
        )}
        {lookup.senses.length ? (
          lookup.senses.map((sense, index) => {
            const said = facts.senses.get(sense.index);
            const secondary = meanings.secondary(sense);
            // A word is headed where its first sense stands: its part of speech, its grammar and what holds for all its senses.
            const word =
              sense.lexeme !== null && lookup.senses[index - 1]?.lexeme !== sense.lexeme
                ? lookup.lexemes.find((lexeme) => lexeme.index === sense.lexeme)
                : undefined;
            const wordFacts = word && facts.lexemes.get(word.index);
            const collocations = sense.collocations;
            const fromBooks = bookExamplesFor(bookExamples, sense.key);
            const allFromBooks = !!sense.key && moreFromBooks.includes(sense.key);
            const meaningShare = index === senseIndex ? entryShareMessage(config.webBaseUrl, lookup.language, sense, true) : null;
            return (
            <View key={`${sense.index}-${sense.headword}`}>
            {word && wordFacts && (
              <View testID="word-details" ref={word.index === focusedGroup ? targetHeading : undefined} collapsable={false}
                style={[styles.word, index > 0 && styles.senseDivider, word.index === focusedGroup && {backgroundColor: colors.accentSoft}]}>
                <Text style={styles.wordHead}>
                  {word.lemma !== (selectedSense?.headword || lookup.entry) && <Text style={styles.wordLemma}>{word.lemma}  </Text>}
                  <Text style={styles.wordPart}>{partOfSpeechLabel(word.partOfSpeech, t)}</Text>
                  {wordFacts.grammar.map((mark, at) => <Text key={at}> · {citedLine(mark, lookup.language)}</Text>)}
                </Text>
                {wordFacts.structure?.map((line, at) => <Text key={at} style={styles.wordFact}>{line}</Text>)}
                {!!wordFacts.note && <Text style={styles.wordFact}>{wordFacts.note}</Text>}
                {wordFacts.spellings.length > 0 && (
                  <Text style={styles.wordFact}>
                    {t('Spelled')}{'  '}
                    {wordFacts.spellings.map((spelling, at) => (
                      <Text key={`${spelling.text}-${at}`}>
                        {at > 0 && '  ·  '}
                        <Text style={styles.wordForm}>{spelling.text}</Text>
                        {[spelling.where, onlyFor(spelling.senses)].filter(Boolean).map((part) => ` ${part}`).join(',')}
                      </Text>
                    ))}
                  </Text>
                )}
                {wordFacts.forms.length > 0 && (
                  <Text style={styles.wordFact}>
                    {t('Forms')}{'  '}
                    {wordFacts.forms.map((form, at) => (
                      <Text key={`${form.form}-${at}`}>
                        {at > 0 && '  ·  '}
                        <Text style={styles.wordForm}>{form.form}</Text>
                        {[form.label, onlyFor(form.senses)].filter(Boolean).map((part) => ` ${part}`).join(',')}
                      </Text>
                    ))}
                  </Text>
                )}
                {wordFacts.relations.length > 0 && (
                  <Text style={styles.wordFact}>
                    {t('Related')}{'  '}
                    {wordFacts.relations.map((relation, at) => (
                      <Text key={`${relation.lemma}-${at}`}>
                        {at > 0 && '  ·  '}
                        {relation.label}{' '}
                        <Text
                          accessibilityRole="link"
                          onPress={() => openWord(relation.lemma, undefined, lookup.language, undefined, false, relation.targetLexemeId)}
                          style={styles.wordLink}>
                          {relation.lemma}
                        </Text>
                        {[relation.partOfSpeech, onlyFor(relation.senses)].filter(Boolean).map((part) => ` ${part}`).join(',')}
                        {!!relation.why && <Text style={styles.hint}>{'\n'}{relation.why}</Text>}
                      </Text>
                    ))}
                  </Text>
                )}
              </View>
            )}
            <Pressable testID="sense" accessibilityState={{selected: index === senseIndex}}
              onPress={() => {
                setSenseIndex(index);
                setSaved(false);
              }}
              style={[styles.sense, index > 0 && !word && index !== senseIndex && index - 1 !== senseIndex && styles.senseDivider, index === senseIndex && lookup.senses.length > 1 && styles.senseChosen]}>
              <Text style={[styles.senseNumber, senseIndex >= 0 && index !== senseIndex && styles.senseNumberMuted]}>
                {sense.index}
              </Text>
              <View style={styles.senseCopy}>
                <View style={styles.meaningRow}>
                  <Text style={[styles.meaning, senseIndex >= 0 && index !== senseIndex && styles.meaningMuted]}>
                    {meanings.lead(sense) || t('Meaning not supplied')}
                  </Text>
                  {!!sense.cefr && (
                    <View style={styles.cefr}>
                      <Text style={styles.cefrText}>{sense.cefr}</Text>
                    </View>
                  )}
                </View>
                {said && (said.marks.length > 0 || said.grammar.length > 0) && (
                  <Text style={styles.marks}>
                    <Text style={styles.mark}>{said.marks.join(' · ')}</Text>
                    {said.marks.length > 0 && said.grammar.length > 0 && ' · '}
                    {said.grammar.map((mark, at) => <Text key={at}>{at > 0 && ' · '}{citedLine(mark, lookup.language)}</Text>)}
                  </Text>
                )}
                {!!secondary && (
                  <Text style={[styles.definition, senseIndex >= 0 && index !== senseIndex && styles.definitionMuted]}>
                    {secondary}
                  </Text>
                )}
                {lookup.provider === 'lexicon' && (
                  <InlineTranslation lookup={lookup} text={sense.definition} onSignIn={signInForTranslation} />
                )}
                {index === senseIndex && !!sense.senseSpellings?.length && <Text style={styles.saidWith}>{t('Spelled')}  {sense.senseSpellings.join(' · ')}</Text>}
                {index === senseIndex && sense.glossNotes?.map((note, at) => <Text key={at} style={styles.hint}>{note}</Text>)}
                {index === senseIndex && sense.hints?.map((hint, at) => <Text key={at} style={styles.saidWith}>{t('Hint')}  {hint}</Text>)}
                {index === senseIndex && !!said?.note && <Text style={styles.saidWith}>{said.note}</Text>}
                {index === senseIndex &&
                  sense.examples.map((example, exampleIndex) => (
                    <View key={`${exampleIndex}-${example.text}`} style={styles.example}>
                      <Text style={styles.context}>“{example.text}”</Text>
                      <InlineTranslation lookup={lookup} text={example.text} supplied={example.translation} onSignIn={signInForTranslation} />
                    </View>
                  ))}
                {index === senseIndex && fromBooks.length > 0 && (
                  // Sentences from our books, apart from the dictionary's own: the first, and the rest on request.
                  // The line under each says whose text it is; a tap opens the reader at the sentence.
                  <View testID="from-books" style={styles.fromBooks}>
                    <Text style={styles.fromBooksLabel}>{t('From books')}</Text>
                    {(allFromBooks ? fromBooks : fromBooks.slice(0, 1)).map((example, at) => {
                      const parts = bookExampleParts(example);
                      return (
                        <View key={`${at}-${example.book.editionSlug}`}>
                          <Pressable
                            testID="book-example"
                            accessibilityRole="link"
                            onPress={() => void openBookExample(example)}
                            style={({ pressed }) => [styles.bookExample, (pressed || example === openingExample) && styles.bookExamplePressed]}>
                            <Text style={styles.context}>
                              {parts.before}<Text style={styles.bookExampleWord}>{parts.word}</Text>{parts.after}
                            </Text>
                            <Text style={styles.bookSource}>{bookSourceLine(example.book, t)}</Text>
                          </Pressable>
                          <InlineTranslation lookup={lookup} text={example.text} onSignIn={signInForTranslation} />
                        </View>
                      );
                    })}
                    {!allFromBooks && fromBooks.length > 1 && (
                      <Pressable
                        testID="more-from-books"
                        accessibilityRole="button"
                        hitSlop={8}
                        onPress={() => setMoreFromBooks((keys) => [...keys, sense.key!])}
                        style={styles.moreFromBooks}>
                        <Text style={styles.moreFromBooksText}>{t('More from books')}</Text>
                      </Pressable>
                    )}
                  </View>
                )}
                {index === senseIndex && sense.frames.length > 0 && (
                  <Text style={styles.saidWith}>
                    {t('Pattern')}{'  '}
                    {sense.frames.map((frame, at) => (
                      <Text key={frame}>
                        {at > 0 && (sense.patterns ? '\n' : '  ·  ')}
                        <Text style={styles.frame}><Text {...usageProps(frame)}>{frame}</Text></Text>
                        {!!sense.patterns?.[frame] && <Text style={styles.hint}>  {sense.patterns[frame]}</Text>}
                      </Text>
                    ))}
                  </Text>
                )}
                {index === senseIndex && collocations.length > 0 && (
                  <Text style={styles.saidWith}>
                    {t('Often')}{'  '}
                    <Text style={styles.collocation}>
                      {collocations.map((phrase, at) => (
                        <Text key={phrase}>{at > 0 && '  ·  '}<Text {...usageProps(phrase)}>{phrase}</Text></Text>
                      ))}
                    </Text>
                  </Text>
                )}
                {index === senseIndex && sense.antonyms.length > 0 && (
                  <Text style={styles.saidWith}>
                    {t('Opposite')}{'  '}
                    {sense.antonyms.map((antonym, at) => (
                      <Text key={`${antonym}-${at}`}>
                        {at > 0 && '  ·  '}
                        <Text accessibilityRole="link" onPress={() => openWord(antonym, undefined, lookup.language)} style={styles.wordLink}>{antonym}</Text>
                        {!!sense.antonymPartsOfSpeech?.[at] && ` ${partOfSpeechLabel(sense.antonymPartsOfSpeech[at], t)}`}
                      </Text>
                    ))}
                  </Text>
                )}
                {index === senseIndex && !!sense.standardAlternative && (
                  <Text style={styles.saidWith}>
                    {t('Standard word')}{'  '}
                    <Text
                      accessibilityRole="link"
                      onPress={() => openWord(sense.standardAlternative!, undefined, lookup.language)}
                      style={styles.wordLink}>
                      {sense.standardAlternative}
                    </Text>
                  </Text>
                )}
              </View>
              <View style={styles.senseSide}>
                {meaningShare && (
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Share this meaning')} hitSlop={12}
                    onPress={() => void shareEntry(meaningShare, 'sense')}>
                    <ShareIcon />
                  </Pressable>
                )}
              </View>
            </Pressable>
            </View>
            );
          })
        ) : lookup.availableLanguages.length > 0 ? (
          <View style={styles.emptyNotice}>
            {profile?.fluentLangs.includes(lookup.availableLanguages[0]) ? (
              <>
                <Text style={styles.emptyNoticeTitle}>
                  {t('“{entry}” is in {other}, not {language}.', {
                    entry: lookup.entry,
                    other: languageName(lookup.availableLanguages[0]),
                    language: languageName(lookup.language),
                  })}
                </Text>
                <Text style={styles.subhead}>
                  {t('Discover looks up words in the language you’re learning, not {other}.', {
                    other: languageName(lookup.availableLanguages[0]),
                  })}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.emptyNoticeTitle}>
                  {t('No {language} entry for “{entry}”.', {
                    language: languageName(lookup.language),
                    entry: lookup.entry,
                  })}
                </Text>
                <Text style={styles.subhead}>
                  {t('It exists in the {other} dictionary — add or activate {other} in your languages to study it.', {
                    other: languageName(lookup.availableLanguages[0]),
                  })}
                </Text>
              </>
            )}
          </View>
        ) : lookup.scriptMismatch ? (
          <View style={styles.emptyNotice}>
            <Text style={styles.emptyNoticeTitle}>
              {t('“{entry}” isn’t written in {language}.', {
                entry: lookup.entry,
                language: languageName(lookup.language),
              })}
            </Text>
            <Text style={styles.subhead}>
              {t('Check your keyboard layout or active language and try again.')}
            </Text>
          </View>
        ) : lookup.miss ? (
          <View style={styles.emptyNotice}>
            <View style={styles.emptyNoticeHeading}>
              {online && wantedPolls(lookup) && <LoadingMark size={20} />}
              <Text style={[styles.emptyNoticeTitle, styles.emptyNoticeHeadingText]}>
                {missCopy(lookup.miss, lookup.entry, languageName(lookup.language), t, lookup.wanted).title}
              </Text>
            </View>
            {!!missCopy(lookup.miss, lookup.entry, languageName(lookup.language), t, lookup.wanted).detail && (
              <Text style={styles.subhead}>
                {missCopy(lookup.miss, lookup.entry, languageName(lookup.language), t, lookup.wanted).detail}
              </Text>
            )}
            {lookup.miss.suggestions.length > 0 && (
              <>
                <Text style={styles.subhead}>{t('Did you mean')}</Text>
                <View style={styles.correctionActions}>
                  {lookup.miss.suggestions.map((suggestion) => (
                    <Pressable
                      key={suggestion}
                      accessibilityRole="button"
                      onPress={() => openWord(suggestion, undefined, lookup.language)}
                      style={styles.correctionChip}>
                      <Text style={styles.correctionChipText}>{suggestion}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}
          </View>
        ) : (
          <Text style={styles.subhead}>{t('No structured dictionary sense is available yet.')}</Text>
        )}
        {requestEntry}
        <EntryDraft wanted={lookup.wanted} />
      </View>

      {lookup.senses.length > 0 && !selectedSense ? (
        <Text style={styles.hint}>{t('Choose a meaning to save.')}</Text>
      ) : (
        <Button
          loading={saveMutation.isPending}
          disabled={!senseMeanings(selectedSense).length || saved}
          onPress={keepWord}>
          {saved ? t('Kept') : saveMutation.isPending ? t('Keeping…') : t('Keep this word')}
        </Button>
      )}
      {saveMutation.isError && (
        <Text style={styles.saveError}>{t('The word could not be kept. Please try again.')}</Text>
      )}
      {!!lookup.provider && lookup.provider !== 'lexicon' && (
        <Text style={styles.provider}>{t('Dictionary provider: {provider}', { provider: lookup.provider })}</Text>
      )}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 16, paddingBottom: 36, gap: 14 },
  eyebrow: { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13 },
  translation: { color: colors.ink, fontSize: 15, lineHeight: 22, marginTop: 4, writingDirection: 'auto' },
  subhead: { color: colors.muted, fontFamily: fonts.sans, fontSize: 14, lineHeight: 20 },
  searchField: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 18,
    paddingRight: 5,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 26,
    backgroundColor: colors.surface,
    ...shadows.field,
  },
  input: { flex: 1, maxHeight: 96, paddingVertical: 12, color: colors.ink, fontFamily: fonts.sans, fontSize: 15 },
  submit: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: colors.action },
  submitOff: { backgroundColor: 'transparent' },
  submitPressed: { opacity: 0.8 },
  card: { gap: 12, padding: 16, borderRadius: 16, backgroundColor: colors.surface, ...shadows.card },
  breakdownToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  breakdownTitle: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 15, flexShrink: 1 },
  breakdownRow: { gap: 4, paddingVertical: 10, borderTopWidth: 1, borderColor: colors.border },
  tokens: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  token: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 5, borderBottomWidth: 1.5, borderBottomColor: colors.metadata },
  tokenActive: { borderBottomColor: colors.primary, backgroundColor: colors.accentSoft, borderRadius: 5 },
  tokenText: { color: colors.ink, fontFamily: fonts.serifRegular, fontSize: 18 },
  tokenTextActive: { color: colors.primary },
  // A note in Arabic or Persian still starts under its sense, where every other line of the sheet starts.
  hint: { color: colors.metadata, fontSize: 12, textAlign: 'left' },
  saidAs: { flexDirection: 'row', flexWrap: 'wrap', gap: 18, paddingTop: 2 },
  saidAsChoice: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 13 },
  loading: { minHeight: 92, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.dangerSoft },
  errorText: { flex: 1, color: colors.danger, fontSize: 13, lineHeight: 19 },
  correction: { gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.accentSoft },
  correctionText: { color: colors.ink, fontFamily: fonts.sans, fontSize: 14, lineHeight: 20 },
  correctionActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  correctionChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderWidth: 1, borderColor: colors.primary, borderRadius: 22, backgroundColor: colors.surface },
  correctionChipText: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 14 },
  emptyNotice: { gap: 4 },
  emptyNoticeHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  emptyNoticeHeadingText: { flex: 1 },
  emptyNoticeTitle: { color: colors.ink, fontFamily: fonts.sansSemibold, fontSize: 14.5, lineHeight: 21 },
  entryJumps: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  entryJump: { maxWidth: '100%', minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  entryJumpPressed: { borderColor: colors.primary, backgroundColor: colors.accentSoft },
  entryJumpText: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 14, lineHeight: 20 },
  entryJumpPart: { fontFamily: fonts.sans },
  wordSheet: { gap: 14, padding: 16, borderRadius: 16, backgroundColor: colors.surface, ...shadows.card },
  entryHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  entryCopy: { flex: 1, gap: 4 },
  entry: { color: colors.ink, fontFamily: fonts.serif, fontSize: 26, lineHeight: titleLineHeight(26) },
  entryMeta: { color: colors.metadata, fontFamily: fonts.sans, fontSize: 12 },
  audioButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pronunciations: { gap: 6 },
  sharedReading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  pronunciation: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  pronunciationCopy: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 8 },
  pronunciationVariety: { color: colors.ink, fontFamily: fonts.sansMedium, fontSize: 14 },
  ipa: { color: colors.muted, fontFamily: fonts.sans, fontSize: 14 },
  unverified: { color: colors.metadata, fontFamily: fonts.sans, fontSize: 12, fontStyle: 'italic' },
  senses: { marginHorizontal: -8 },
  senseSide: { width: 22, alignItems: 'center' },
  sense: { minHeight: 52, flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 12, paddingHorizontal: 8 },
  senseChosen: { borderRadius: 12, backgroundColor: colors.accentSoft },
  senseDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  senseNumber: { minWidth: 18, paddingTop: 2, color: colors.primary, fontSize: 12 },
  senseNumberMuted: { color: colors.metadata },
  senseCopy: { flex: 1, gap: 5 },
  meaningRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  meaning: { flex: 1, color: colors.ink, fontFamily: fonts.sansMedium, fontSize: 15, lineHeight: 22, textAlign: 'left' },
  meaningMuted: { color: colors.muted, fontFamily: fonts.sans },
  cefr: { marginTop: 2, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  cefrText: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 11 },
  definition: { color: colors.ink, fontFamily: fonts.sans, fontSize: 14, lineHeight: 20 },
  definitionMuted: { color: colors.metadata },
  // A word's heading over its senses: its part of speech and grammar, then what holds for all its senses.
  word: { gap: 3, paddingTop: 12, paddingHorizontal: 8 },
  wordHead: { color: colors.metadata, fontFamily: fonts.sans, fontSize: 13, lineHeight: 19 },
  wordLemma: { color: colors.ink, fontFamily: fonts.sansSemibold, fontSize: 14 },
  wordPart: { color: colors.primary, fontFamily: fonts.serifRegular, fontSize: 14, fontStyle: 'italic' },
  wordFact: { color: colors.metadata, fontFamily: fonts.sans, fontSize: 13, lineHeight: 20 },
  wordForm: { color: colors.ink, fontFamily: fonts.serifRegular, fontSize: 14 },
  wordLink: { color: colors.primary, fontFamily: fonts.serifRegular, fontSize: 14 },
  marks: { color: colors.metadata, fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
  mark: { color: colors.primary, fontStyle: 'italic' },
  saidWith: { color: colors.metadata, fontFamily: fonts.sans, fontSize: 13, lineHeight: 20 },
  frame: { color: colors.ink, fontFamily: fonts.sans, fontSize: 13 },
  usageMatch: { color: colors.primary, textDecorationLine: 'underline' },
  collocation: { color: colors.ink, fontFamily: fonts.serifRegular, fontSize: 14 },
  example: { gap: 2 },
  context: { color: colors.muted, fontFamily: fonts.serifRegular, fontSize: 14, lineHeight: 21, fontStyle: 'italic' },
  // Sentences from our books under a sense: a quiet label sets them apart from the dictionary's examples, and each
  // sentence, with the book and whose text it is under it, opens the reader there.
  fromBooks: { gap: 2, marginTop: 2 },
  fromBooksLabel: { color: colors.metadata, fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
  bookExample: { minHeight: 44, justifyContent: 'center', gap: 1, paddingVertical: 4 },
  bookExamplePressed: { opacity: 0.55 },
  bookExampleWord: { color: colors.primary, fontFamily: fonts.serif },
  bookSource: { color: colors.primary, fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
  moreFromBooks: { minHeight: 32, justifyContent: 'center', alignSelf: 'flex-start' },
  moreFromBooksText: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 13 },
  saveError: { color: colors.danger, fontSize: 12, textAlign: 'center' },
  provider: { color: colors.metadata, fontSize: 11, textAlign: 'center' },
  history: { gap: 4 },
  historyHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' },
  clearHistory: { minHeight: 44, justifyContent: 'center' },
  clearHistoryText: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 14 },
  historyChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  historyChip: { flexDirection: 'row', maxWidth: '100%', borderWidth: 1, borderColor: colors.line, borderRadius: 23, backgroundColor: colors.surface },
  openRecent: { minWidth: 44, minHeight: 44, flexShrink: 1, paddingLeft: 14, justifyContent: 'center' },
  removeRecent: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  historyText: { color: colors.ink, fontFamily: fonts.serifRegular, fontSize: 14.5 },
}));
