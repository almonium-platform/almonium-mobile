import {useMemo, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Pressable, Text, View, type TextProps} from 'react-native';

import {contextPreview} from '@/src/context-preview';
import {createThemedStyles, fonts} from '@/src/theme';

export function ContextPreview({text, entry, wordStart, parts, style}: {
  text: string;
  entry: string;
  wordStart?: number;
  parts?: [number, number][];
  style: TextProps['style'];
}) {
  const {t} = useTranslation();
  const styles = useStyles();
  const {full, preview} = useMemo(() => {
    const points = Array.from(text);
    return contextPreview(text, entry, wordStart, parts?.map(([a, b]) => ({
      start: points.slice(0, a).join('').length, length: points.slice(a, b).join('').length,
    })));
  }, [text, entry, wordStart, parts]);
  const [expandedQuote, setExpandedQuote] = useState<typeof full>();
  const expanded = expandedQuote === full;
  return <View>
    <Text style={style}>“{(expanded ? full : preview).map((part, index) =>
      part.hit ? <Text key={index} style={styles.word}>{part.text}</Text> : part.text)}”</Text>
    {preview !== full && <Pressable accessibilityRole="button" accessibilityState={{expanded}}
      onPress={() => setExpandedQuote(expanded ? undefined : full)}
      style={({pressed}) => [styles.button, pressed && styles.pressed]}>
      <Text style={styles.action}>{expanded ? t('Show less') : t('Full context')}</Text>
    </Pressable>}
  </View>;
}

const useStyles = createThemedStyles(colors => ({
  word: {color: colors.ink, backgroundColor: colors.highlight, fontFamily: fonts.serif},
  button: {minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start'},
  pressed: {opacity: 0.6},
  action: {fontFamily: fonts.sansMedium, fontSize: 14, color: colors.primary},
}));
