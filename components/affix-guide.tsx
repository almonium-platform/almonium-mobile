import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { formations } from '@/src/affixes';
import { api } from '@/src/api';
import { createThemedStyles, fonts, serifLineHeight, shadows } from '@/src/theme';

type Props = {
  language: string;
  form?: string | null;
  word?: string;
  open: (value: string) => void;
};

export function AffixGuide({ language, form, word, open }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const catalogue = useQuery({
    queryKey: ['affixes', language],
    queryFn: () => api.affixes(language),
    staleTime: 60 * 60_000,
    retry: false,
  });

  function link(text: string) {
    return (
      <Pressable accessibilityRole="link" onPress={() => open(text)} style={styles.link}>
        <Text style={styles.label}>{text}</Text>
      </Pressable>
    );
  }

  if (!catalogue.data) {
    if (!form) return null;
    return catalogue.isError ? (
      <Pressable accessibilityRole="button" onPress={() => void catalogue.refetch()} style={styles.link}>
        <Text style={styles.label}>{t('Could not load word parts. Try again.')}</Text>
      </Pressable>
    ) : <ActivityIndicator />;
  }
  if (word) {
    return <>{formations(catalogue.data, word).map(({ entry, pair }) => (
      <View key={entry.form} style={styles.row}>
        <Text style={styles.copy}>{t('Word formation')}</Text>
        {link(entry.kind === 'prefix' ? entry.form : pair.base)}
        <Text style={styles.copy}>+</Text>
        {link(entry.kind === 'prefix' ? pair.base : entry.form)}
      </View>
    ))}</>;
  }
  const entry = catalogue.data.find(item => item.form === form);
  const showList = expanded ?? (!!form && !entry);
  if (!catalogue.data.length && !form) return null;
  return (
    <View style={styles.group}>
      {entry ? (
        <View testID="affix-guide" style={styles.card}>
          <View style={styles.row}>
            <Text accessibilityRole="header" style={styles.title}>{entry.form}</Text>
            <Text style={styles.copy}>{entry.kind === 'prefix' ? t('Prefix') : t('Suffix')}</Text>
          </View>
          {entry.patterns.map((pattern, index) => (
            <View style={styles.group} key={index}>
              <Text style={styles.copy}>{pattern.baseClass} → {pattern.resultClass}</Text>
              <Text style={styles.meaning}>{pattern.meaning}</Text>
              <Text style={styles.copy}>{pattern.productivity}</Text>
              {pattern.examples.map(pair => (
                <View key={pair.word} style={styles.example}>
                  <View style={styles.row}>
                    {link(pair.base)}<Text style={styles.copy}>→</Text>{link(pair.word)}
                  </View>
                  <Text style={styles.copy}>{pair.gloss}</Text>
                </View>
              ))}
            </View>
          ))}
          <Text style={styles.copy}><Text style={styles.notice}>{t('Watch out')}{'  '}</Text>{entry.caution}</Text>
        </View>
      ) : form ? <Text style={styles.copy}>{t('There’s no guide for “{form}” yet.', {form})}</Text> : null}
      {catalogue.data.length > 0 && (
        <>
          <Pressable accessibilityRole="button" accessibilityState={{expanded: showList}}
            onPress={() => setExpanded(!showList)} style={styles.link}>
            <Text style={styles.notice}>{t('Prefixes and suffixes')} {showList ? '−' : '+'}</Text>
          </Pressable>
          {showList && <View style={styles.row}>{catalogue.data.map(item => (
            <Pressable key={item.form} accessibilityRole="link" accessibilityState={{selected: item.form === form}}
              style={styles.chip} onPress={() => open(item.form)}>
              <Text style={styles.label}>{item.form}</Text>
            </Pressable>
          ))}</View>}
        </>
      )}
    </View>
  );
}

const useStyles = createThemedStyles(colors => ({
  card: { padding: 20, gap: 18, borderRadius: 24, backgroundColor: colors.surface, ...shadows.card },
  group: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 10, rowGap: 6 },
  example: { borderTopWidth: 1, borderColor: colors.line },
  title: { fontFamily: fonts.serif, color: colors.ink, fontSize: 36, lineHeight: serifLineHeight(36) },
  meaning: { fontFamily: fonts.serif, color: colors.ink, fontSize: 20, lineHeight: serifLineHeight(20) },
  link: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 24, borderWidth: 1, borderColor: colors.line },
  label: { fontFamily: fonts.serif, fontSize: 16, lineHeight: serifLineHeight(16), color: colors.primary },
  copy: { color: colors.muted, fontFamily: fonts.sans, fontSize: 15, lineHeight: 22 },
  notice: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 15 },
}));
