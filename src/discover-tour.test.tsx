import { Platform } from 'react-native';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';

import { InlineTranslation } from '@/components/inline-translation';
import { AffixGuide } from '@/components/affix-guide';
import { ReaderWordHeading } from '@/components/reader-word-heading';
import LookupScreen from '../app/(tabs)/lookup';
import { parseBookExamples } from './book-examples';
import { parseDiscoverLookup } from './discover';

// Keep the screen, query lifecycle, translations and response parser real. The native host
// primitives and device services have no implementation in the Node test environment.
const route = vi.hoisted(() => ({
  text: '', language: '', level: '', lead: '', response: {}, recognized: false, premium: false,
  openURL: vi.fn(), grammar: vi.fn(), allowance: vi.fn(), resolveWord: vi.fn(), cached: vi.fn(), translate: vi.fn(), translations: vi.fn(),
  // What the book-sentence question answers (null: it fails), what it was asked, and where the screen went.
  examples: { senses: [] } as unknown, asked: [] as string[][], pushed: [] as unknown[], notices: [] as unknown[],
}));
vi.mock('expo-router', () => ({
  useFocusEffect: () => {}, useLocalSearchParams: () => route, router: { push: (to: unknown) => route.pushed.push(to) },
}));
vi.mock('@/src/notice-context', () => ({ useNotice: () => (notice: unknown) => route.notices.push(notice) }));
vi.mock('@/components/loading-mark', () => ({ LoadingMark: 'Spinner' }));
vi.mock('react-native', () => ({
  Text: 'Text', TextInput: 'TextInput', View: 'View', Pressable: 'Pressable', ScrollView: 'ScrollView',
  Linking: {openURL: route.openURL}, Keyboard: { dismiss: () => {} }, Platform: { get OS() { return 'ios'; } },
}));
const storage = vi.hoisted(() => new Map<string, string>());
const removeItem = vi.hoisted(() => vi.fn(async (key: string) => { storage.delete(key); }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {
  getItem: async (key: string) => storage.get(key) ?? null,
  setItem: async (key: string, value: string) => { storage.set(key, value); },
  removeItem,
} }));
vi.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
const audio = vi.hoisted(() => ({ create: vi.fn(), speak: vi.fn(), stop: vi.fn(async () => {}) }));
vi.mock('expo-audio', () => ({ createAudioPlayer: audio.create, setAudioModeAsync: async () => {} }));
vi.mock('expo-speech', () => ({ speak: audio.speak, stop: audio.stop, getAvailableVoicesAsync: async () => [
  { language: 'en-US', identifier: 'us' }, { language: 'en-GB', identifier: 'gb' },
] }));
vi.mock('@/components/google-translate-credit', () => ({ GoogleTranslateCredit: () => 'Google Translate' }));
vi.mock('@/components/app-header', () => ({ AppHeader: () => null }));
vi.mock('@/components/entry-draft', () => ({ EntryDraft: () => null }));
vi.mock('@/components/paywall-modal', () => ({ PaywallModal: 'PaywallModal' }));
vi.mock('@/components/ui', () => ({ Button: 'Button', SectionLabel: 'Text' }));
vi.mock('@/src/theme', () => ({ useTheme: () => ({ colors: {} }), createThemedStyles: () => () => ({}) }));
vi.mock('@/src/target-language', () => ({
  useTargetLanguage: () => ({ language: route.language, activeLanguages: [route.language], chooseLanguage: vi.fn() }),
}));
vi.mock('@/src/auth-context', () => ({
  useAuth: () => ({ profile: { premium: route.premium, uiPreferences: {learning: {senseLead: route.lead}},
    learners: [{ language: route.language, active: true, selfReportedLevel: route.level }], fluentLangs: [] } }),
}));
vi.mock('@/src/analytics', () => ({ trackFirst: () => {} }));
vi.mock('@/src/config', () => ({ config: { apiBaseUrl: 'http://localhost', webBaseUrl: 'https://almonium.com' } }));
vi.mock('@/src/api', () => ({ ApiError: class extends Error {}, api: {
  translatePassage: async (...args: unknown[]) => route.translate(...args) ?? [],
  grammarTranslation: route.grammar,
  senseTranslations: route.translations,
  resolvePassage: async () => route.cached() ?? {status: 'unresolved'},
  contextAllowance: route.allowance,
  requestResolution: route.resolveWord,
  formations: async (language: string, word: string) => language === 'EN' && word === 'unkind'
    ? [{form: 'un-', kind: 'prefix', base: 'kind', baseAvailable: false}] : [],
  affixes: async (language: string) => language === 'EN' ? [{
    language: 'en', kind: 'suffix', form: '-ness', variants: [], caution: 'Watch the spelling.',
    patterns: [{baseClass: 'adjective', resultClass: 'noun', meaning: 'A quality', productivity: 'Works with many adjectives.',
      examples: [{base: 'happy', word: 'happiness', baseAvailable: true, wordAvailable: false, gloss: 'the state of being happy'}]}],
  }] : [],
  recognizesEntry: async (text: string, language: string) => {
    expect([text, language]).toEqual([route.text, route.language]);
    return route.recognized;
  },
  discover: async (word: string, language: string, _translation: string, context?: string, requestEntry = true) => {
    if (!context && !requestEntry && word === 'down') return parseDiscoverLookup({entry: 'down', language, senses: [
      {index: 1, headword: 'down', definition: 'towards a lower place'},
    ]});
    if (context) expect(context).toBe(route.text);
    else expect([word, language]).toEqual([route.text || (route.response as {entry: string}).entry, route.language]);
    return parseDiscoverLookup(route.response);
  },
  bookExamples: async (entry: string, language: string) => {
    route.asked.push([entry, language]);
    if (route.examples === null) throw new Error('unavailable');
    return parseBookExamples(route.examples);
  },
  publicBook: async (slug: string) => {
    if (slug === 'gone') throw new Error('Not found');
    return { id: '01a213b0-897b-713a-8b51-cdd973bdb973', language: 'EN', title: 'Anne of Green Gables', editionSlug: slug };
  },
} }));

