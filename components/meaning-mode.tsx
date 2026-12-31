import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import type { DiscoverLookup, DiscoverSense } from '@/src/discover';
import { createThemedStyles, fonts } from '@/src/theme';
import { translationLine } from '@/src/translation-line';
import type { UserInfo } from '@/src/types';

function defaultDefinitions(profile: UserInfo | null, language?: string) {
  const learning = profile?.uiPreferences?.learning;
  const lead = learning && typeof learning === 'object' && 'senseLead' in learning ? learning.senseLead : null;
  if (lead === 'definition' || lead === 'translation') return lead === 'definition';
  const level = profile?.learners.find(learner => learner.language === language)?.selfReportedLevel;
  return !!level && level !== 'A1' && level !== 'A2';
}

/** The choice belongs to this lookup. It never changes the selected sense or its review card. */
export function useMeaningMode(lookup: DiscoverLookup | undefined, profile: UserInfo | null, visit: object | null | undefined = lookup?.senses) {
  const [choice, choose] = useState<{visit: typeof visit; definitions: boolean} | null>(null);
  const definitions = choice && choice.visit === visit ? choice.definitions : defaultDefinitions(profile, lookup?.language);
  const canSwitch = lookup?.senses.some(sense => sense.definition && sense.translations.length);
  return {
    toggle: canSwitch ? <MeaningMode definitions={definitions} onChange={value => choose({visit, definitions: value})} /> : null,
    showsDefinition(sense: DiscoverSense) {
      return !!sense.definition && (definitions || !translationLine(sense.translations));
    },
    lead(sense: DiscoverSense) {
      const line = translationLine(sense.translations);
      return definitions ? sense.definition || line : line || sense.definition;
    },
    secondary(sense: DiscoverSense) {
      if (!sense.definition || !sense.translations.length) return null;
      return definitions ? translationLine(sense.translations) : sense.definition;
    },
  };
}

export function MeaningMode({ definitions, onChange }: { definitions: boolean; onChange(value: boolean): void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  return <View style={styles.modes}>
    {[false, true].map(value => {
      const selected = definitions === value;
      return <Pressable key={String(value)} accessibilityRole="button" accessibilityState={{selected}}
        onPress={() => onChange(value)} style={({pressed}) => [styles.choice, selected && styles.selected, pressed && styles.pressed]}>
        <Text style={[styles.label, selected && styles.selectedText]}>{value ? t('Definitions') : t('Translations')}</Text>
      </Pressable>;
    })}
  </View>;
}

const useStyles = createThemedStyles(colors => ({
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  choice: { paddingHorizontal: 12, minHeight: 44, justifyContent: 'center', borderRadius: 22 },
  selected: { backgroundColor: colors.primary },
  selectedText: { color: colors.onPrimary },
  label: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 15, flexShrink: 1 },
  pressed: { opacity: 0.7 },
}));
