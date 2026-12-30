import type { PropsWithChildren } from 'react';
import { ScrollView, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAndroidKeyboardInset } from '@/src/use-android-keyboard-inset';
import { createThemedStyles } from '@/src/theme';

export function Screen({
  children,
  scroll = true,
  transparent = false,
  contentStyle,
}: PropsWithChildren<{ scroll?: boolean; transparent?: boolean; contentStyle?: ViewStyle }>) {
  const styles = useStyles();
  const marginBottom = useAndroidKeyboardInset();
  const content = scroll ? (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={[styles.content, contentStyle]}
      keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.content, styles.fill, contentStyle]}>{children}</View>
  );

  return <SafeAreaView style={[transparent ? styles.fill : styles.safe, { marginBottom }]}>{content}</SafeAreaView>;
}

const useStyles = createThemedStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 20, gap: 16 },
  fill: { flex: 1 },
}));