function visible(node: ReactTestInstance | string): string {
  if (typeof node === 'string') return node;
  return node.children.map(visible).join(node.type.toString() === 'Text' ? '' : ' ');
}

async function renderSheet(response: {entry: string; language: string; senses: unknown[]}, expectedSounds?: string[]) {
  Object.assign(route, { text: response.entry, language: response.language, response });
  const client = new QueryClient();
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<QueryClientProvider client={client}><LookupScreen /></QueryClientProvider>);
  });
  try {
    const find = (testID: string) => screen.root.findAllByProps({ testID });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    expect(find('word-sheet'), response.entry).toHaveLength(1);
    expect(find('entry-jump'), response.entry).toHaveLength(0);
    expect(find('sense'), response.entry).toHaveLength(response.senses.length);
    const result = {
      entry: response.entry, title: visible(find('headword')[0]), sheet: visible(find('word-sheet')[0]),
      matches: find('usage-match').map(visible),
      readings: find('reading').map(visible), words: find('word-details').map(visible), senses: [] as string[],
    };
    const checkSound = (sense: number) => {
      if (!expectedSounds) return;
      const selected = find('reading').filter(node => node.props.accessibilityState.selected);
      expect(selected.map(visible)).toEqual([expect.stringContaining(expectedSounds[sense])]);
    };
    checkSound(0);
    for (let i = 0; i < response.senses.length; i++) {
      await act(async () => { find('sense')[i].props.onPress(); });
      checkSound(i);
      result.senses.push(visible(find('sense')[i]));
    }
    return result;
  } finally {
    await act(async () => screen.unmount());
    client.clear();
  }
}

it('restores recent lookups, removes one without opening it and clears the rest across visits', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  storage.clear();
  const client = new QueryClient();
  let screen!: ReactTestRenderer;
  async function visit(text: string, language = 'EN') {
    await act(async () => screen?.unmount());
    client.clear();
    Object.assign(route, {text, language, response: {entry: text || 'book', language, senses: []}});
    await act(async () => { screen = create(<QueryClientProvider client={client}><LookupScreen /></QueryClientProvider>); });
  }
  const press = (label: string) => act(async () => {
    screen.root.find(node => !!node.props.onPress && visible(node) === label).props.onPress();
  });
  const history = 'Looked up earlier';
  try {
    await visit('page');
    await visit('book');
    expect(visible(screen.root)).not.toContain(history);
    await visit('', 'FR');
    expect(visible(screen.root)).not.toContain(history);
    await visit('');
    expect(visible(screen.root)).toContain(history);
    await act(async () => screen.root.findByProps({accessibilityLabel: 'Remove page'}).props.onPress());
    expect(screen.root.find(node => !!node.props.onSubmitEditing).props.value).toBe('');
    expect(screen.root.findAllByProps({accessibilityLabel: 'Remove page'})).toHaveLength(0);
    await visit('');
    expect(screen.root.findAllByProps({accessibilityLabel: 'Remove page'})).toHaveLength(0);
    await press('book');
    expect(screen.root.find(node => !!node.props.onSubmitEditing).props.value).toBe('book');
    expect(visible(screen.root)).not.toContain(history);
    await act(async () => screen.root.findByProps({accessibilityLabel: 'Clear lookup'}).props.onPress());
    expect(visible(screen.root)).toContain(history);
    removeItem.mockRejectedValueOnce(new Error('Storage unavailable'));
    await press('Clear history');
    expect(visible(screen.root)).toContain(history);
    expect(route.notices.pop()).toMatchObject({tone: 'error'});
    await press('Clear history');
    expect(visible(screen.root)).not.toContain(history);
    await visit('');
    expect(visible(screen.root)).not.toContain(history);
  } finally {
    await act(async () => screen?.unmount());
    client.clear();
    storage.clear();
  }
});

it.each(['book', 'two words', 'a '.repeat(120).trim()])('keeps offline input editable and submits %s from the keyboard after reconnect', async text => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  Object.assign(route, {text: '', language: 'EN', response: {entry: text, language: 'EN', senses: []}});
  const client = new QueryClient();
  let screen!: ReactTestRenderer;
  onlineManager.setOnline(false);
  try {
    await act(async () => { screen = create(<QueryClientProvider client={client}><LookupScreen /></QueryClientProvider>); });
    const field = () => screen.root.find(node => !!node.props.onSubmitEditing);
    expect(field().props.submitBehavior).toBe('blurAndSubmit');
    await act(async () => field().props.onChangeText(text));
    await act(async () => field().props.onSubmitEditing());
    expect(visible(screen.root)).toContain('You’re offline.');
    expect(visible(screen.root)).not.toContain('Opening the entry…');
    expect(screen.root.findByProps({accessibilityLabel: 'Look up'}).props.disabled).toBe(false);
    expect(client.getMutationCache().getAll()).toHaveLength(0);
    await act(async () => onlineManager.setOnline(true));
    expect(visible(screen.root)).not.toContain('You’re offline.');
    expect(field().props.value).toBe(text);
    route.text = text;
    await act(async () => field().props.onSubmitEditing());
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    expect(visible(screen.root)).toContain(text === 'book' ? 'book' : 'Your sentence');
  } finally {
    await act(async () => screen.unmount());
    onlineManager.setOnline(true);
    client.clear();
  }
});

