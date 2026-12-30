import { Image } from 'expo-image';
import { useTheme } from '@/src/theme';

export function GoogleTranslateCredit() {
  const { isDark } = useTheme();
  const source = isDark
    ? require('../assets/images/google-translate-white.png')
    : require('../assets/images/google-translate-color.png');
  return <Image source={source} style={{width: 176, height: 16, marginTop: 6}}
    contentFit="contain" accessibilityLabel="Google Translate" />;
}
