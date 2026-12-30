import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { LoadingMark } from '@/components/loading-mark';
import { affixIn, matchingGuides } from '@/src/affixes';
import { api } from '@/src/api';
import { createThemedStyles, fonts, serifLineHeight, titleLineHeight, shadows } from '@/src/theme';

type Props = {
  language: string;
  form?: string | null;
  word?: string;
  open: (value: string) => void;
};

export function AffixGuide({ language, form, word, open }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [expanded, setExpanded] = useState(false);
  const catalogue = useQuery({
    queryKey: ['affixes', language],
    enabled: !word,
    queryFn: () => api.affixes(language),
    staleTime: 60 * 60_000,
    retry: false,
  });

  const parts = useQuery({
    queryKey: ['formations', language, word],
    queryFn: () => api.formations(language, word!),
    enabled: !!word,
    staleTime: 60 * 60_000,
    retry: false,
  });

  function link(text: string, available = true) {
    if (!available) return <Text style={styles.baseText}>{text}</Text>;
    return (
      <Pressable accessibilityRole="link" hitSlop={8} onPress={() => open(text)} style={styles.part}>
        <Text style={styles.partText}>{text}</Text>
      </Pressable>
    );
  }

  if (word) {
    return <>{(parts.data ?? []).map((part, index) => (
      <View key={index} style={styles.formation}>
        <Text style={styles.label}>{t('Word formation')}</Text>
        {part.kind === 'prefix' ? link(part.form) : link(part.base, part.baseAvailable)}
        <Text style={styles.label}>+</Text>
        {part.kind === 'prefix' ? link(part.base, part.baseAvailable) : link(part.form)}
      </View>
    ))}</>;
  }
  if (!catalogue.data) {
    if (!form) return null;
    if (catalogue.isPaused) return null;
    return catalogue.isError ? (
      <Pressable accessibilityRole="button" onPress={() => void catalogue.refetch()} style={styles.fold}>
        <Text style={styles.foldText}>{t('Could not load word parts. Try again.')}</Text>
      </Pressable>
    ) : <LoadingMark />;
  }
  if (!catalogue.data.length && !form) return null;
  const selected = matchingGuides(catalogue.data, form ?? null);
  // Under a guide the others lie open; on the empty screen they are folded into one line.
  const showList = !!form || expanded;
  const groups = [
    { title: t('Prefixes'), entries: catalogue.data.filter(item => item.kind === 'prefix') },
    { title: t('Suffixes'), entries: catalogue.data.filter(item => item.kind === 'suffix') },
    { title: t('Circumfixes'), entries: catalogue.data.filter(item => item.kind === 'circumfix') },
  ].filter(group => group.entries.length > 0);
  return (
    <View style={styles.group}>
      {selected.length ? selected.map(entry => (
        <View key={entry.form} testID="affix-guide" style={styles.card}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>{entry.form}</Text>
            <Text style={styles.kind}>{entry.kind === 'prefix' ? t('prefix') : entry.kind === 'suffix' ? t('suffix') : t('circumfix')}</Text>
          </View>
          {entry.variants.length > 0 && (
            <View style={styles.variants}>
              {entry.variants.map(variant => (
                <Text key={variant.form} style={styles.copy}>
                  <Text style={styles.partText}>{variant.form}  </Text>{variant.when}
                </Text>
              ))}
            </View>
          )}
          {entry.patterns.map((pattern, index) => (
            <View style={styles.pattern} key={index}>
              {entry.patterns.length > 1 && <Text style={styles.number}>{index + 1}</Text>}
              <View style={styles.body}>
                <Text style={styles.classes}>
                  {pattern.baseClass === pattern.resultClass ? pattern.baseClass : `${pattern.baseClass} → ${pattern.resultClass}`}
                </Text>
                <Text style={styles.meaning}>{pattern.meaning}</Text>
                <Text style={styles.copy}>
                  {pattern.level && <Text style={styles.level}>
                    {pattern.level === 'productive' ? t('Productive') :
                      pattern.level === 'restricted' ? t('Limited use') : t('For recognition')}{'  '}
                  </Text>}
                  {pattern.productivity}
                </Text>
                <View style={styles.examples}>
                  {pattern.examples.map(pair => {
                    // The affix itself is in plum inside every made word, so it can be seen at work.
                    const made = affixIn(entry, pair.word);
                    const result = (
                      <Text style={[styles.madeText, pair.wordAvailable && styles.link]}>
                        <Text style={styles.affix}>{made.prefix}</Text>{made.stem}<Text style={styles.affix}>{made.suffix}</Text>
                      </Text>
                    );
                    return (
                      <View key={pair.word} style={styles.example}>
                        <View style={styles.pair}>
                          {pair.baseAvailable ? (
                            <Pressable accessibilityRole="link" onPress={() => open(pair.base)} style={styles.base}>
                              <Text style={[styles.baseText, styles.link]}>{pair.base}</Text>
                            </Pressable>
                          ) : <View style={styles.base}><Text style={styles.baseText}>{pair.base}</Text></View>}
                          <Text style={styles.label}>→</Text>
                          {pair.wordAvailable ? (
                            <Pressable accessibilityRole="link" onPress={() => open(pair.word)} style={styles.made}>
                              {result}
                            </Pressable>
                          ) : <View style={styles.made}>{result}</View>}
                        </View>
                        <Text style={[styles.copy, styles.gloss]}>{pair.gloss}</Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            </View>
          ))}
          <View style={styles.caution}>
            <Text style={styles.cautionTitle}>{t('Watch out')}</Text>
            <Text style={styles.copy}>{entry.caution}</Text>
          </View>
        </View>
      )) : form ? <Text style={styles.copy}>{t('There’s no guide for “{form}” yet.', {form})}</Text> : null}
      {!form && (
        <Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={() => setExpanded(!expanded)} style={styles.fold}>
          <Text style={styles.foldText}>{t('Word parts')}</Text>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={15} style={styles.foldText} />
        </Pressable>
      )}
      {showList && groups.map(group => (
        <View key={group.title}>
          <Text style={styles.label}>{group.title}</Text>
          <View style={styles.others}>{group.entries.map(item => {
            const here = selected.includes(item);
            return (
              <Pressable key={item.form} accessibilityRole="link" accessibilityState={{selected: here}}
                style={[styles.other, here && styles.otherHere]} onPress={() => open(item.form)}>
                <Text style={[styles.otherText, here && styles.otherTextHere]}>{item.form}</Text>
              </Pressable>
            );
          })}</View>
        </View>
      ))}
    </View>
  );
}

// The card, the headline and the label sizes are the word sheet's (app/(tabs)/lookup.tsx).
const useStyles = createThemedStyles(colors => ({
  card: { padding: 18, gap: 22, borderRadius: 16, backgroundColor: colors.surface, ...shadows.card },
  group: { gap: 12 },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12 },
  title: { fontFamily: fonts.serif, color: colors.ink, fontSize: 28, lineHeight: titleLineHeight(28) },
  kind: { color: colors.primary, fontFamily: fonts.serifRegular, fontSize: 17, lineHeight: serifLineHeight(17), fontStyle: 'italic' },
  pattern: { flexDirection: 'row', gap: 11 },
  // The number stands beside the meaning, one line below the classes.
  number: { minWidth: 12, paddingTop: 22, color: colors.metadata, fontFamily: fonts.serif, fontSize: 16, lineHeight: titleLineHeight(16) },
  body: { flex: 1 },
  classes: { color: colors.primary, fontFamily: fonts.serifRegular, fontSize: 14, lineHeight: 22, fontStyle: 'italic' },
  meaning: { fontFamily: fonts.serif, color: colors.ink, fontSize: 19, lineHeight: titleLineHeight(19) },
  copy: { color: colors.muted, fontFamily: fonts.sans, fontSize: 14, lineHeight: 21 },
  label: { color: colors.metadata, fontFamily: fonts.sans, fontSize: 13, lineHeight: 20 },
  examples: { marginTop: 10 },
  example: { paddingBottom: 10, borderTopWidth: 1, borderTopColor: colors.line },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  variants: { gap: 6 },
  level: { color: colors.primary, fontFamily: fonts.sansSemibold },
  link: { textDecorationLine: 'underline', textDecorationColor: colors.line },
  base: { minHeight: 44, minWidth: 44, flexShrink: 1, justifyContent: 'center' },
  baseText: { color: colors.muted, fontFamily: fonts.serifRegular, fontSize: 16.5, lineHeight: serifLineHeight(16.5) },
  made: { minHeight: 44, flexShrink: 1, justifyContent: 'center' },
  madeText: { color: colors.ink, fontFamily: fonts.serif, fontSize: 20, lineHeight: titleLineHeight(20) },
  gloss: { marginTop: -5 },
  affix: { color: colors.primary },
  caution: { gap: 3, padding: 14, borderRadius: 16, backgroundColor: colors.nested },
  cautionTitle: { color: colors.ink, fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 19 },
  formation: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4 },
  part: { minHeight: 32, justifyContent: 'center' },
  partText: { color: colors.primary, fontFamily: fonts.serif, fontSize: 15, lineHeight: titleLineHeight(15) },
  fold: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  foldText: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 14 },
  others: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -12 },
  other: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 22 },
  otherHere: { backgroundColor: colors.accentSoft },
  otherText: { color: colors.primary, fontFamily: fonts.serif, fontSize: 16, lineHeight: titleLineHeight(16) },
  otherTextHere: { color: colors.ink },
}));