it.each([
  ['A2', 'level', 'Translations'], ['B2', 'level', 'Definitions'],
  ['B2', 'translation', 'Translations'], ['A2', 'definition', 'Definitions'],
])('switches meaning order without moving the chosen sense (%s, %s)', async (level, lead, initial) => {
  Object.assign(route, {text: 'bank', language: 'EN', level, lead, response: {entry: 'bank', language: 'EN', senses: [
    {index: 1, headword: 'bank', translations: ['банк'], definition: 'financial institution'},
    {index: 2, headword: 'bank', translations: ['берег'], definition: 'land along a river'},
    {index: 3, headword: 'bank', definition: 'a raised slope'},
  ]}});
  const client = new QueryClient();
  let screen!: ReactTestRenderer;
  try {
    await act(async () => { screen = create(<QueryClientProvider client={client}><LookupScreen /></QueryClientProvider>); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    const senses = () => screen.root.findAllByProps({testID: 'sense'});
    const mode = (label: string) => screen.root.find(node => String(node.type) === 'Pressable' && visible(node) === label);
    expect(mode(initial).props.accessibilityState.selected).toBe(true);
    await act(async () => senses()[1].props.onPress());
    for (const label of ['Definitions', 'Translations']) {
      await act(async () => mode(label).props.onPress());
      expect(senses()[1].props.accessibilityState.selected).toBe(true);
      const copy = visible(senses()[1]);
      expect(copy).toContain('берег');
      expect(copy).toContain('land along a river');
      expect(copy.indexOf('берег') < copy.indexOf('land along a river')).toBe(label === 'Translations');
      expect(visible(senses()[2])).toContain('a raised slope');
    }
  } finally {
    Object.assign(route, {level: '', lead: ''});
    await act(async () => screen.unmount());
    client.clear();
  }
});

it('reveals just the requested Ukrainian definition without changing the selected sense', async () => {
  Object.assign(route, {text: 'dawn', language: 'EN', response: {
    entry: 'dawn', language: 'EN', translationLanguage: 'UK', provider: 'lexicon', senses: [
      {index: 1, headword: 'dawn', translations: ['світанок'], definition: 'the first light'},
      {index: 2, headword: 'dawn', definition: 'the beginning of something'},
    ],
  }});
  route.translate.mockReset().mockResolvedValue(['початок чогось']);
  const client = new QueryClient();
  let screen!: ReactTestRenderer;
  try {
    await act(async () => { screen = create(<QueryClientProvider client={client}><LookupScreen /></QueryClientProvider>); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    const buttons = () => screen.root.findAll(node => String(node.type) === 'Pressable' && visible(node).trim() === 'Українською');
    const first = () => screen.root.findAllByProps({testID: 'sense'})[0];
    await act(async () => first().props.onPress());
    expect(route.translate).not.toHaveBeenCalled();
    expect(buttons()).toHaveLength(2);
    const event = {stopPropagation: vi.fn()};
    await act(async () => buttons()[1].props.onPress(event));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(route.translate).toHaveBeenCalledExactlyOnceWith('EN', 'UK', ['the beginning of something'], 'discover');
    expect(visible(screen.root)).toContain('початок чогось');
    expect(visible(screen.root)).toContain('the beginning of something');
    expect(first().props.accessibilityState.selected).toBe(true);
    await act(async () => buttons()[1].props.onPress(event));
    expect(visible(screen.root)).not.toContain('початок чогось');
    await act(async () => buttons()[1].props.onPress(event));
    expect(route.translate).toHaveBeenCalledTimes(1);
  } finally {
    route.translate.mockReset();
    await act(async () => screen.unmount());
    client.clear();
  }
});

it('checks the public cache only for guests and clears the previous answer when the language changes', async () => {
  const lookup = parseDiscoverLookup({entry: 'dawn', language: 'EN', translationLanguage: 'UK', provider: 'lexicon',
    senses: [{index: 1, headword: 'dawn', definition: 'the first light'}]});
  const signIn = vi.fn();
  const event = {stopPropagation: vi.fn()};
  const client = new QueryClient();
  const sheet = (target: string) => <QueryClientProvider client={client}>
    <InlineTranslation lookup={{...lookup, translationLanguage: target}} text={lookup.senses[0].definition} onSignIn={signIn} />
  </QueryClientProvider>;
  let screen!: ReactTestRenderer;
  route.translate.mockReset().mockResolvedValueOnce(['перше світло']).mockResolvedValueOnce([]);
  try {
    await act(async () => { screen = create(sheet('UK')); });
    const buttons = () => screen.root.findAll(node => String(node.type) === 'Pressable');
    const open = async () => {
      await act(async () => buttons()[0].props.onPress(event));
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    };
    await open();
    expect(route.translate).toHaveBeenCalledExactlyOnceWith('EN', 'UK', ['the first light'], 'cache');
    expect(visible(screen.root)).toContain('перше світло');
    await act(async () => screen.update(sheet('DE')));
    expect(visible(screen.root)).not.toContain('перше світло');
    await open();
    expect(route.translate).toHaveBeenLastCalledWith('EN', 'DE', ['the first light'], 'cache');
    expect(visible(buttons()[1])).toContain('Sign in to translate with Google');
    await act(async () => buttons()[1].props.onPress(event));
    expect(signIn).toHaveBeenCalledOnce();
    await act(async () => screen.update(sheet('EN')));
    expect(buttons()).toHaveLength(0);
  } finally {
    route.translate.mockReset();
    await act(async () => screen.unmount());
    client.clear();
  }
});

it('shows a saved whole-text breakdown with a single row per expression without requesting another analysis', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const text = 'A river bank opposite the bank.';
  Object.assign(route, {text, language: 'EN', recognized: false, premium: false, response: {
    entry: 'bank', language: 'EN', senses: [{index: 1, headword: 'bank', definition: 'A financial institution'}],
  }});
  route.resolveWord.mockReset();
  route.translate.mockReset().mockResolvedValue(['Берег річки навпроти банку.']);
  route.translations.mockReset().mockResolvedValue({shore: ['берег', 'узбережжя']});
  route.cached.mockReturnValue({status: 'completed', sentences: [{text, analysis: {
    label: 'A description of a location', explanation: 'This phrase has no finite verb.',
    groups: [{label: 'Location', text: 'opposite the bank'}],
  }, units: [
    {headword: 'riverbank', parts: [[2, 7], [8, 12]], status: 'matched', senseId: 'shore', definition: 'Land by water'},
    {headword: 'bank', parts: [[26, 30]], status: 'matched', senseId: 'finance', definition: 'A financial institution'},
  ]}]});
  const client = new QueryClient();
  const scrollTo = vi.fn();
  let screen!: ReactTestRenderer;
  try {
    await act(async () => { screen = create(<QueryClientProvider client={client}><LookupScreen /></QueryClientProvider>, {
      createNodeMock: element => element.type === 'ScrollView' ? {scrollTo} : null,
    }); });
    for (let i = 0; i < 3; i++) await act(async () => { await new Promise(resolve => setTimeout(resolve, 12)); });
    const toggle = screen.root.find(node => String(node.type) === 'Pressable' && visible(node).includes('Hide breakdown'));
    expect(toggle.props.accessibilityState.expanded).toBe(true);
    expect(visible(screen.root)).toContain('This phrase has no finite verb.');
    await act(async () => toggle.props.onPress());
    expect(visible(screen.root)).not.toContain('This phrase has no finite verb.');
    expect(visible(toggle)).toContain('Show full breakdown');
    await act(async () => toggle.props.onPress());
    expect(visible(screen.root)).toContain('This phrase has no finite verb.');
    expect(visible(screen.root)).toContain('Location');
    expect(visible(screen.root).indexOf('How the sentence works')).toBeLessThan(visible(screen.root).indexOf('Words and phrases'));
    expect(visible(screen.root)).toContain('river bank');
    expect(visible(screen.root)).toContain('Land by water');
    expect(visible(screen.root)).toContain('A financial institution');
    expect(route.translations).not.toHaveBeenCalled();
    const mode = (label: string) => screen.root.find(node => String(node.type) === 'Pressable' && visible(node) === label);
    await act(async () => mode('Translations').props.onPress());
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 15)); });
    expect(visible(screen.root)).toContain('берег, узбережжя');
    expect(visible(screen.root)).toContain('A financial institution');
    expect(visible(screen.root)).toContain('No translation available');
    await act(async () => mode('Definitions').props.onPress());
    expect(visible(screen.root)).toContain('Land by water');
    await act(async () => mode('Translations').props.onPress());
    expect(route.translations).toHaveBeenCalledExactlyOnceWith('EN', 'UK', ['shore', 'finance']);
    expect(visible(screen.root)).toContain('Берег річки навпроти банку.');
    expect(route.translate).toHaveBeenCalledExactlyOnceWith('EN', 'UK', [text]);
    const bank = screen.root.find(node => String(node.type) === 'Pressable' && visible(node).startsWith('bank'));
    await act(async () => bank.props.onPress());
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 15)); });
    expect(toggle.props.accessibilityState.expanded).toBe(true);
    expect(visible(screen.root)).toContain('This phrase has no finite verb.');
    expect(visible(screen.root)).toContain('берег, узбережжя');
    expect(scrollTo).not.toHaveBeenCalled();
    screen.root.findByProps({testID: 'word-sheet'}).props.onLayout({nativeEvent: {layout: {y: 800}}});
    const jump = screen.root.find(node => String(node.type) === 'Pressable' && visible(node).trim() === 'Open dictionary entry · bank');
    await act(async () => jump.props.onPress());
    expect(scrollTo).toHaveBeenCalledWith({y: 788, animated: true});
    expect(route.resolveWord).not.toHaveBeenCalled();
  } finally {
    route.cached.mockReset();
    route.translate.mockReset();
    await act(async () => screen?.unmount());
    client.clear();
    vi.unstubAllGlobals();
  }
});

