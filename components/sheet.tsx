import { type PropsWithChildren, type RefObject, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAndroidKeyboardInset } from '@/src/use-android-keyboard-inset';
import { createThemedStyles, shadows, useTheme } from '@/src/theme';

const openDuration = 260;
const closeDuration = 280;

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
  const height = useSharedValue(window.height);
  // Zero is open. One puts the entire sheet below the bottom edge.
  const closed = useSharedValue(1);
  const start = useSharedValue(0);
  const dismissing = useSharedValue(false);

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    dismissing.value = !visible;
    closed.value = withTiming(visible ? 0 : 1, {
      duration: reduceMotion ? 120 : visible ? openDuration : closeDuration,
      easing: visible ? Easing.out(Easing.cubic) : Easing.inOut(Easing.cubic),
    }, finished => {
      if (finished && !visible) scheduleOnRN(setMounted, false);
    });
    return () => cancelAnimation(closed);
  }, [closed, dismissing, mounted, reduceMotion, visible]);

  // Parents often clear the selected word in onClose. Keep its full layout until it is offscreen.
  function finishDismissal() {
    setMounted(false);
    onClose();
  }

  function dismiss(velocity: number) {
    'worklet';
    if (dismissing.value) return;
    dismissing.value = true;
    const distance = Math.max(1, (1 - closed.value) * height.value);
    // Start the curve at the finger's release speed and ease out over the remaining distance.
    const speed = Math.max(0, velocity);
    const duration = Math.max(110, Math.min(closeDuration, 1500 * distance / Math.max(1, speed)));
    const tangent = Math.min(1, 0.3 * speed * duration / (1000 * distance));
    closed.value = withTiming(1, {
      duration: reduceMotion ? 120 : duration,
      easing: Easing.bezier(0.3, tangent, 0.55, 1),
    }, finished => {
      if (finished) scheduleOnRN(finishDismissal);
    });
  }

  const close = () => scheduleOnUI(dismiss, 0);

  // The gesture and the animation share one position on the UI thread. The contents scroll independently.
  const drag = Gesture.Pan()
    .activeOffsetY([-3, 3])
    .onStart(() => {
      if (dismissing.value) return;
      cancelAnimation(closed);
      start.value = closed.value * height.value;
    })
    .onUpdate(event => {
      if (dismissing.value || reduceMotion) return;
      closed.value = Math.max(0, Math.min(1, (start.value + event.translationY) / height.value));
    })
    .onEnd((event, success) => {
      if (dismissing.value) return;
      const distance = reduceMotion ? event.translationY : closed.value * height.value;
      const flick = event.translationY > 12 && event.velocityY > 800;
      if (success && (flick || (distance >= height.value / 3 && event.velocityY > -400))) {
        dismiss(event.velocityY);
      } else {
        closed.value = withSpring(0, {
          velocity: success ? event.velocityY / height.value : 0,
          stiffness: 340, damping: 34, mass: 1, overshootClamping: true,
        });
      }
    });

  function measure(event: LayoutChangeEvent) {
    height.value = Math.max(1, event.nativeEvent.layout.height);
  }

  const scrim = useAnimatedStyle(() => ({ opacity: 1 - closed.value }));
  const travel = useAnimatedStyle(() => reduceMotion
    ? { opacity: 1 - closed.value }
    : { transform: [{ translateY: closed.value * height.value }] });

  return (
    <Modal supportedOrientations={['portrait', 'landscape']} transparent animationType="none" visible={mounted} onRequestClose={close}>
      <GestureHandlerRootView style={styles.root}>
        <Animated.View pointerEvents={visible ? 'auto' : 'none'} style={[styles.scrim, scrim]}>
          <Pressable accessibilityLabel={t('Close')} style={StyleSheet.absoluteFill} onPress={close} />
        </Animated.View>
        <SheetViewport>
          <Animated.View
            onLayout={measure}
            pointerEvents={visible ? 'auto' : 'none'}
            style={[
              styles.sheetMotion,
              { maxHeight },
              travel,
            ]}>
            <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
              <GestureDetector gesture={drag}>
                <View testID="sheet-handle" style={styles.handle}>
                  <View style={styles.grabber} />
                </View>
              </GestureDetector>
              {scroll ? (
                <ScrollView ref={scrollRef} contentContainerStyle={[styles.content, contentStyle]} keyboardShouldPersistTaps="handled">
                  {children}
                </ScrollView>
              ) : (
                <View style={[styles.content, contentStyle]}>{children}</View>
              )}
            </SafeAreaView>
          </Animated.View>
        </SheetViewport>
      </GestureHandlerRootView>
    </Modal>
  );
}

// Only subscribe while the modal is mounted. Keep the scrim full-screen behind the keyboard.
function SheetViewport({ children }: PropsWithChildren) {
  const marginBottom = useAndroidKeyboardInset();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'height' : undefined}
      style={{ flex: 1, marginBottom }} pointerEvents="box-none">
      {children}
    </KeyboardAvoidingView>
  );
}

const useStyles = createThemedStyles((colors, isDark) => ({
  root: { flex: 1 },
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
