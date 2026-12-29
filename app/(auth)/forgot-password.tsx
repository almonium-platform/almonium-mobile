import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { Screen } from '@/components/screen';
import { Button, Card, Field, Title } from '@/components/ui';
import { ApiError } from '@/src/api';
import { PasswordResetCooldown } from '@/src/password-reset';
import { useAuth } from '@/src/auth-context';
import { useNotice } from '@/src/notice-context';
import { createThemedStyles } from '@/src/theme';

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const { resetPassword } = useAuth();
  const showNotice = useNotice();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  const [cooldown] = useState(() => new PasswordResetCooldown());
  const [seconds, setSeconds] = useState(0);

  const counting = seconds > 0;
  useEffect(() => {
    if (!counting) return;
    const timer = setInterval(() => setSeconds(cooldown.remaining(email)), 1000);
    return () => clearInterval(timer);
  }, [cooldown, email, counting]);

  async function submit() {
    if (!cooldown.begin(email)) return;
    setLoading(true);
    try {
      await resetPassword(email);
      cooldown.finish(email, true);
      showNotice({ title: t('Email sent'), message: t('Use the link in your inbox to choose a new password.'), tone: 'success' });
    } catch (error) {
      cooldown.finish(email, error instanceof ApiError && error.status === 429);
      showNotice({ title: t('Could not send email'), message: error instanceof Error ? error.message : t('Try again.'), tone: 'error' });
    } finally {
      setSeconds(cooldown.remaining(email));
      setLoading(false);
    }
  }

  return (
    <Screen contentStyle={styles.content}>
      <Title>{t('Reset password')}</Title>
      <Text style={styles.subtitle}>{t('Firebase will send a secure reset link to your email.')}</Text>
      <Card>
        <Field
          value={email}
          editable={!loading}
          onChangeText={value => {
            setEmail(value);
            setSeconds(cooldown.remaining(value));
          }}
          placeholder={t('Email')}
          keyboardType="email-address"
          autoComplete="email"
        />
        <Button loading={loading} disabled={!email.trim() || seconds > 0} onPress={submit}>
          {seconds > 0 ? t('Resend in {seconds}s', { seconds }) : t('Send reset link')}
        </Button>
      </Card>
      <Link href="/(auth)/sign-in" style={styles.link}>
        {t('Back to sign in')}
      </Link>
    </Screen>
  );
}

const useStyles = createThemedStyles((colors) => ({
  content: { flexGrow: 1, justifyContent: 'center' },
  subtitle: { fontSize: 17, lineHeight: 25, color: colors.muted },
  link: { color: colors.primary, textAlign: 'center', fontWeight: '600' },
}));