it('translates for Free members only on tap and retries without analyzing senses', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const sentences = ['I sat on the bank.', 'The bank was closed.'];
  Object.assign(route, {text: sentences.join(' '), language: 'EN', recognized: false, premium: false});
  route.resolveWord.mockReset();
  const result = Promise.withResolvers<string[]>();
  route.translate.mockReset().mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('offline'))
    .mockReturnValueOnce(result.promise);
  const client = new QueryClient();
  let screen!: ReactTestRenderer;
  const settle = async () => {
    for (let i = 0; i < 3; i++) await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
  };
  try {
    await act(async () => { screen = create(<QueryClientProvider client={client}><LookupScreen /></QueryClientProvider>); });
    await settle();
    expect(route.translate).toHaveBeenCalledExactlyOnceWith('EN', 'UK', sentences);
    const tap = async () => {
      const button = screen.root.find(node => String(node.type) === 'Pressable' && visible(node).includes('Translate into'));
      await act(async () => button.props.onPress());
      await settle();
    };
    await tap();
    expect(visible(screen.root)).toContain('Translation unavailable');
    await tap();
    expect(route.translate).toHaveBeenLastCalledWith('EN', 'UK', sentences, 'discover');
    expect(screen.root.findByProps({ accessibilityLabel: 'Translating…' }).type).toBe('Spinner');
    expect(visible(screen.root)).not.toContain('Translate into');
    await act(async () => result.resolve(['Я сидів на березі.', 'Банк був зачинений.']));
    await settle();
    expect(visible(screen.root)).toContain('Банк був зачинений.');
    expect(visible(screen.root)).toContain('Google Translate');
    expect(route.resolveWord).not.toHaveBeenCalled();
  } finally {
    route.translate.mockReset();
    await act(async () => screen?.unmount());
    client.clear();
    vi.unstubAllGlobals();
  }
});

