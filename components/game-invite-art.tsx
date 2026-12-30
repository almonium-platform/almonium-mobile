import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { View } from 'react-native';

import { createThemedStyles, useTheme } from '@/src/theme';

export function GameInviteArt({ results }: { results: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.playingCard} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.back} />
      {results ? (
        <View style={[styles.art, styles.podium]}>
          <Ionicons name="trophy-outline" size={24} color={colors.onPrimary} />
          <View style={styles.steps}>
            <View style={[styles.step, { height: '65%', opacity: 0.8 }]} />
            <View style={styles.step} />
            <View style={[styles.step, { height: '43%', opacity: 0.6 }]} />
          </View>
        </View>
      ) : <Image source={require('../assets/images/seven-part-trilogy.webp')} style={styles.art} contentFit="cover" />}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  playingCard: { width: '28%', aspectRatio: 4 / 5 },
  back: { position: 'absolute', width: '100%', height: '100%', borderRadius: 7, backgroundColor: colors.accentSoft, transform: [{ rotate: '-10deg' }] },
  podium: { alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: colors.primary },
  steps: { width: '72%', height: '28%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  step: { width: '30%', height: '100%', backgroundColor: colors.onPrimary, borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  art: { width: '100%', height: '100%', borderRadius: 7, transform: [{ rotate: '4deg' }] },
}));
