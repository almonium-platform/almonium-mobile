import { passwordMessage, usePasswordWait } from '@/src/use-password-wait';
import { LinearGradient } from 'expo-linear-gradient';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Linking, Platform, Text, View } from 'react-native';

import { BrandMark } from '@/components/brand-mark';
import { Screen } from '@/components/screen';
import { Button, Card, Field, Title } from '@/components/ui';
import { isExpoGo, useAuth } from '@/src/auth-context';
import { config } from '@/src/config';
import { safeReturnPath } from '@/src/guest';
import { useNotice } from '@/src/notice-context';
import { createThemedStyles, gradients, useTheme } from '@/src/theme';

export default function SignInScreen() {
  const { t } = useTranslation();
  const { isDark } = useTheme();
  const styles = useStyles();
  const { signIn, signInWithGoogle, signInWithApple } = useAuth();
  const showNotice = useNotice();
  const [email, setEmail] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const seconds = usePasswordWait(email);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const returnTo = safeReturnPath(useLocalSearchParams<{ returnTo?: string }>().returnTo);
  const home = () => router.replace(returnTo ? { pathname: '/', params: { returnTo } } : '/');

  useEffect(() => {
    if (Platform.OS === 'ios') {
      void AppleAuthentication.isAvailableAsync().then(setAppleAvailable);
    }
  }, []);

  async function submit() {
    if (loading || seconds) return;
    setPasswordError('');
    setLoading(true);
    try {
      await signIn(email, password);
      home();
    } catch (error) {
      setPasswordError(passwordMessage(error) || (error instanceof Error ? error.message : t('Please try again.')));
    } finally {
      setLoading(false);
    }
  }

  async function appleSignIn() {
    setLoading(true);
    try {
      await signInWithApple();
      home();
    } catch (error) {
      if (
        error instanceof Error &&
        'code' in error &&
        (error as Error & { code: string }).code === 'ERR_REQUEST_CANCELED'
      ) {
        return;
      }
      showNotice({ title: t('Could not sign in with Apple'), message: error instanceof Error ? error.message : t('Try again.'), tone: 'error' });
    } finally {
      setLoading(false);
    }
  }

  async function googleSignIn() {
    setLoading(true);
    try {
      await signInWithGoogle();
      home();
    } catch (error) {
      if (
        error instanceof Error &&
        'code' in error &&
        (error as Error & { code: string }).code === 'ERR_REQUEST_CANCELED'
      ) {
        return;
      }
      showNotice({ title: t('Could not sign in with Google'), message: error instanceof Error ? error.message : t('Try again.'), tone: 'error' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <LinearGradient colors={isDark ? gradients.authDark : gradients.auth} style={styles.background}>
      <Screen transparent contentStyle={styles.container}>
        <View style={styles.brand}>
          <BrandMark />
          <Title>{t('Read beyond\nyour vocabulary.')}</Title>
          <Text style={styles.subtitle}>
            {t('Books that grow with your language, one page at a time.')}
          </Text>
        </View>

        <Card>
          <Field
            value={email}
            onChangeText={value => { setEmail(value); setPasswordError(''); }}
            placeholder={t('Email')}
            keyboardType="email-address"
            autoComplete="email"
          />
          <Field
            value={password}
            onChangeText={setPassword}
            placeholder={t('Password')}
            secureTextEntry
            autoComplete="current-password"
          />
          <Button
            loading={loading}
            disabled={!email.trim() || password.length < 8 || seconds > 0}
            onPress={submit}>
            {t('Sign in')}
          </Button>
          {!!passwordError && <Text accessibilityRole="alert" style={styles.error}>{passwordError}</Text>}
          {seconds > 0 && <Text style={styles.hint}>{t('Try again in {seconds}s.', { seconds })}</Text>}
          <View style={styles.divider}>
            <View style={styles.dividerRule} />
            <Text style={styles.dividerText}>{t('or')}</Text>
            <View style={styles.dividerRule} />
          </View>
          {/* Apple above Google on iOS: store review reads the order. */}
          {appleAvailable && (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
              buttonStyle={isDark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={27}
              style={styles.appleButton}
              onPress={appleSignIn}
            />
          )}
          {Platform.OS !== 'web' && !isExpoGo && (
            <Button variant="secondary" disabled={loading} onPress={googleSignIn}>
              {t('Continue with Google')}
            </Button>
          )}
          {isExpoGo && (
            <Text style={styles.hint}>
              {t('Google sign-in is available in the development build. Use email and password in Expo Go.')}
            </Text>
          )}
          <View style={styles.links}>
            <Link href="/(auth)/forgot-password" style={styles.link}>
              {t('Forgot password?')}
            </Link>
            <Link href={returnTo ? { pathname: '/(auth)/register', params: { returnTo } } : '/(auth)/register'} style={styles.link}>
              {t('Create account')}
            </Link>
          </View>
          <Link href={(returnTo ?? '/read') as never} style={styles.browse}>
            {returnTo ? t('Keep reading without an account') : t('Browse the library without an account')}
          </Link>
          <Text style={styles.legal}>
            <Trans
              i18nKey="By continuing you agree to the <1>Terms</1> and <3>Privacy Policy</3>."
              components={{
                1: <Text onPress={() => void Linking.openURL(`${config.webBaseUrl}/terms-of-use`)} style={styles.legalLink} />,
                3: <Text onPress={() => void Linking.openURL(`${config.webBaseUrl}/privacy-policy`)} style={styles.legalLink} />,
              }}
            />
          </Text>
        </Card>
      </Screen>
    </LinearGradient>
  );
}

const useStyles = createThemedStyles((colors) => ({
  background: { flex: 1 },
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 26 },
  brand: { gap: 12 },
  subtitle: { color: colors.muted, fontSize: 17, lineHeight: 25, maxWidth: 330 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-around', columnGap: 12 },
  link: { paddingVertical: 10, textAlign: 'center', color: colors.primary, fontWeight: '600' },
  browse: { color: colors.muted, fontWeight: '600', textAlign: 'center', paddingVertical: 6 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  appleButton: { height: 54, width: '100%' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dividerRule: { flex: 1, height: 1, backgroundColor: colors.line },
  dividerText: { color: colors.metadata, fontSize: 12 },
  legal: { color: colors.metadata, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  legalLink: { color: colors.primary },
}));