for (const plan of ['Free', 'exhausted', 'Premium']) {
  it('asks for the tapped word in context on ' + plan, async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const passage = '🙂 I read and read.';
    const sense = {index: 1, headword: 'read', translations: ['read'], definition: 'to follow written words'};
    const senses = plan === 'exhausted' ? [] : plan === 'Free' ? [sense] : [sense, {...sense, index: 2, definition: 'to understand'}];
    const response = {entry: 'read', language: 'EN', senses};
    Object.assign(route, {text: passage, language: 'EN', response, recognized: false, premium: plan === 'Premium'});
    route.allowance.mockReset().mockResolvedValue({premium: false, remaining: plan === 'Free' ? 2 : 0});
    route.resolveWord.mockReset().mockImplementation(async () => {
      route.response = {...response, resolutionStatus: 'matched'};
    });
    const client = new QueryClient();
    let screen!: ReactTestRenderer;
    const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    try {
      await act(async () => {
        screen = create(<QueryClientProvider client={client}><LookupScreen /></QueryClientProvider>);
      });
      await settle();
      await settle();
      const token = screen.root.findAll(node => String(node.type) === 'Pressable' && visible(node) === 'read')[1];
      await act(async () => token.props.onPress());
      await settle();
      const sheet = () => screen.root.findByProps({testID: 'word-sheet'});
      if (plan === 'Premium') {
        expect(sheet().findAllByProps({testID: 'sense'}).every(row => !row.props.accessibilityState.selected)).toBe(true);
        expect(visible(sheet())).toContain('Choose a meaning to save.');
      }
      const request = async () => {
        const action = sheet().find(node => String(node.type) === 'Button' && /attempt|mean here/.test(visible(node)));
        await act(async () => action.props.onPress());
        await settle();
      };
      expect(route.allowance).not.toHaveBeenCalled();
      expect(route.resolveWord).not.toHaveBeenCalled();
      const openMenu = async () => {
        await act(async () => sheet().findByProps({accessibilityLabel: 'More word actions'}).props.onPress());
        return sheet().find(node => String(node.type) === 'Pressable' && visible(node) === 'Check meaning in context');
      };
      if (plan === 'Free') {
        expect(visible(sheet())).not.toContain('Find meaning in context');
        expect(visible(sheet())).not.toContain('Find the meaning in this sentence');
        const check = await openMenu();
        expect(route.allowance).not.toHaveBeenCalled();
        await act(async () => check.props.onPress());
        await settle();
      } else {
        expect(visible(sheet())).toContain('What does “read” mean here?');
        await request();
      }
      if (plan === 'Premium') expect(route.allowance).not.toHaveBeenCalled();
      else {
        expect(route.allowance).toHaveBeenCalledOnce();
        expect(route.resolveWord).not.toHaveBeenCalled();
        if (plan === 'exhausted') {
          const link = sheet().find(node => node.props.accessibilityRole === 'link' && visible(node) === 'See Premium');
          await act(async () => link.props.onPress());
          expect(screen.root.findByProps({context: 'word-context'}).props.visible).toBe(true);
          return;
        }
        await request();
      }
      expect(route.resolveWord).toHaveBeenCalledExactlyOnceWith('EN', passage, 'read', 13);
      expect(visible(sheet())).toContain('In this sentence');
      expect(visible(sheet())).toContain('to follow written words');
      expect(sheet().findAllByProps({testID: 'sense'})[0].props.accessibilityState.selected).toBe(true);
      const check = await openMenu();
      await act(async () => check.props.onPress());
      expect(visible(sheet())).toContain('to follow written words');
      expect(route.resolveWord).toHaveBeenCalledOnce();
    } finally {
      route.premium = false;
      await act(async () => screen.unmount());
      client.clear();
    }
  });
}

it('renders every usage parent with its own word, sound and selected meaning', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const entry = 'marry into the aristocracy';
  const parent = (headword: string, definition: string, ipa: string) => ({
    entry, language: 'EN', provider: 'lexicon',
    senses: [{index: 1, headword, partOfSpeech: headword === 'marry into' ? 'VERB' : 'NOUN', definition, collocations: [entry]}],
    pronunciations: [{variety: 'en-US', ipa, senses: [1]}],
  });
  const response = {...parent('marry into', 'join a family', '/mæɹi/'),
    additionalEntries: [parent('aristocracy', 'a social class', '/æɹ/')]};
  Object.assign(route, {text: entry, language: 'EN', recognized: true, response});
  const client = new QueryClient();
  const scrollTo = vi.fn();
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<QueryClientProvider client={client}><LookupScreen /></QueryClientProvider>, {
      createNodeMock: element => element.type === 'ScrollView' ? {scrollTo} : null,
    });
  });
  try {
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    const sheets = screen.root.findAllByProps({testID: 'word-sheet'});
    const jumps = screen.root.findAllByProps({testID: 'entry-jump'});
    expect(jumps.map(visible)).toEqual(['marry into · verb', 'aristocracy · noun']);
    for (const [index, y] of [[1, 942], [0, 150], [1, 1056]]) {
      sheets[index].props.onLayout({nativeEvent: {layout: {y}}});
      jumps[index].props.onPress();
      expect(scrollTo).toHaveBeenLastCalledWith({y: y - 12, animated: true});
    }
    expect(sheets.map(sheet => visible(sheet.findByProps({testID: 'headword'})))).toEqual(['marry into', 'aristocracy']);
    expect(sheets.map(sheet => visible(sheet.findByProps({testID: 'usage-match'})))).toEqual([entry, entry]);
    expect(visible(sheets[0])).toContain('mæɹi');
    expect(visible(sheets[0])).not.toContain('a social class');
    expect(visible(sheets[1])).toContain('a social class');
    expect(visible(sheets[1])).not.toContain('mæɹi');
  } finally {
    await act(async () => screen.unmount());
    client.clear();
  }
});

it('highlights the usage under its noun when the query starts with an infinitive marker', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  route.recognized = true;
  const response = {
    entry: 'to marry into the royal family', matchedText: 'marry into the royal family', language: 'EN',
    senses: [{index: 1, headword: 'royal family', definition: 'the family of a monarch',
      collocations: ['the royal family', 'marry into the royal family']}],
  };
  const result = await renderSheet(response);
  expect(result.title).toBe('royal family');
  expect(result.matches).toEqual([response.matchedText]);
});

it.each(['marry into money', 'marry into sth'])('highlights %s under the parent sense', async phrase => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  route.recognized = true;
  const result = await renderSheet({
    entry: phrase.toUpperCase(), language: 'EN',
    senses: [{index: 1, headword: 'marry into', definition: 'join a family by marriage',
      frames: ['marry into sth'], collocations: ['marry into royalty', 'marry into money']}],
  });
  expect(result.title).toBe('marry into');
  expect(result.matches).toEqual([phrase]);
});

