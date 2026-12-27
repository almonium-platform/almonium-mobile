import { Ionicons } from '@expo/vector-icons';
import { Platform } from 'react-native';

import { useTheme } from '@/src/theme';

/** The share sign of the phone it is on: Apple's box and arrow reads as "upload" everywhere else. */
export function ShareIcon({ size = 19 }: { size?: number }) {
  const { colors } = useTheme();
  return <Ionicons name={Platform.OS === 'ios' ? 'share-outline' : 'share-social-outline'} size={size} color={colors.primary} />;
}
