import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet } from 'react-native';

import { BrandMark } from '@/components/brand-mark';
import { useTheme } from '@/src/theme';

/** Continue the native splash with the same artwork and size. The first route mounts underneath. */
export function LaunchTransition() {
  const { colors, reduceMotion } = useTheme();
  const [progress] = useState(() => new Animated.Value(0));
  const [finished, setFinished] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (finished || (!loaded && !reduceMotion)) return;
    void SplashScreen.hideAsync();
    if (reduceMotion) {
      setFinished(true);
      return;
    }

    const transition = Animated.timing(progress, {
      toValue: 1,
      duration: 440,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    });
    transition.start(({ finished }) => {
      if (finished) setFinished(true);
    });
    return () => transition.stop();
  }, [finished, loaded, progress, reduceMotion]);

  if (finished || reduceMotion) return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, {
        backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center',
        opacity: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1, 0] }),
      }]}>
      <Animated.View style={{
        transform: [
          { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.65] }) },
          { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '36deg'] }) },
        ],
      }}>
        <BrandMark size={200} onLoadEnd={() => setLoaded(true)} />
      </Animated.View>
    </Animated.View>
  );
}
