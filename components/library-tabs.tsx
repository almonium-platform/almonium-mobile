import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { useAuth } from '@/src/auth-context';
import { createThemedStyles, fonts } from '@/src/theme';

/** The library's shelves, one tap apart: the tabs the web has over the same pages. */
export function LibraryTabs({ current, language, browse }: { current: 'books' | 'authors' | 'wanted'; language?: string; browse?: string }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { firebaseUser } = useAuth();
  const params = {
    ...(language ? { language } : {}),
    ...(browse !== undefined ? { browse: browse || 'all' } : {}),
  };
  const tabs = [
    { key: 'books', label: t('Books'), open: () => router.replace({ pathname: firebaseUser ? '/library' : '/read', params }) },
    { key: 'authors', label: t('Authors'), open: () => router.replace({ pathname: '/authors', params }) },
    ...(firebaseUser ? [{ key: 'wanted', label: t('Wanted'), open: () => router.replace({ pathname: '/wanted', params }) }] : []),
  ];
  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {tabs.map((tab) => {
        const selected = tab.key === current;
        return (
          <Pressable key={tab.key} accessibilityRole="tab" accessibilityState={{ selected }} disabled={selected} onPress={tab.open} style={[styles.tab, selected && styles.tabOn]}>
            <Text style={[styles.label, selected && styles.labelOn]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 22 },
  tab: { minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: colors.primary },
  label: { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 14 },
  labelOn: { color: colors.primary, fontFamily: fonts.sansSemibold },
}));
