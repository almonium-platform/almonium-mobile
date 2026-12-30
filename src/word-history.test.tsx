import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {act, create, type ReactTestRenderer} from 'react-test-renderer';
import {expect, it, vi} from 'vitest';

import {WordHistory} from '@/components/word-history';

const state = vi.hoisted(() => ({user: true, dark: false, history: vi.fn()}));
vi.mock('react-native', () => ({Text: 'Text', View: 'View', Pressable: 'Pressable'}));
vi.mock('react-i18next', () => ({useTranslation: () => ({t: (text: string) => text})}));
vi.mock('@/src/auth-context', () => ({useAuth: () => ({firebaseUser: state.user ? {uid: 'learner'} : null})}));
vi.mock('@/src/api', () => ({api: {wordHistory: state.history}}));
vi.mock('@/src/theme', () => ({
  fonts: {sansMedium: 'medium'},
  createThemedStyles: (styles: (palette: object) => object) => () => styles({primary: state.dark ? 'light' : 'dark'}),
}));

it('keeps history private, loads on demand, retries and filters to an unsaved lookup', async () => {
  const client = new QueryClient();
  const view = () => <QueryClientProvider client={client}><WordHistory language="EN" /></QueryClientProvider>;
  let screen!: ReactTestRenderer;
  const output = () => JSON.stringify(screen.toJSON());
  const buttons = () => screen.root.findAllByProps({accessibilityRole: 'button'});
  async function press(index: number) {
    await act(async () => { buttons()[index].props.onPress(); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
  }
  state.user = false;
  await act(async () => { screen = create(view()); });
  try {
    expect(screen.toJSON()).toBeNull();
    state.user = true;
    await act(async () => screen.update(view()));
    expect(output()).toContain('Word history');
    expect(buttons()[0].props.style({pressed: true})[1].opacity).toBeLessThan(1);
    expect(state.history).not.toHaveBeenCalled();
    let fail!: (reason: Error) => void;
    state.history.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }))
      .mockResolvedValueOnce({events: [{id: '1', at: '2026-01-01', entry: 'orbit', kind: 'INSPECTED', source: 'READER'}]})
      .mockResolvedValueOnce({events: []});
    await press(0);
    expect(output()).toContain('Loading history');
    await act(async () => {
      fail(new Error('unavailable'));
      await new Promise(resolve => setTimeout(resolve, 5));
    });
    expect(output()).toContain('Try again');
    state.dark = true;
    await press(1);
    expect(output()).toContain('Looked up');
    expect(output()).toContain('light');
    await press(1);
    expect(state.history).toHaveBeenLastCalledWith('EN', 'orbit', 0);
    expect(output()).toContain('All words');
    expect(output()).toContain('No encounters yet.');
  } finally {
    await act(async () => screen.unmount());
    client.clear();
  }
});
