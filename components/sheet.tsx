import { type PropsWithChildren, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, Modal, PanResponder, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { createThemedStyles, shadows, useTheme } from '@/src/theme';

const openDuration = 260;
const closeDuration = 210;

/**
 * Pull down the handle, tap the scrim or use the system back gesture to dismiss the sheet. The slide is one of the things reduce motion stops.
 *
 * The sheet rolls itself rather than letting Modal do it: Modal's slide takes the scrim down with
 * the sheet, and it cannot see a dismissal coming, so a closing sheet blinked out. Here the sheet
 * stays mounted until it has finished travelling, and the scrim fades while the sheet drops.
 */
export function Sheet({
  visible,
  onClose,
  children,
  scroll = true,
  contentStyle,
  maxHeight = '88%',
  scrollRef,
}: PropsWithChildren<{
  visible: boolean;
  onClose(): void;
  scroll?: boolean;
  contentStyle?: ViewStyle;
  maxHeight?: ViewStyle['maxHeight'];
  /** For a sheet that opens on a row deep in its list, such as the contents at the current chapter. */
  scrollRef?: RefObject<ScrollView | null>;
}>) {
  const { t } = useTranslation();
  const { reduceMotion } = useTheme();
  const styles = useStyles();
  const window = useWindowDimensions();
  // Mounted covers the whole visit, including the drop back out after `visible` turns false.
  const [mounted, setMounted] = useState(visible);
  // The sheet travels exactly its own height, so it clears the screen whatever it is holding.
  const [height, setHeight] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: reduceMotion ? 120 : visible ? openDuration : closeDuration,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
    return () => animation.stop();
  }, [mounted, progress, reduceMotion, visible]);

  // Only the handle owns the drag. A long entry keeps its own scroll gestures.
  const drag = useMemo(() => {
    function restore() {
      if (reduceMotion) return;
      Animated.timing(progress, {
        toValue: 1, duration: 160, easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }).start();
    }

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderMove: (_, { dy }) => {
        if (!reduceMotion) progress.setValue(1 - Math.min(1, Math.max(0, dy) / (height || window.height)));
      },
      onPanResponderRelease: (_, { dy, vy }) => {
        if (dy >= Math.min(96, (height || window.height) / 4) || (dy > 12 && vy > 0.7)) onClose();
        else restore();
      },
      onPanResponderTerminate: restore,
    });
  }, [height, onClose, progress, reduceMotion, window.height]);

  function measure(event: LayoutChangeEvent) {
    const next = event.nativeEvent.layout.height;
    setHeight((current) => (Math.abs(current - next) < 1 ? current : next));
  }

  const travel = progress.interpolate({
    inputRange: [0, 1],
    // Until the first layout, the whole window is the safe distance: the sheet is never parked
    // on screen waiting to be measured.
    outputRange: [height || window.height, 0],
  });

  return (
    <Modal transparent animationType="none" visible={mounted} onRequestClose={onClose}>
      <Animated.View pointerEvents={visible ? 'auto' : 'none'} style={[styles.scrim, { opacity: progress }]}>
        <Pressable accessibilityLabel={t('Close')} style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <Animated.View
        onLayout={measure}
        pointerEvents={visible ? 'auto' : 'none'}
        style={[
          styles.sheetMotion,
          { maxHeight },
          reduceMotion ? { opacity: progress } : { transform: [{ translateY: travel }] },
        ]}>
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <View testID="sheet-handle" style={styles.handle} {...drag.panHandlers}>
            <View style={styles.grabber} />
          </View>
          {scroll ? (
            <ScrollView ref={scrollRef} contentContainerStyle={[styles.content, contentStyle]} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          ) : (
            <View style={[styles.content, contentStyle]}>{children}</View>
          )}
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}

const useStyles = createThemedStyles((colors, isDark) => ({
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.scrim },
  sheetMotion: { position: 'absolute', right: 0, bottom: 0, left: 0 },
  sheet: {
    // The cap lives on the moving frame, so a tall sheet shrinks into it instead of overflowing.
    flexShrink: 1,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: isDark ? colors.overlay : colors.canvas,
    ...(isDark ? { borderWidth: 1, borderColor: colors.border } : shadows.media),
  },
  handle: { height: 44, alignItems: 'center', justifyContent: 'center' },
  grabber: { width: 38, height: 4, borderRadius: 2, backgroundColor: colors.border },
  content: { gap: 14, padding: 20, paddingTop: 0 },
}));
