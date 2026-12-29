import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';

import type { DiscoverPronunciation } from '@/src/discover';
import type { Translate } from '@/src/i18n';
import { selectedVariety } from '@/src/language-varieties';
import { createThemedStyles, fonts, useTheme } from '@/src/theme';
import type { usePronunciation } from '@/src/use-pronunciation';

export function accentName(language: string, tag: string | null, t: Translate) {
  const variety = selectedVariety(language, tag);
  return variety && variety.tag.toLowerCase() === tag?.toLowerCase() ? t(variety.label) : tag || t('Pronunciation');
}

export function PronunciationButton({ player, reading, label, accent, compact = false }: {
  player: ReturnType<typeof usePronunciation>;
  reading?: DiscoverPronunciation;
  label?: string;
  accent?: string;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const active = player.playing(reading);
  const name = [accent || label, reading?.form, reading?.ipa, reading?.context, t('Listen')].filter(Boolean).join(' · ');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: active }}
      onPress={() => player.listen(reading)}
      style={({pressed}) => [styles.listen, compact && styles.compact, active && styles.active, pressed && styles.pressed]}>
      <Ionicons name={active ? 'volume-high' : 'volume-medium-outline'} size={compact ? 20 : 18} color={active ? colors.action : colors.primary} />
      {!compact && <Text style={[styles.label, active && styles.playing]}>{accent || t('Listen')}</Text>}
    </Pressable>
  );
}

const useStyles = createThemedStyles(colors => ({
  listen: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 22 },
  compact: { width: 44, paddingHorizontal: 0 },
  active: { borderColor: colors.action, backgroundColor: colors.accentSoft },
  pressed: { opacity: 0.65 },
  label: { color: colors.primary, fontFamily: fonts.sansSemibold, fontSize: 14 },
  playing: { color: colors.action },
}));
