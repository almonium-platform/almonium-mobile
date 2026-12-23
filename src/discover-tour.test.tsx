import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';

import LookupScreen from '../app/(tabs)/lookup';
import { parseDiscoverLookup } from './discover';

// Keep the screen, query lifecycle, translations and response parser real. The native host
// primitives and device services have no implementation in the Node test environment.
const route = vi.hoisted(() => ({ text: '', language: '', response: {}, recognized: false }));
vi.mock('expo-router', () => ({ useFocusEffect: () => {}, useLocalSearchParams: () => route }));
vi.mock('react-native', () => ({
  Text: 'Text', TextInput: 'TextInput', View: 'View', Pressable: 'Pressable', ScrollView: 'ScrollView',
  ActivityIndicator: 'ActivityIndicator', Keyboard: { dismiss: () => {} },
}));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null } }));
vi.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
vi.mock('expo-audio', () => ({ useAudioPlayer: () => ({}), useAudioPlayerStatus: () => ({}), setAudioModeAsync: async () => {} }));
vi.mock('@/components/app-header', () => ({ AppHeader: () => null }));
vi.mock('@/components/entry-draft', () => ({ EntryDraft: () => null }));
vi.mock('@/components/paywall-modal', () => ({ PaywallModal: () => null }));
vi.mock('@/components/ui', () => ({ Button: () => null }));
vi.mock('@/src/theme', () => ({ useTheme: () => ({ colors: {} }), createThemedStyles: () => () => ({}) }));
vi.mock('@/src/auth-context', () => ({
  useAuth: () => ({ profile: { learners: [{ language: route.language, active: true }], fluentLangs: [] } }),
}));
vi.mock('@/src/analytics', () => ({ trackFirst: () => {} }));
vi.mock('@/src/config', () => ({ config: { apiBaseUrl: 'http://localhost' } }));
vi.mock('@/src/api', () => ({ api: {
  recognizesEntry: async (text: string, language: string) => {
    expect([text, language]).toEqual([route.text, route.language]);
    return route.recognized;
  },
  discover: async (word: string, language: string) => {
    expect([word, language]).toEqual([route.text, route.language]);
    return parseDiscoverLookup(route.response);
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
