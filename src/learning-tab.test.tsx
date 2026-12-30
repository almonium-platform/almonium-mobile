import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';

import { LearningTab } from '@/components/settings/learning-tab';

const env = vi.hoisted(() => ({
  alert: vi.fn(), save: vi.fn(), remove: vi.fn(), refresh: vi.fn(), notice: vi.fn(),
  learners: [
    {id: '1', language: 'EN', active: true, selfReportedLevel: 'B2'},
    {id: '2', language: 'DE', active: false, selfReportedLevel: 'B1'},
  ],
}));
vi.mock('react-native', () => ({
  Alert: {alert: env.alert}, Text: 'Text', View: 'View', Pressable: 'Pressable', TextInput: 'TextInput',
}));
vi.mock('expo-router', () => ({router: {}}));
vi.mock('@expo/vector-icons', () => ({Ionicons: 'Icon'}));
vi.mock('@/components/loading-mark', () => ({LoadingMark: 'Spinner'}));
vi.mock('@/components/variety-picker', () => ({VarietyPicker: 'Variety'}));
vi.mock('@/components/paywall-modal', () => ({PaywallModal: 'Paywall'}));
vi.mock('@/components/sheet', () => ({
  Sheet: ({visible, children}: PropsWithChildren<{visible: boolean}>) => visible ? children : null,
}));
vi.mock('@/components/ui', () => ({Button: 'Button', Toggle: 'Toggle'}));
vi.mock('@/src/theme', () => ({
  shadows: {}, fonts: {}, useTheme: () => ({colors: {}}), titleLineHeight: Number, serifLineHeight: Number,
  createThemedStyles: (make: (palette: object) => object) => () => make({}),
}));
vi.mock('@/src/notice-context', () => ({useNotice: () => env.notice}));
vi.mock('@/src/crest-context', () => ({useCrest: () => ({crestFor: () => ''})}));
vi.mock('@/src/auth-context', () => ({useAuth: () => ({
  firebaseUser: {uid: 'one'}, refreshProfile: env.refresh,
  profile: {premium: true, subscription: {limits: {MAX_FLUENT_LANGS: 3}}, fluentLangs: ['EN'], learners: env.learners},
})}));
vi.mock('@/src/api', () => ({api: {
  supportedLanguages: async () => [], updateFluentLanguages: env.save, deleteLearner: env.remove, activeLanguagePolicy: async () => ({languages: []}),
}}));

async function renderLearning() {
  const client = new QueryClient();
  client.setQueryData(['supported-languages'], ['FR', 'DE', 'EN', 'UK']);
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<QueryClientProvider client={client}><LearningTab /></QueryClientProvider>);
  });
  return screen;
}

it('keeps English as both fluent and a target while searching by name and code', async () => {
  const screen = await renderLearning();
  await act(async () => screen.root.findByProps({accessibilityLabel: 'Edit'}).props.onPress());
  const options = () => screen.root.findAllByProps({accessibilityRole: 'checkbox'});
  const search = (text: string) => act(async () => screen.root.findByProps({placeholder: 'Search languages'}).props.onChangeText(text));
  expect(options()).toHaveLength(1);
  expect(options()[0].props.accessibilityLabel).toBe('English');
  await search('  FREn ');
  expect(options()).toHaveLength(2);
  await act(async () => options()[1].props.onPress());
  await search('zzzz');
  expect(options()).toHaveLength(2);
  expect(JSON.stringify(screen.toJSON())).toContain('No other languages found');
  await search('uk');
  await act(async () => options()[2].props.onPress());
  await search('en');
  expect(options()).toHaveLength(3);
  await act(async () => screen.root.findByProps({children: 'Save'}).props.onPress());
  expect(env.save).toHaveBeenCalledWith(['EN', 'FR', 'UK']);
  await act(async () => screen.unmount());
});

it('protects the only active target and requires confirmation for a set-aside target', async () => {
  const screen = await renderLearning();
  expect(screen.root.findAllByProps({accessibilityLabel: 'Delete English profile'})).toHaveLength(0);
  screen.root.findByProps({accessibilityLabel: 'Delete German profile'}).props.onPress();
  const [title, warning, buttons] = env.alert.mock.calls[0];
  expect(title).toBe('Delete your German profile?');
  expect(warning).toContain('permanently');
  expect(buttons[0].style).toBe('cancel');
  expect(env.remove).not.toHaveBeenCalled();
  expect(buttons[1].style).toBe('destructive');
  await act(async () => buttons[1].onPress());
  expect(env.remove).toHaveBeenCalledWith('DE');
  expect(env.refresh).toHaveBeenCalled();
  await act(async () => screen.unmount());
});

it('allows deleting one of two active profiles and leaves the row available on failure', async () => {
  env.learners[1].active = true;
  const screen = await renderLearning();
  const action = () => screen.root.findByProps({accessibilityLabel: 'Delete English profile'});
  expect(action().props.style({pressed: true})[1]).toEqual({opacity: 0.5});
  env.remove.mockRejectedValueOnce(new Error('Offline'));
  action().props.onPress();
  await act(async () => env.alert.mock.calls.at(-1)![2][1].onPress());
  expect(env.remove).toHaveBeenLastCalledWith('EN');
  expect(env.notice).toHaveBeenCalledWith(expect.objectContaining({message: 'Offline', tone: 'error'}));
  expect(action().props.disabled).toBe(false);
  await act(async () => screen.unmount());
  env.learners[1].active = false;
});
