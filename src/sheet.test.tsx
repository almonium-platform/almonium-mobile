import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import { Sheet } from '@/components/sheet';

const motion = vi.hoisted(() => ({set: vi.fn(), reduced: false}));
vi.mock('react-native', () => ({
  Modal: 'Modal', Pressable: 'Pressable', ScrollView: 'Scroll', View: 'View', StyleSheet: {},
  useWindowDimensions: () => ({height: 800}),
  PanResponder: {create: (panHandlers: object) => ({panHandlers})},
  Animated: {
    View: 'AnimatedView', Value: class { setValue = motion.set; interpolate() {} },
    timing: () => ({start() {}, stop() {}}),
  },
  Easing: {out() {}, in() {}},
}));
vi.mock('react-native-safe-area-context', () => ({SafeAreaView: 'SafeArea'}));
vi.mock('react-i18next', () => ({useTranslation: () => ({t: String})}));
vi.mock('@/src/theme', () => ({createThemedStyles: () => () => ({}), useTheme: () => ({reduceMotion: motion.reduced})}));

it.each([false, true])('dismisses only from the handle on a long pull or quick flick (reduce motion %s)', async reduced => {
  motion.reduced = reduced;
  motion.set.mockClear();
  const close = vi.fn();
  let screen!: ReactTestRenderer;
  await act(async () => { screen = create(<Sheet visible onClose={close} />); });
  const handle = screen.root.findByProps({testID: 'sheet-handle'}).props;
  expect(handle.onStartShouldSetPanResponder()).toBe(true);
  expect(screen.root.find(node => String(node.type) === 'Scroll').props.onPanResponderMove).toBeUndefined();
  handle.onPanResponderMove(null, {dy: 200});
  if (reduced) expect(motion.set).not.toHaveBeenCalled();
  else expect(motion.set).toHaveBeenCalledWith(0.75);
  for (const dy of [-100, 0, 20]) handle.onPanResponderRelease(null, {dy, vy: 0});
  handle.onPanResponderTerminate();
  expect(close).not.toHaveBeenCalled();
  handle.onPanResponderRelease(null, {dy: 110, vy: 0});
  handle.onPanResponderRelease(null, {dy: 30, vy: 1});
  expect(close).toHaveBeenCalledTimes(2);
  await act(async () => screen.unmount());
});
