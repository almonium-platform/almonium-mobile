import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/brand-mark';
import { Wordmark } from '@/components/wordmark';
import { createThemedStyles, darkColors, fonts, useTheme } from '@/src/theme';

/**
 * The public bar on a phone: emblem, wordmark and Sign in, the same three as on the web. A guest sees it over
 * the library, the book and the reader; signing in opens as a sheet over the current screen.
 */
export function GuestHeader({ onSignIn, onBack, night = false, children }: {
  onSignIn(): void;
  onBack?(): void;
  night?: boolean;
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <SafeAreaView edges={['top']} style={[styles.safe, night && styles.safeNight]}>
      <View style={styles.row}>
        {onBack && (
          <Pressable accessibilityLabel={t('Back')} onPress={onBack} style={styles.back} hitSlop={6}>
            <Ionicons name="chevron-back" size={24} color={night ? colors.white : colors.primary} />
          </Pressable>
        )}
        <BrandMark size={22} />
        <Wordmark height={21} color={night ? darkColors.ink : undefined} />
        <View style={styles.spacer} />
        <GuestHeaderActions onSignIn={onSignIn} night={night} />
      </View>
      {children}
    </SafeAreaView>
  );
}

/** One way in, outlined: everything else on the page is already free to read. */
export function GuestHeaderActions({ onSignIn, night = false }: { onSignIn(): void; night?: boolean }) {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" onPress={onSignIn} hitSlop={6} style={({ pressed }) => [styles.signIn, night && styles.signInNight, pressed && styles.pressed]}>
      <Text style={[styles.signInText, night && styles.signInTextNight]}>{t('Sign in')}</Text>
    </Pressable>
  );
}

const useStyles = createThemedStyles((colors) => ({
  safe: { backgroundColor: colors.canvas, borderBottomWidth: 1, borderBottomColor: colors.line },
  safeNight: { backgroundColor: darkColors.surface, borderBottomColor: darkColors.line },
  row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  back: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
  spacer: { flex: 1 },
  signIn: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: colors.ink },
  signInNight: { borderColor: darkColors.border },
  signInText: { color: colors.ink, fontFamily: fonts.sansSemibold, fontSize: 14 },
  signInTextNight: { color: darkColors.ink },
  pressed: { opacity: 0.7 },
}));
