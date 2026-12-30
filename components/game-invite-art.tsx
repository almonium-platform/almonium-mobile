import { Image } from 'expo-image';
import { View } from 'react-native';

import { createThemedStyles } from '@/src/theme';

export function GameInviteArt() {
  const styles = useStyles();
  return (
    <View style={styles.playingCard} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.back} />
      <Image source={require('../assets/images/seven-part-trilogy.webp')} style={styles.art} contentFit="cover" />
    </View>
  );
}

const useStyles = createThemedStyles((colors) => ({
  playingCard: { width: '28%', aspectRatio: 4 / 5 },
  back: { position: 'absolute', width: '100%', height: '100%', borderRadius: 7, backgroundColor: colors.accentSoft, transform: [{ rotate: '-10deg' }] },
  art: { width: '100%', height: '100%', borderRadius: 7, transform: [{ rotate: '4deg' }] },
}));