it('keeps the headword intact and puts the dotted spelling alongside the pronunciation', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  route.recognized = true;
  const sheet = {
    entry: 'record', language: 'EN', provider: 'lexicon',
    senses: [{ index: 1, headword: 'record', definition: 'an account' }],
    pronunciations: [{ variety: 'en-US', ipa: '/ˈɹɛk.ɚd/', senses: [1], syllables: [{text: 'rec', stress: 'primary'}, {text: 'ord'}] }],
  };
  const result = await renderSheet(sheet);
  expect(result.title).toContain('record');
  expect(result.readings[0]).toContain('rec·ord');
  expect(result.readings[0]).toContain('/ˈɹɛk.ɚd/');
});

it('links a reviewed split directly to the guide and leaves an unavailable base as text', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const client = new QueryClient();
  const open = vi.fn();
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<QueryClientProvider client={client}>
      <AffixGuide language="EN" word="unkind" open={open} />
    </QueryClientProvider>);
  });
  try {
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    const links = screen.root.findAllByProps({accessibilityRole: 'link'});
    expect(links.map(visible)).toEqual(['un-']);
    expect(visible(screen.root)).toContain('kind');
    links[0].props.onPress();
    expect(open).toHaveBeenCalledWith('un-');
    expect(client.getQueryData(['affixes', 'EN'])).toBeUndefined();
  } finally {
    await act(async () => screen.unmount());
    client.clear();
  }
});

it('opens a marked suffix directly as a guide and shows the changed spelling', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  Object.assign(route, {text: '-ness', language: 'EN'});
  const client = new QueryClient();
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<QueryClientProvider client={client}><LookupScreen /></QueryClientProvider>);
  });
  try {
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
    const guide = visible(screen.root.findByProps({testID: 'affix-guide'}));
    expect(guide).toContain('Works with many adjectives.');
    expect(guide).toContain('happy');
    expect(guide).toContain('happiness');
    const links = screen.root.findByProps({testID: 'affix-guide'}).findAllByProps({accessibilityRole: 'link'});
    expect(links.map(visible)).toEqual(['happy']);
    expect(screen.root.findAllByProps({testID: 'word-sheet'})).toHaveLength(0);
  } finally {
    await act(async () => screen.unmount());
    client.clear();
  }
});

it('plays an unrecorded second stress in a Free lookup without opening Premium', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  audio.speak.mockClear();
  const platform = vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
  const response = {
    entry: 'research', language: 'EN', provider: 'lexicon',
    senses: [{ index: 1, headword: 'research', definition: 'a study' }],
    pronunciations: ['/ɹɪ.ˈsɜːtʃ/', '/ˈɹiː.sɜːtʃ/'].map(ipa => ({variety: 'en-GB', ipa, senses: [1]})),
  };
  Object.assign(route, {text: response.entry, language: 'EN', response, premium: false, recognized: true});
  const client = new QueryClient();
  let screen!: ReactTestRenderer;
  await act(async () => { screen = create(<QueryClientProvider client={client}><LookupScreen /></QueryClientProvider>); });
  try {
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    const rows = screen.root.findAllByProps({ testID: 'reading' });
    expect(rows).toHaveLength(2);
    const press = (index: number) => rows[index].findByProps({accessibilityRole: 'button'}).props.onPress();
    await act(async () => press(0));
    await act(async () => press(1));
    expect(audio.speak).toHaveBeenCalledTimes(2);
    expect(audio.speak).toHaveBeenLastCalledWith('research', expect.objectContaining({language: 'en-GB', voice: 'gb'}));
    expect(screen.root.findAllByProps({visible: true})).toHaveLength(0);
  } finally {
    platform.mockRestore();
    await act(async () => screen.unmount());
    client.clear();
  }
});

it('keeps clips first in the guest reader, speaks the matched form and ignores stale clip failures', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  audio.speak.mockClear();
  const lookup = parseDiscoverLookup({
    entry: 'run', language: 'EN', senses: [{index: 1, headword: 'run', definition: 'move fast'}],
    contextGrammar: {label: 'Past simple', explanation: 'Ran describes a completed action.', verbForm: 'past'},
    pronunciations: ['en-US', 'en-GB'].map(variety => ({
      variety, ipa: '/ɹæn/', form: 'ran', matchesContext: true, senses: [1], clipUrl: '/clips/' + variety,
    })),
  });
  const play = vi.fn();
  const remove = vi.fn();
  const events: ((status: {playbackState: string}) => void)[] = [];
  audio.create.mockImplementation(() => ({
    play, remove, addListener: (_event: string, listener: typeof events[number]) => { events.push(listener); return { remove: vi.fn() }; },
  }));
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<ReaderWordHeading lookup={lookup} sense={lookup.senses[0]} preferred="en-GB" plainLetters={false} />);
  });
  try {
    const buttons = screen.root.findAllByProps({accessibilityRole: 'button'});
    expect(visible(screen.root)).not.toContain('word');
    expect(visible(screen.root)).toContain('Ran describes a completed action.');
    expect(buttons.map(button => visible(button).trim())).toEqual(['British', 'American']);
    await act(async () => buttons[0].props.onPress());
    expect(audio.create).toHaveBeenCalledWith({uri: 'http://localhost/clips/en-GB'});
    expect(play).toHaveBeenCalledOnce();
    await act(async () => buttons[1].props.onPress());
    expect(remove).toHaveBeenCalledOnce();
    await act(async () => events[0]({playbackState: 'failed'}));
    expect(audio.speak).not.toHaveBeenCalled();
    await act(async () => events[1]({playbackState: 'failed'}));
    expect(audio.speak).toHaveBeenCalledWith('ran', expect.objectContaining({language: 'en-US'}));
    await act(async () => audio.speak.mock.calls[0][1].onError());
    expect(visible(screen.root)).toContain('The clip could not be played');
  } finally {
    await act(async () => screen.unmount());
  }
});

