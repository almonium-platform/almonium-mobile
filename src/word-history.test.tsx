import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {act, create, type ReactTestRenderer} from 'react-test-renderer';
import {expect, it, vi} from 'vitest';

import {WordHistory} from '@/components/word-history';

const state = vi.hoisted(() => ({user: true, dark: false, history: vi.fn()}));
vi.mock('@/components/loading-mark', () => ({ LoadingMark: 'Spinner' }));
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

it('expands a long encounter without opening another word', async () => {
  state.user = true;
  state.dark = true;
  const client = new QueryClient();
  const context = 'The moon shone. '.repeat(14) + 'It stayed in orbit for years.';
  state.history.mockResolvedValueOnce({events: [{id: '2', at: '2026-01-01', entry: 'orbit', context, kind: 'INSPECTED', source: 'READER'}]});
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<QueryClientProvider client={client}><WordHistory language="EN" entry="orbit" /></QueryClientProvider>);
  });
  try {
    const buttons = () => screen.root.findAllByProps({accessibilityRole: 'button'});
    const output = () => JSON.stringify(screen.toJSON());
    await act(async () => { buttons()[0].props.onPress(); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
    expect(output()).toContain('Full context');
    expect(output()).not.toContain('moon');
    expect(buttons()[1].props.style({pressed: true})[1].opacity).toBeLessThan(1);
    await act(async () => { buttons()[1].props.onPress(); });
    expect(buttons()[1].props.accessibilityState.expanded).toBe(true);
    expect(output()).toContain('moon');
    await act(async () => { buttons()[1].props.onPress(); });
    expect(output()).not.toContain('moon');
  } finally {
    await act(async () => screen.unmount());
    client.clear();
  }
});
