import { Ionicons } from '@expo/vector-icons';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { LoadingMark } from '@/components/loading-mark';
import { Button } from '@/components/ui';
import { api, ApiError } from '@/src/api';
import type { DiscoverLookup } from '@/src/discover';
import { createThemedStyles, useTheme } from '@/src/theme';
import { translationLine } from '@/src/translation-line';

type Props = {
  target: object;
  selectedWord?: string;
  lookup: DiscoverLookup;
  senseId?: string;
  resolved?: boolean;
  premium: boolean;
  onSignIn?: () => void;
  onResolve: () => Promise<void>;
  onPremium: () => void;
};

/** The menu, confirmation and request all belong to the selection that started them. */
export function WordContextAction({ target, selectedWord, lookup, senseId, resolved, premium, onSignIn, onResolve, onPremium }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const [menu, setMenu] = useState<object | null>(null);
  const [review, setReview] = useState<object | null>(null);
  const open = menu === target;
  const match = lookup.resolutionStatus === 'matched' ? lookup.senses[0]
    : senseId ? lookup.senses.find(sense => sense.key === senseId) : undefined;
  const completed = !!match || !!lookup.resolutionStatus || resolved;
  const allowance = useMutation({ mutationFn: (_selection: object) => api.contextAllowance() });
  const resolution = useMutation({ mutationFn: (_selection: object) => onResolve() });
  const checking = allowance.variables === target;
  const resolving = resolution.variables === target;
  const offer = checking ? allowance.data : undefined;
  const exhausted = !premium && ((offer && !offer.premium && offer.remaining === 0)
    || (resolving && resolution.error instanceof ApiError && resolution.error.status === 403));
  const pending = (checking && allowance.isPending) || (resolving && resolution.isPending);
  const failed = (resolving && resolution.isError) || (checking && allowance.isError);

  function request() {
    if (completed) {
      setReview(target);
      return;
    }
    setMenu(null);
    if (onSignIn) onSignIn();
    else if (!premium && !offer) allowance.mutate(target);
    else resolution.mutate(target);
  }

  const result = t('No exact meaning found in this context.');
  const prompt = onSignIn ? t('Sign in to find the meaning in context')
    : selectedWord ? t('What does “{word}” mean here?', {word: selectedWord})
    : lookup.senses.length > 1 ? t('Find the meaning in this sentence') : t('Find meaning in context');
  const confirming = !premium && offer && !offer.premium && offer.remaining > 0;

  const busy = !completed && (pending || exhausted || confirming);
  return (
    <View>
      <View style={styles.row}>
        <View style={styles.content}>
          {match ? <View accessibilityLiveRegion="polite">
            <Text style={styles.line}>{t('In this sentence')}</Text>
            <Text style={styles.answer}>{match.headword || lookup.entry}</Text>
            {!!match.translations.length && <Text style={styles.answer}>{translationLine(match.translations)}</Text>}
            {!!match.definition && <Text style={styles.definition}>{match.definition}</Text>}
          </View> : completed ? <Text style={styles.line}>{result}</Text> :
            pending ? <LoadingMark /> :
            exhausted ? (
              <Text style={styles.line}>
                {t('You’ve used your free attempts.')}{' '}
                <Text accessibilityRole="link" style={styles.link} onPress={onPremium}>{t('See Premium')}</Text>
              </Text>
            ) : confirming ? (
              <Button onPress={request}>{t('Use one free attempt ({remaining} left)', {remaining: offer.remaining})}</Button>
            ) : lookup.senses.length !== 1 && !open ? <Button onPress={request}>{prompt}</Button> : null}
        </View>
        {!busy && <Pressable accessibilityRole="button" accessibilityLabel={t('More word actions')} accessibilityState={{ expanded: open }}
          style={styles.more} onPress={() => { setReview(null); setMenu(open ? null : target); }}>
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.primary} />
        </Pressable>}
      </View>
      {open && !busy && (
        <View style={styles.menu}>
          {review === target && completed ? (
            <Text style={styles.line}>{match ? match.definition || translationLine(match.translations) : result}</Text>
          ) : (
            <Pressable accessibilityRole="button" style={styles.item} onPress={request}>
              <Text style={styles.link}>{t('Check meaning in context')}</Text>
            </Pressable>
          )}
        </View>
      )}
      {!completed && !exhausted && failed && <Text style={styles.line}>{t('Could not find meanings in context. Try again.')}</Text>}
    </View>
  );
}

const useStyles = createThemedStyles(colors => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  content: { flex: 1 },
  more: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  menu: { borderTopWidth: 1, borderColor: colors.border, paddingVertical: 6 },
  item: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  answer: { color: colors.primary, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  definition: { color: colors.ink, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  line: { color: colors.muted, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  link: { color: colors.primary, fontWeight: '600' },
}));