it('uses device speech when a clip stalls and stops when the reader closes', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const lookup = parseDiscoverLookup({
    entry: 'maison', language: 'FR', senses: [{index: 1, headword: 'maison', definition: 'house'}],
    pronunciations: [{variety: 'fr-FR', ipa: '/mɛ.zɔ̃/', clipUrl: '/slow'}],
  });
  const remove = vi.fn();
  audio.speak.mockClear();
  audio.stop.mockClear();
  audio.create.mockReturnValue({play: vi.fn(), remove, addListener: () => ({remove: vi.fn()})});
  let screen!: ReactTestRenderer;
  vi.useFakeTimers();
  try {
    await act(async () => { screen = create(<ReaderWordHeading lookup={lookup} sense={lookup.senses[0]} plainLetters={false} />); });
    await act(async () => screen.root.findByProps({accessibilityRole: 'button'}).props.onPress());
    expect(audio.speak).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(4000); });
    expect(remove).toHaveBeenCalledOnce();
    expect(audio.speak).toHaveBeenCalledWith('maison', expect.objectContaining({language: 'fr-FR'}));
  } finally {
    await act(async () => screen.unmount());
    vi.useRealTimers();
  }
  expect(audio.stop).toHaveBeenCalledOnce();
});

it('shares identical pronunciation text and keeps both accent labels', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  route.recognized = true;
  const sound = {ipa: '/ˈhæ.pi/', senses: [1], syllables: [{text: 'hap', stress: 'primary'}, {text: 'py'}]};
  const sheet = {
    entry: 'happy', language: 'EN', provider: 'lexicon',
    senses: [{ index: 1, headword: 'happy', definition: 'pleased' }],
    pronunciations: [{...sound, variety: 'en-GB'}, {...sound, variety: 'en-US'}],
  };
  const result = await renderSheet(sheet);
  expect(result.sheet.split('hap·py')).toHaveLength(2);
  expect(result.sheet.split('/ˈhæ.pi/')).toHaveLength(2);
  expect(result.readings).toHaveLength(2);
});

it('opens on the saved sense and switches the highlighted sound on tap', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  route.recognized = true;
  const sheet = {
    entry: 'bass', language: 'EN', provider: 'lexicon',
    senses: [
      { index: 2, headword: 'bass', definition: 'a fish' },
      { index: 1, headword: 'bass', definition: 'a low sound' },
    ],
    pronunciations: [
      { variety: 'en-US', ipa: '/beɪs/', senses: [1] },
      { variety: 'en-US', ipa: '/bæs/', senses: [2], matchesContext: true },
    ],
  };
  await renderSheet(sheet, ['/bæs/', '/beɪs/']);
});

it('reveals a supplied dictionary example without a request and keeps the encountered sentence private', async () => {
  const lookup = parseDiscoverLookup({entry: 'dawn', language: 'EN', translationLanguage: 'UK', provider: 'lexicon',
    senses: [{index: 1, headword: 'dawn', examples: [{text: 'At dawn.', translation: 'На світанку.'}]}]});
  const example = lookup.senses[0].examples[0];
  const event = {stopPropagation: vi.fn()};
  const client = new QueryClient();
  let screen!: ReactTestRenderer;
  route.translate.mockReset().mockResolvedValueOnce(['Світає.']);
  try {
    await act(async () => {
      screen = create(<QueryClientProvider client={client}>
        <InlineTranslation lookup={lookup} text={example.text} supplied={example.translation} />
        <InlineTranslation lookup={lookup} text="Dawn breaks." privateContext />
      </QueryClientProvider>);
    });
    const buttons = screen.root.findAll(node => String(node.type) === 'Pressable');
    expect(visible(screen.root)).not.toContain('На світанку.');
    await act(async () => buttons[0].props.onPress(event));
    expect(visible(screen.root)).toContain('На світанку.');
    expect(visible(screen.root)).not.toContain('Google Translate');
    expect(route.translate).not.toHaveBeenCalled();
    await act(async () => buttons[1].props.onPress(event));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    expect(route.translate).toHaveBeenCalledExactlyOnceWith('EN', 'UK', ['Dawn breaks.'], 'reader');
    expect(visible(screen.root)).toContain('Світає.');
  } finally {
    route.translate.mockReset();
    await act(async () => screen.unmount());
    client.clear();
  }
});

