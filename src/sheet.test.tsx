import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import { Sheet } from '@/components/sheet';

type KeyboardHandler = (event: { endCoordinates: { screenY: number } }) => void;
const keyboard = vi.hoisted(() => new Map<string, KeyboardHandler>());
const motion = vi.hoisted(() => ({
  reduced: false,
  timing: vi.fn((target: number, options: {duration: number}, finish: (done: boolean) => void) => target),
  spring: vi.fn((target: number) => target),
}));
vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
  Keyboard: {
    metrics: () => undefined,
    addListener: (event: string, handler: KeyboardHandler) => {
      keyboard.set(event, handler);
      return {remove: () => keyboard.delete(event)};
    },
  },
  KeyboardAvoidingView: 'KeyboardAvoidingView', Modal: 'Modal', Pressable: 'Pressable', ScrollView: 'Scroll', View: 'View', StyleSheet: {},
  useWindowDimensions: () => ({height: 800}),
}));
vi.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: 'Root', GestureDetector: 'Detector',
  Gesture: {Pan: () => {
    const callbacks: Record<string, unknown> = {};
    const pan = {
      activeOffsetY: () => pan,
      onStart(fn: unknown) { callbacks.start = fn; return pan; },
      onUpdate(fn: unknown) { callbacks.move = fn; return pan; },
      onEnd(fn: unknown) { callbacks.end = fn; return callbacks; },
    };
    return pan;
  }},
}));
vi.mock('react-native-reanimated', () => ({
  default: {View: 'AnimatedView'}, Easing: {inOut: vi.fn(), out: vi.fn(), bezier: vi.fn()},
  useSharedValue: (value: number) => ({value}), useAnimatedStyle: (style: unknown) => style,
  cancelAnimation: vi.fn(), withTiming: motion.timing, withSpring: motion.spring,
}));
vi.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: () => void) => fn(),
  scheduleOnUI: (fn: (speed: number) => void, speed: number) => fn(speed),
}));
vi.mock('react-native-safe-area-context', () => ({SafeAreaView: 'SafeArea'}));
vi.mock('react-i18next', () => ({useTranslation: () => ({t: String})}));
vi.mock('@/src/theme', () => ({createThemedStyles: () => () => ({}), useTheme: () => ({reduceMotion: motion.reduced})}));

async function openSheet(reduced = false) {
  motion.reduced = reduced;
  const close = vi.fn();
  let screen!: ReactTestRenderer;
  await act(async () => { screen = create(<Sheet visible onClose={close} />); });
  motion.timing.mockClear();
  motion.spring.mockClear();
  const handle = screen.root.findByProps({testID: 'sheet-handle'});
  const gesture = handle.parent!.props.gesture;
  const frame = screen.root.find(node => !!node.props.onLayout);
  frame.props.onLayout({nativeEvent: {layout: {height: 600}}});
  const position = () => frame.props.style.at(-1)();
  const pull = (translationY: number, velocityY: number, success = true) => {
    gesture.start();
    gesture.move({translationY});
    const dragged = position();
    gesture.end({translationY, velocityY}, success);
    return dragged;
  };
  const inset = () => screen.root.findByProps({pointerEvents: 'box-none'}).props.style.marginBottom;
  return {close, pull, position, inset, unmount: () => act(async () => screen.unmount())};
}

it('tracks the finger and restores short, reversed and interrupted pulls on the measured sheet', async () => {
  const {close, pull, position, unmount} = await openSheet();
  expect(pull(150, 0).transform).toEqual([{translateY: 150}]);
  expect(position().transform).toEqual([{translateY: 0}]);
  pull(250, -700);
  pull(330, 900, false);
  expect(motion.spring).toHaveBeenCalledTimes(3);
  expect(close).not.toHaveBeenCalled();
  await unmount();
});

it.each([[240, 80], [70, 1200]])('keeps content until dismissal finishes after a %i point pull at %i points/s', async (distance, speed) => {
  const {close, pull, unmount} = await openSheet();
  pull(distance, speed);
  expect(close).not.toHaveBeenCalled();
  const [target, , finish] = motion.timing.mock.calls[0];
  expect(target).toBe(1);
  await act(async () => finish(true));
  expect(close).toHaveBeenCalledOnce();
  await unmount();
});

it('uses a fade for reduced motion and ignores cancelled dismissals', async () => {
  const {close, pull, unmount} = await openSheet(true);
  expect(pull(300, 0)).toEqual({opacity: 1});
  const [, options, finish] = motion.timing.mock.calls[0];
  expect(options.duration).toBe(120);
  finish(false);
  expect(close).not.toHaveBeenCalled();
  await unmount();
});

it('keeps a sheet above the Android keyboard and clears the system bar gap on hide', async () => {
  const {inset, unmount} = await openSheet();
  expect(inset()).toBe(0);
  await act(async () => keyboard.get('keyboardDidShow')!({endCoordinates: {screenY: 500}}));
  expect(inset()).toBe(300);
  await act(async () => keyboard.get('keyboardDidHide')!({endCoordinates: {screenY: 724}}));
  expect(inset()).toBe(0);
  await unmount();
  expect(keyboard.size).toBe(0);
});
