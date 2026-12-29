import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import SignInScreen from '../app/(auth)/sign-in';
import { ReauthSheet } from '../components/reauth-sheet';
import { passwordAttempts } from './use-password-wait';

const email = 'reader@example.com';
const records = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {
  getItem: async (key: string) => records.get(key),
  setItem: async (key: string, value: string) => records.set(key, value),
  removeItem: async (key: string) => records.delete(key),
} }));
vi.mock('expo-crypto', () => ({ CryptoDigestAlgorithm: {}, digestStringAsync: async () => 'digest' }));
vi.mock('expo-apple-authentication', () => ({}));
vi.mock('expo-router', () => ({ Link: 'Link', useLocalSearchParams: () => ({}) }));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: 'View' }));
vi.mock('react-native', () => ({
  Text: 'Text', View: 'View', KeyboardAvoidingView: 'View', Platform: { OS: 'android' },
}));
vi.mock('@/components/ui', () => ({ Button: 'Button', Field: 'Field', Card: 'View', Title: 'Text' }));
vi.mock('@/components/brand-mark', () => ({ BrandMark: () => null }));
vi.mock('@/components/sheet', () => ({ Sheet: 'View' }));
vi.mock('@/src/theme', () => ({ createThemedStyles: () => () => ({}), useTheme: () => ({}), gradients: {} }));
vi.mock('@/src/config', () => ({ config: {} }));
vi.mock('@/src/notice-context', () => ({ useNotice: () => vi.fn() }));
vi.mock('@/src/auth-context', () => ({ isExpoGo: false, useAuth: () => ({
  firebaseUser: { email, providerData: [{ providerId: 'password' }] },
  signIn: () => passwordAttempts.check(email, async () => {
    throw Object.assign(new Error('Wrong password'), { code: 'auth/invalid-credential' });
  }),
}) }));

it('shows a single error, carries the wait from sign-in to the confirmation sheet and releases it', async () => {
  vi.useFakeTimers();
  let screen!: ReactTestRenderer;
  try {
    await act(async () => { screen = create(<SignInScreen />); });
    await act(async () => {
      screen.root.findByProps({ placeholder: 'Email' }).props.onChangeText(email);
      screen.root.findByProps({ placeholder: 'Password' }).props.onChangeText('incorrect');
    });
    const findButton = (label: string) => screen.root.find(node => node.props.children === label && !!node.props.onPress);
    for (let i = 0; i < 4; i++) {
      await act(async () => { await findButton('Sign in').props.onPress(); });
    }
    expect(findButton('Sign in').props.disabled).toBe(true);
    expect(screen.root.findAllByProps({ accessibilityRole: 'alert' })).toHaveLength(1);
    expect(JSON.stringify(screen.toJSON())).toContain('Try again in 5s.');
    expect([...records.keys()]).toEqual(['password-attempts:digest']);
    await act(async () => {
      screen.update(<ReauthSheet visible onClose={vi.fn()} onConfirmed={vi.fn()}
        title="Confirm" description="Change email" actionLabel="Save" />);
    });
    await act(async () => { screen.root.findByProps({ placeholder: 'Password' }).props.onChangeText('correct'); });
    expect(findButton('Save').props.disabled).toBe(true);
    expect(JSON.stringify(screen.toJSON())).toContain('Try again in 5s.');
    await act(async () => { vi.advanceTimersByTime(5000); });
    expect(findButton('Save').props.disabled).toBe(false);
  } finally {
    await act(async () => { screen?.unmount(); });
    vi.useRealTimers();
  }
});