it('shows book sentences under the sense each shows and opens the reader at a tapped one', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const book = { editionSlug: 'anne-b1', title: 'Anne of Green Gables', author: 'L. M. Montgomery', cefrLevel: 'B1', editionType: 'adaptation' };
  const sentence = { text: 'All kinds of mornings are interesting.', wordStart: 4, wordEnd: 9, chapterSequence: 4, book };
  Object.assign(route, {
    text: 'kind', language: 'EN', recognized: true, asked: [], pushed: [], notices: [],
    response: {
      entry: 'kind', language: 'EN', translationLanguage: 'UK', provider: 'lexicon',
      senses: [
        { index: 1, key: 'sort', headword: 'kind', definition: 'a sort of thing' },
        { index: 2, key: 'gentle', headword: 'kind', definition: 'gentle and caring' },
        { index: 3, key: 'payment', headword: 'kind', definition: 'goods, not money' },
      ],
    },
    examples: { entry: 'kind', language: 'EN', senses: [
      { senseKey: 'sort', examples: [
        sentence,
        { ...sentence, text: 'It had some kind of authority.', wordStart: 12, wordEnd: 16, chapterSequence: 11,
          book: { ...book, editionSlug: 'alice', title: 'Alice’s Adventures in Wonderland', author: 'Lewis Carroll', editionType: 'original' } },
        { ...sentence, text: 'A kind of intuition.', wordStart: 2, wordEnd: 6, book: { ...book, editionSlug: 'gone', editionType: 'machine_translation' } },
      ] },
      { senseKey: 'gentle', examples: [{ ...sentence, text: 'Thank you for your kind visit.', wordStart: 19, wordEnd: 23, book: { ...book, editionType: 'abridgement' } }] },
    ] },
  });
  const client = new QueryClient();
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<QueryClientProvider client={client}><LookupScreen /></QueryClientProvider>);
  });
  try {
    const find = (testID: string) => screen.root.findAllByProps({ testID });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    expect(route.asked).toEqual([['kind', 'EN']]);
    // One sense has sentences this build can label; the abridgement's and the third sense's are not shown.
    expect(find('from-books')).toHaveLength(1);
    expect(visible(find('sense')[0])).toContain('From books');
    expect(find('book-example').map(visible)).toEqual(['All kinds of mornings are interesting. Anne of Green Gables · B1 version']);
    expect(find('book-example')[0].findAllByType('Text' as never).map(visible)).toContain('kinds');

    route.translate.mockReset().mockResolvedValueOnce(['Кожен ранок цікавий.']);
    const translate = find('from-books')[0].find(node => String(node.type) === 'Pressable' && visible(node).trim() === 'Українською');
    await act(async () => translate.props.onPress({stopPropagation: vi.fn()}));
    expect(route.translate).toHaveBeenCalledExactlyOnceWith('EN', 'UK', [sentence.text], 'discover');
    expect(route.pushed).toEqual([]);
    route.translate.mockReset();
    await act(async () => { find('more-from-books')[0].props.onPress(); });
    expect(find('more-from-books')).toHaveLength(0);
    expect(find('book-example').map(visible)).toEqual([
      'All kinds of mornings are interesting. Anne of Green Gables · B1 version',
      'It had some kind of authority. Alice’s Adventures in Wonderland · Lewis Carroll',
      'A kind of intuition. Anne of Green Gables · translation',
    ]);

    await act(async () => { await find('book-example')[0].props.onPress(); });
    expect(route.pushed).toEqual([{ pathname: '/reader/[bookId]', params: {
      bookId: '01a213b0-897b-713a-8b51-cdd973bdb973', language: 'EN', title: 'Anne of Green Gables', slug: 'anne-b1',
      chapter: '4', passage: 'All kinds of mornings are interesting.',
    } }]);

    // A book that cannot be found says so and goes nowhere.
    await act(async () => { await find('book-example')[2].props.onPress(); });
    expect(route.pushed).toHaveLength(1);
    expect(route.notices).toEqual([expect.objectContaining({ title: 'Could not load this book', tone: 'error' })]);
  } finally {
    await act(async () => screen.unmount());
    client.clear();
  }
});

it('leaves the sheet as it is when the book sentences cannot be had, and does not ask without a sense key', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  route.recognized = true;
  Object.assign(route, { asked: [], examples: null });
  const keyed = await renderSheet({ entry: 'kind', language: 'EN', senses: [{ index: 1, key: 'sort', headword: 'kind', definition: 'a sort of thing' }] });
  expect(route.asked).toEqual([['kind', 'EN']]);
  expect(keyed.sheet).not.toContain('From books');
  expect(keyed.senses.map(sense => sense.trim())).toEqual(['1 a sort of thing']);

  Object.assign(route, { asked: [], examples: { senses: [] } });
  await renderSheet({ entry: 'Haus', language: 'DE', senses: [{ index: 1, headword: 'Haus', translations: ['house'] }] });
  expect(route.asked).toEqual([]);
});

const dir = process.env.TOUR_DIR;
it.runIf(dir)('renders the Studio tour through the lookup screen', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const results = [];
  for (const {recognized, sheet} of JSON.parse(readFileSync(join(dir!, 'sheets.json'), 'utf8'))) {
    route.recognized = recognized;
    const sounds = sheet.entry === 'übergeben'
      ? ['/yː.bɐ.ˈɡeː.bən/', '/yː.bɐ.ˈɡeː.bən/', '/yː.bɐ.ˈɡeː.bən/', '/ˈyː.bɐ.ɡeː.bən/']
      : undefined;
    results.push(await renderSheet(sheet, sounds));
  }
  writeFileSync(join(dir!, 'mobile.json'), JSON.stringify(results));
}, 60000);


it('can open a single word of a matched phrase and return without spending an attempt', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const text = 'She turned the job down';
  Object.assign(route, {text, language: 'EN', recognized: false, response: {
    contextGrammar: {ref: 'saved', index: 1, topics: [{id: 'past-simple', title: 'Past simple'}], label: 'Past simple', explanation: 'Turned describes a completed action.', verbForm: 'past'},
    entry: 'turn down', language: 'EN', resolutionStatus: 'matched', contextParts: [[4,10],[19,23]],
    senses: [{index: 1, headword: 'turn down', definition: 'refuse an offer'}],
  }});
  route.grammar.mockResolvedValue({status: 'completed', notes: [
    {label: 'Інший час', explanation: 'Інший приклад'},
    {label: 'Минулий простий час', explanation: '“Turned” позначає завершену дію.'},
  ]});
  route.cached.mockReset();
  route.resolveWord.mockReset();
  const client = new QueryClient();
  let screen!: ReactTestRenderer;
  const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); });
  try {
    await act(async () => { screen = create(<QueryClientProvider client={client}><LookupScreen /></QueryClientProvider>); });
    await settle();
    await settle();
    const press = async (label: string) => {
      const button = screen.root.findAll(node => String(node.type) === 'Pressable' && visible(node) === label).at(-1)!;
      await act(async () => button.props.onPress());
      await settle();
    };
    await press('down');
    expect(visible(screen.root)).toContain('Look up separately');
    await settle();
    expect(route.grammar).toHaveBeenCalledWith('saved', 'UK');
    await press('Past simple ↗');
    expect(route.openURL).toHaveBeenCalledWith('https://almonium.com/languages/en/grammar/past-simple');
    expect(visible(screen.root)).toContain('“Turned” позначає завершену дію.');
    expect(visible(screen.root)).toContain('Past simple');
    await press('down');
    expect(visible(screen.root)).toContain('towards a lower place');
    expect(visible(screen.root)).not.toContain('Past simple');
    await press('← Back to “turn down” in this sentence');
    expect(visible(screen.root)).toContain('refuse an offer');
    expect(route.resolveWord).not.toHaveBeenCalled();
  } finally {
    await act(async () => screen.unmount());
    client.clear();
    vi.unstubAllGlobals();
  }
});
