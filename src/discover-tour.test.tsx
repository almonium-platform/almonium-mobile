import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';

import LookupScreen from '../app/(tabs)/lookup';
import { parseBookExamples } from './book-examples';
import { parseDiscoverLookup } from './discover';

// Keep the screen, query lifecycle, translations and response parser real. The native host
// primitives and device services have no implementation in the Node test environment.
const route = vi.hoisted(() => ({
  text: '', language: '', response: {}, recognized: false, premium: false,
  allowance: vi.fn(), resolveWord: vi.fn(),
  // What the book-sentence question answers (null: it fails), what it was asked, and where the screen went.
  examples: { senses: [] } as unknown, asked: [] as string[][], pushed: [] as unknown[], notices: [] as unknown[],
}));
vi.mock('expo-router', () => ({
  useFocusEffect: () => {}, useLocalSearchParams: () => route, router: { push: (to: unknown) => route.pushed.push(to) },
}));
vi.mock('@/src/notice-context', () => ({ useNotice: () => (notice: unknown) => route.notices.push(notice) }));
vi.mock('react-native', () => ({
  Text: 'Text', TextInput: 'TextInput', View: 'View', Pressable: 'Pressable', ScrollView: 'ScrollView',
  ActivityIndicator: 'ActivityIndicator', Keyboard: { dismiss: () => {} }, Platform: { OS: 'ios' },
}));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null } }));
vi.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
vi.mock('expo-audio', () => ({ useAudioPlayer: () => ({}), useAudioPlayerStatus: () => ({}), setAudioModeAsync: async () => {} }));
vi.mock('@/components/app-header', () => ({ AppHeader: () => null }));
vi.mock('@/components/entry-draft', () => ({ EntryDraft: () => null }));
vi.mock('@/components/paywall-modal', () => ({ PaywallModal: 'PaywallModal' }));
vi.mock('@/components/ui', () => ({ Button: 'Button' }));
vi.mock('@/src/theme', () => ({ useTheme: () => ({ colors: {} }), createThemedStyles: () => () => ({}) }));
vi.mock('@/src/auth-context', () => ({
  useAuth: () => ({ profile: { premium: route.premium, learners: [{ language: route.language, active: true }], fluentLangs: [] } }),
}));
vi.mock('@/src/analytics', () => ({ trackFirst: () => {} }));
vi.mock('@/src/config', () => ({ config: { apiBaseUrl: 'http://localhost' } }));
vi.mock('@/src/api', () => ({ ApiError: class extends Error {}, api: {
  resolvePassage: async () => ({status: 'unresolved'}),
  contextAllowance: route.allowance,
  requestResolution: route.resolveWord,
  affixes: async (language: string) => language === 'EN' ? [{
    language: 'en', kind: 'suffix', form: '-ness', variants: [], caution: 'Watch the spelling.',
    patterns: [{baseClass: 'adjective', resultClass: 'noun', meaning: 'A quality', productivity: 'Works with many adjectives.',
      examples: [{base: 'happy', word: 'happiness', baseAvailable: true, wordAvailable: false, gloss: 'the state of being happy'}]}],
  }] : [],
  recognizesEntry: async (text: string, language: string) => {
    expect([text, language]).toEqual([route.text, route.language]);
    return route.recognized;
  },
  discover: async (word: string, language: string, _translation: string, context?: string) => {
    if (context) expect(context).toBe(route.text);
    else expect([word, language]).toEqual([route.text, route.language]);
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
    expect(find('sense'), response.entry).toHaveLength(response.senses.length);
    const result = {
      entry: response.entry, title: visible(find('headword')[0]), sheet: visible(find('word-sheet')[0]),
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

for (const plan of ['Free', 'exhausted', 'Premium']) {
  it('asks for the tapped word in context on ' + plan, async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const passage = 'I read a book.';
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
      const token = screen.root.find(node => String(node.type) === 'Pressable' && visible(node) === 'read');
      await act(async () => token.props.onPress());
      await settle();
      const sheet = () => screen.root.findByProps({testID: 'word-sheet'});
      const request = async () => {
        const action = sheet().find(node => String(node.type) === 'Button' && /attempt|meaning in (context|this sentence)/.test(visible(node)));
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
        expect(visible(sheet())).toContain(plan === 'Premium' ? 'Find the meaning in this sentence' : 'Find meaning in context');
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
      expect(route.resolveWord).toHaveBeenCalledExactlyOnceWith('EN', passage, 'read');
      expect(visible(sheet())).toContain('Contextual meaning shown first');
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

it('shows book sentences under the sense each shows and opens the reader at a tapped one', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const book = { editionSlug: 'anne-b1', title: 'Anne of Green Gables', author: 'L. M. Montgomery', cefrLevel: 'B1', editionType: 'adaptation' };
  const sentence = { text: 'All kinds of mornings are interesting.', wordStart: 4, wordEnd: 9, chapterSequence: 4, book };
  Object.assign(route, {
    text: 'kind', language: 'EN', recognized: true, asked: [], pushed: [], notices: [],
    response: {
      entry: 'kind', language: 'EN', provider: 'lexicon',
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
