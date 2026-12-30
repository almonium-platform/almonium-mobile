import { LoadingMark } from '@/components/loading-mark';
import { ContextPreview } from '@/components/context-preview';
import {useInfiniteQuery} from '@tanstack/react-query';
import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Pressable, Text, View} from 'react-native';

import {api} from '@/src/api';
import {useAuth} from '@/src/auth-context';
import type {WordEvent} from '@/src/encounters';
import {createThemedStyles, fonts} from '@/src/theme';

export function WordHistory({entry = '', language, revision = false}: {entry?: string; language: string; revision?: boolean}) {
  const {firebaseUser} = useAuth();
  const {t} = useTranslation();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState('');
  const word = entry || focus;
  const history = useInfiniteQuery({
    queryKey: ['word-history', firebaseUser?.uid, language, word, revision],
    queryFn: ({pageParam}) => api.wordHistory(language, word, pageParam),
    enabled: !!firebaseUser && open,
    initialPageParam: 0,
    getNextPageParam: (last, _, offset) => last.more ? offset + last.events.length : undefined,
    retry: false,
    gcTime: 0,
  });
  if (!firebaseUser) return null;
  const sources = {ALMO: 'Almo', READER: t('Reader'), DISCOVER: t('Discover'), COLLECTION: t('Collection'), REVIEW: t('Review')};
  function label(row: WordEvent) {
    switch (row.kind) {
      case 'DISPLAYED': return t('Shown on screen');
      case 'INSPECTED': return t('Looked up');
      case 'TRANSLATED': return t('Requested translation');
      case 'SAVED': return t('Saved to review');
    }
    switch (row.outcome) {
      case 'CORRECT': return row.intent === 'UNDERSTAND' ? t('Recalled the meaning') : t('Recalled the word');
      case 'RECOVERED_WITH_HINT': return t('Recalled with a hint');
      case 'CONFUSED': return row.confusedWith ? t('Confused with {word}', {word: row.confusedWith}) : t('Confusion');
      case 'TYPO_CORRECTION': return t('Marked as a mistype');
      default: return t('Missed or revealed');
    }
  }
  const rows = history.data?.pages.flatMap(page => page.events) ?? [];
  return <View>
    <Pressable accessibilityRole="button" accessibilityState={{expanded: open}} onPress={() => setOpen(!open)}
      style={({pressed}) => [styles.button, pressed && styles.pressed]}>
      <Text style={styles.action}>{open ? '− ' : '+ '}{t('Word history')}</Text>
    </Pressable>
    {open && <>
      {!!focus && <Pressable accessibilityRole="button" style={styles.button} onPress={() => setFocus('')}>
        <Text style={styles.action}>{t('All words')} · {focus}</Text>
      </Pressable>}
      {rows.map(row => <View key={row.id} style={styles.row}>
        <Text style={styles.detail}>{new Date(row.at).toLocaleString()}</Text>
        {!word && <Pressable accessibilityRole="button" style={styles.button} onPress={() => setFocus(row.entry)}>
          <Text style={styles.action}>{row.entry}</Text>
        </Pressable>}
        <Text style={styles.title}>{label(row)} · {sources[row.source]}</Text>
        {!!row.bookTitle && <Text style={styles.detail}>{row.bookTitle}{row.chapter != null && ' · ' + t('Chapter {number}', {number: row.chapter})}</Text>}
        {!!row.context && <ContextPreview style={styles.detail} text={row.context} entry={row.entry} />}
      </View>)}
      {history.isPaused ? <Text style={styles.detail}>{t('You’re offline.')}</Text> : history.isError ? <Pressable accessibilityRole="button" style={styles.button}
        onPress={() => history.isFetchNextPageError ? history.fetchNextPage() : history.refetch()}>
        <Text style={styles.action}>{t('History unavailable. Try again')}</Text>
      </Pressable> : history.isFetching ? <LoadingMark accessibilityLabel={t('Loading history…')} />
        : !rows.length ? <Text style={styles.detail}>{t('No encounters yet.')}</Text>
          : history.hasNextPage && <Pressable accessibilityRole="button" style={styles.button} onPress={() => history.fetchNextPage()}>
            <Text style={styles.action}>{t('Show earlier encounters')}</Text>
          </Pressable>}
    </>}
  </View>;
}

const useStyles = createThemedStyles(colors => ({
  button: {minHeight: 44, justifyContent: 'center'},
  pressed: {opacity: 0.6},
  action: {fontFamily: fonts.sansMedium, color: colors.primary, fontSize: 14},
  row: {paddingVertical: 10, gap: 4, borderTopColor: colors.line, borderTopWidth: 1},
  title: {fontFamily: fonts.sansMedium, color: colors.ink, fontSize: 14},
  detail: {fontSize: 13, lineHeight: 19, color: colors.metadata},
}));
