import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';

import SettingsScreen from '../app/(tabs)/settings';
import { AvatarPicker } from '@/components/avatar-picker';

const env = vi.hoisted(() => ({ width: 320, fontScale: 1.4, scrollTo: vi.fn() }));
vi.mock('react-native', () => ({
  Text: 'Text', View: 'View', Pressable: 'Pressable', ScrollView: 'ScrollView',
  useWindowDimensions: () => ({ width: env.width, fontScale: env.fontScale }),
}));
vi.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeArea' }));
vi.mock('expo-router', () => ({ useLocalSearchParams: () => ({}) }));
vi.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: String }) }));
vi.mock('@/src/i18n', () => ({ msg: String }));
vi.mock('@/src/api', () => ({ api: {} }));
vi.mock('@/src/config', () => ({ config: { webBaseUrl: 'https://example.org' } }));
vi.mock('@/src/theme', () => ({
  fonts: {}, titleLineHeight: Number, useTheme: () => ({ colors: {} }),
  createThemedStyles: (make: (palette: object) => object) => () => make({}),
}));
vi.mock('@/src/use-android-keyboard-inset', () => ({ useAndroidKeyboardInset: () => 0 }));
vi.mock('@/src/auth-context', () => ({ useAuth: () => ({
  profile: { username: 'alexandra_longname', subscription: {}, learners: [] },
}) }));
vi.mock('@/src/notice-context', () => ({ useNotice: () => vi.fn() }));
vi.mock('@/components/avatar-mark', () => ({ AvatarMark: 'Mark' }));
vi.mock('@/components/settings/profile-tab', () => ({ ProfileTab: 'Profile' }));
vi.mock('@/components/settings/account-tab', () => ({ AccountTab: 'Account' }));
vi.mock('@/components/settings/learning-tab', () => ({ LearningTab: 'Learning' }));
vi.mock('@/components/settings/app-tab', () => ({ AppTab: 'App' }));

it('gives enlarged tabs two columns, then restores one row and opens a new section at the top', async () => {
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<SettingsScreen />, { createNodeMock: () => ({ scrollTo: env.scrollTo }) });
  });
  const tabs = () => screen.root.findAllByProps({ accessibilityRole: 'tab' });
  expect(tabs()).toHaveLength(4);
  expect(tabs().every(tab => tab.props.style.some((s: {flexBasis?: string}) => s?.flexBasis === '50%'))).toBe(true);
  env.fontScale = 1;
  await act(async () => screen.update(<SettingsScreen />));
  expect(tabs()[0].props.style.filter(Boolean)).not.toContainEqual({flexBasis: '50%'});
  await act(async () => tabs()[2].props.onPress());
  expect(tabs()[2].props.accessibilityState.selected).toBe(true);
  expect(env.scrollTo).toHaveBeenCalledWith({y: 0, animated: false});
  await act(async () => screen.unmount());
});

it('keeps all six avatar choices in two groups that can wrap together', async () => {
  let screen!: ReactTestRenderer;
  await act(async () => { screen = create(<AvatarPicker />); });
  const grid = screen.root.findByProps({accessibilityRole: 'radiogroup'});
  expect(grid.props.accessibilityLabel).toBe('How you appear');
  expect(grid.props.style.flexWrap).toBe('wrap');
  expect(grid.children.map(group => typeof group === 'string' ? 0 : group.findAllByProps({accessibilityRole: 'radio'}).length)).toEqual([3, 3]);
  expect(grid.findAllByProps({accessibilityRole: 'radio'}).filter(option => option.props.accessibilityState.selected)).toHaveLength(1);
  await act(async () => screen.unmount());
});
