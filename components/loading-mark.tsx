import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { emblemBlades } from '@/src/emblem';
import { useTheme } from '@/src/theme';

const sweep = 180;
const hold = 900;
const cycle = emblemBlades[emblemBlades.length - 1].delay + sweep + hold;

type Props = {
  size?: number;
  color?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** One native animation clock drives all ten blades, including the pause with the mark fully open. */
export function LoadingMark({ size = 24, style, color, accessibilityLabel }: Props) {
  const { t } = useTranslation();
  const { colors, isDark, reduceMotion } = useTheme();
  const [clock] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion) return;
    clock.setValue(0);
    const loop = Animated.loop(Animated.timing(clock, {
      toValue: cycle,
      duration: cycle,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    }));
    loop.start();
    return () => loop.stop();
  }, [clock, reduceMotion]);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLiveRegion="polite"
      accessibilityState={{ busy: true }}
      accessibilityLabel={accessibilityLabel ?? t('Loading…')}
      style={[{ alignItems: 'center' }, style]}>
      <View style={{ width: size, height: size }}>
        {emblemBlades.map(({ delay, fill, path }, index) => {
          const inputRange = [delay, delay + sweep];
          const motion = reduceMotion || index === 0 ? null : {
            opacity: clock.interpolate({ inputRange, outputRange: [0, 1], extrapolate: 'clamp' }),
            transform: [
              { rotate: clock.interpolate({ inputRange, outputRange: ['-36deg', '0deg'], extrapolate: 'clamp' }) },
              { scale: clock.interpolate({ inputRange, outputRange: [0.85, 1], extrapolate: 'clamp' }) },
            ],
          };
          return (
            <Animated.View key={delay} style={[StyleSheet.absoluteFill, motion]}>
              <Svg width={size} height={size} viewBox="0 0 1092 1111">
                <Path transform="translate(0,1111) scale(0.1,-0.1)" fill={color ?? (isDark ? colors.primary : fill)} d={path} />
              </Svg>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

export function LoadingScreen() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.canvas }}>
      <LoadingMark size={72} />
    </View>
  );
}
