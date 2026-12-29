import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text } from 'react-native';

import { Button } from '@/components/ui';
import { api, ApiError } from '@/src/api';
import { createThemedStyles, useTheme } from '@/src/theme';

type Props = {
  target: object;
  premium: boolean;
  onResolve: () => Promise<void>;
  onPremium: () => void;
};

/** The confirmation and any in-flight request belong to the selection that started them. */
export function WordContextAction({ target, premium, onResolve, onPremium }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const allowance = useMutation({ mutationFn: (_selection: object) => api.contextAllowance() });
  const resolution = useMutation({ mutationFn: (_selection: object) => onResolve() });
  const checking = allowance.variables === target;
  const resolving = resolution.variables === target;
  const offer = checking ? allowance.data : undefined;
  const exhausted = !premium && ((offer && !offer.premium && offer.remaining === 0)
    || (resolving && resolution.error instanceof ApiError && resolution.error.status === 403));

  if ((checking && allowance.isPending) || (resolving && resolution.isPending)) {
    return <ActivityIndicator color={colors.primary} />;
  }
  if (exhausted) {
    return (
      <Text style={styles.line}>
        {t('You’ve used your free attempts.')}{' '}
        <Text accessibilityRole="link" style={styles.link} onPress={onPremium}>{t('See Premium')}</Text>
      </Text>
    );
  }
  return (
    <>
      <Button onPress={() => {
        if (!premium && !offer) allowance.mutate(target);
        else resolution.mutate(target);
      }}>
        {!premium && offer && !offer.premium
          ? t('Use one free attempt ({remaining} left)', {remaining: offer.remaining})
          : t('Find meaning in context')}
      </Button>
      {((resolving && resolution.isError) || (checking && allowance.isError)) && (
        <Text style={styles.line}>{t('Could not find meanings in context. Try again.')}</Text>
      )}
    </>
  );
}

const useStyles = createThemedStyles(colors => ({
  line: { color: colors.muted, fontSize: 12.5, lineHeight: 18, textAlign: 'center' },
  link: { color: colors.primary, fontWeight: '600' },
}));
