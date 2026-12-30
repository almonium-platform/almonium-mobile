import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';

import { createThemedStyles, fonts } from '@/src/theme';

const Sheet = lazy(() => import('./chat-share-sheet'));

export function ShareToChat({ url }: { url: string }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={({ pressed }) => [styles.action, pressed && { opacity: 0.65 }]}>
        <Text style={styles.label}>{t('Share to chat')}</Text>
      </Pressable>
      {open && <ShareSheet url={url} onClose={() => setOpen(false)} />}
    </>
  );
}

export function ShareSheet({ url, onClose }: { url: string; onClose(): void }) {
  return <Suspense fallback={null}><Sheet url={url} onClose={onClose} /></Suspense>;
}

const useStyles = createThemedStyles((colors) => ({
  action: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  label: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 15 },
}));
