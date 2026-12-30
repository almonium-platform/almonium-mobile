import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { beforeEach, expect, it, vi } from 'vitest';

import { LaunchTransition } from '@/components/launch-transition';
import { LoadingMark } from '@/components/loading-mark';

const motion = vi.hoisted(() => ({
  reduced: false, dark: false,
  hide: vi.fn(), start: vi.fn(), stop: vi.fn(), loop: vi.fn(),
}));
vi.mock('expo-splash-screen', () => ({ hideAsync: motion.hide }));
vi.mock('@/components/brand-mark', () => ({ BrandMark: 'Brand' }));
vi.mock('react-native-svg', () => ({ default: 'Svg', Path: 'Path' }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: String }) }));
vi.mock('@/src/theme', () => ({
  useTheme: () => ({ reduceMotion: motion.reduced, isDark: motion.dark, colors: { primary: 'accent' } }),
}));
vi.mock('react-native', () => ({
  View: 'View', Platform: { OS: 'android' }, StyleSheet: {}, Easing: { out: vi.fn() },
  Animated: {
    View: 'Layer',
    Value: class {
      setValue = vi.fn();
      interpolate = vi.fn(options => options);
    },
    timing: () => ({ start: motion.start, stop: motion.stop }),
    loop: motion.loop,
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  motion.reduced = false;
  motion.dark = false;
  motion.loop.mockImplementation(animation => animation);
});

it('unfolds ten blades on one loop and stops it when the wait ends', async () => {
  let screen!: ReactTestRenderer;
  await act(async () => { screen = create(<LoadingMark />); });
  const mark = screen.root.findByProps({ accessibilityRole: 'progressbar' });
  expect(mark.props.accessibilityLabel).toBe('Loading…');
  expect(mark.props.accessibilityState.busy).toBe(true);
  const blades = mark.findAll(node => !!node.props.d);
  expect(blades).toHaveLength(10);
  expect(new Set(blades.map(blade => blade.props.fill)).size).toBeGreaterThan(1);
  expect(motion.loop).toHaveBeenCalledOnce();
  expect(motion.start).toHaveBeenCalledOnce();
  await act(async () => screen.unmount());
  expect(motion.stop).toHaveBeenCalledOnce();
});

it('shows the complete static mark in the night palette when motion is reduced', async () => {
  motion.reduced = motion.dark = true;
  let screen!: ReactTestRenderer;
  await act(async () => { screen = create(<LoadingMark accessibilityLabel="Loading vocabulary" />); });
  const mark = screen.root.findByProps({ accessibilityRole: 'progressbar' });
  expect(mark.props.accessibilityLabel).toBe('Loading vocabulary');
  expect(mark.findAllByProps({ fill: 'accent' })).toHaveLength(10);
  expect(mark.findAll(node => !!node.props.style?.[1]?.opacity)).toHaveLength(0);
  expect(motion.start).not.toHaveBeenCalled();
  await act(async () => screen.unmount());
});

it('hands off the splash when the logo loads and removes it after one transition', async () => {
  let screen!: ReactTestRenderer;
  await act(async () => { screen = create(<LaunchTransition />); });
  expect(motion.hide).not.toHaveBeenCalled();
  await act(async () => screen.root.findByProps({ size: 200 }).props.onLoadEnd());
  expect(motion.hide).toHaveBeenCalledOnce();
  expect(motion.start).toHaveBeenCalledOnce();
  await act(async () => motion.start.mock.calls[0][0]({ finished: true }));
  await act(async () => screen.update(<LaunchTransition />));
  expect(screen.toJSON()).toBeNull();
  expect(motion.start).toHaveBeenCalledOnce();
  await act(async () => screen.unmount());
});

it('dismisses the splash immediately for reduced motion', async () => {
  motion.reduced = true;
  let screen!: ReactTestRenderer;
  await act(async () => { screen = create(<LaunchTransition />); });
  expect(motion.hide).toHaveBeenCalledOnce();
  expect(screen.toJSON()).toBeNull();
  expect(motion.start).not.toHaveBeenCalled();
  await act(async () => screen.unmount());
});
