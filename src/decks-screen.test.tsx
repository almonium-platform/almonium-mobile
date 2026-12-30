import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import './i18n';
import DecksScreen from '../app/decks';

const api = vi.hoisted(() => ({
  decks: vi.fn(), deckCount: vi.fn(), deckPage: vi.fn(), saveDeck: vi.fn(), createCard: vi.fn(),
}));
vi.mock('@/src/api', () => ({ api }));
vi.mock('@/src/auth-context', () => ({ useAuth: () => ({
  firebaseUser: {uid: 'learner'}, profile: {learners: [{language: 'ES', active: true}], fluentLangs: ['EN']},
}) }));
vi.mock('@/components/loading-mark', () => ({ LoadingMark: 'Spinner' }));
vi.mock('react-native', () => ({
  Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View',
}));
vi.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
vi.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
vi.mock('expo-router', () => ({ useLocalSearchParams: () => ({language: 'ES'}) }));
vi.mock('@/src/languages', () => ({ languageName: () => 'Spanish' }));
vi.mock('@/src/theme', () => ({ useTheme: () => ({colors: {}}), createThemedStyles: () => () => ({}) }));
vi.mock('@/components/sheet', () => ({ Sheet: 'Sheet' }));
vi.mock('@/components/ui', () => ({
  Button: 'Button', Field: 'Field', Title: 'Title', Body: 'Body', SectionLabel: 'SectionLabel',
}));

const library = {
  saved: [], active: true, catalogue: {
    starters: [{title: 'Greetings', rules: {function: ['greet']}}],
    facets: [{id: 'function', name: 'Conversation', options: [{id: 'greet', name: 'Greeting'}]}],
  },
};

async function renderDecks() {
  const client = new QueryClient({defaultOptions: { queries: {retry: false} }});
  let screen!: ReactTestRenderer;
  await act(async () => { screen = create(<QueryClientProvider client={client}><DecksScreen /></QueryClientProvider>); });
  const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
  const press = async (text: string) => {
    await act(async () => {
      let control = screen.root.findAll(node => node.children.length === 1 && node.children[0] === text).at(-1)!;
      while (!control.props.onPress && control.parent) control = control.parent;
      control.props.onPress();
    });
    await settle();
  };
  await settle();
  return {press, screen, close: () => act(() => { screen.unmount(); client.clear(); })};
}

it('replaces an offline deck spinner with a message and loads the decks on reconnect', async () => {
  api.decks.mockResolvedValue(library);
  onlineManager.setOnline(false);
  const {screen, close} = await renderDecks();
  try {
    expect(JSON.stringify(screen.toJSON())).toContain('You’re offline.');
    expect(JSON.stringify(screen.toJSON())).not.toContain('Spinner');
    await act(async () => {
      onlineManager.setOnline(true);
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    expect(JSON.stringify(screen.toJSON())).toContain('Greetings');
  } finally {
    await close();
    onlineManager.setOnline(true);
    api.decks.mockClear();
  }
});

it('opens the selected language, previews a rule, keeps a revealed sense and saves the deck', async () => {
  api.decks.mockResolvedValue(library);
  api.deckPage.mockResolvedValue({total: 1, kept: [], items: [
    {word: 'hola', key: 'hello', pos: 'INTJ', definition: 'un saludo', translation: 'hello', example: '¡Hola, Ana!'},
  ]});
  api.saveDeck.mockResolvedValue({...library.catalogue.starters[0], id:'mine'});
  api.createCard.mockResolvedValue(undefined);
  const {press, screen, close} = await renderDecks();
  expect(JSON.stringify(screen.toJSON())).not.toContain('Spanish');
  await press('Greetings');
  expect(api.deckPage).toHaveBeenCalledWith('ES', 'EN', {function: ['greet']}, 0);
  await press('Edit filters');
  await press('See matches');
  await press('Save deck');
  expect(api.saveDeck).toHaveBeenCalledWith('ES', library.catalogue.starters[0]);
  await press('Practise');
  expect(JSON.stringify(screen.toJSON())).not.toContain('un saludo');
  await press('Show meaning');
  expect(JSON.stringify(screen.toJSON())).toContain('un saludo');
  await press('Keep for review');
  expect(api.createCard).toHaveBeenCalledWith(expect.objectContaining({language: 'ES', senseKey: 'hello'}));
  await press('Finish');
  expect(JSON.stringify(screen.toJSON())).toContain('Kept');
  await close();
});

it('offers a retry after an error and shows an empty result without practice controls', async () => {
  api.decks.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(library);
  api.deckPage.mockResolvedValue({total: 0, kept: [], items: []});
  const {press, screen, close} = await renderDecks();
  await press('Try again');
  await press('Greetings');
  expect(JSON.stringify(screen.toJSON())).toContain('No meanings match yet');
  expect(JSON.stringify(screen.toJSON())).not.toContain('Practise');
  await close();
});

it('counts all words and meanings for the current filters and clears the count with them', async () => {
  api.decks.mockResolvedValue(library);
  api.deckPage.mockResolvedValue({total: 0, kept: [], items: []});
  api.deckCount.mockResolvedValueOnce({words: 1, meanings: 2}).mockResolvedValueOnce({words: 0, meanings: 0})
    .mockRejectedValueOnce(new Error('offline'));
  const {press, screen, close} = await renderDecks();
  const waitForCount = async () => {
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 280)); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
  };
  const text = () => JSON.stringify(screen.toJSON());
  await press('Greetings');
  await press('Edit filters');
  expect(text()).toContain('Counting…');
  await waitForCount();
  expect(api.deckCount).toHaveBeenCalledWith('ES', {function: ['greet']}, expect.any(AbortSignal));
  expect(text()).toContain('1 word · 2 meanings');
  await press('Clear all');
  expect(text()).not.toContain('1 word · 2 meanings');
  await press('Conversation');
  await press('Greeting');
  await waitForCount();
  expect(text()).toContain('0 words · 0 meanings');
  await press('Clear all');
  await press('Greeting');
  await waitForCount();
  expect(text()).toContain('Count unavailable');
  await press('See matches');
  expect(text()).not.toContain('Count unavailable');
  await close();
});
