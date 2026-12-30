import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {act, create, type ReactTestRenderer} from 'react-test-renderer';
import {expect, it, vi} from 'vitest';
import {ApiError} from '@/src/api';
import DailyReadScreen from '../app/daily-read';

const env = vi.hoisted(() => ({
  dark: false, api: {dailyRead: vi.fn(), createDailyRead: vi.fn(), dailyHistory: vi.fn(),
    discover: vi.fn(), recordEncounter: vi.fn(), bookmarkDailyRead: vi.fn()},
}));
vi.mock('@/components/loading-mark', () => ({ LoadingMark: 'Spinner' }));
vi.mock('react-native', () => ({Text: 'Text', View: 'View', ScrollView: 'ScrollView', Pressable: 'Pressable', AppState: {currentState: 'active'}}));
vi.mock('expo-router', () => ({useLocalSearchParams: () => ({language: 'EN'})}));
vi.mock('expo-crypto', () => ({randomUUID: () => 'visit'}));
vi.mock('react-i18next', () => ({useTranslation: () => ({t: (text: string) => text})}));
vi.mock('@/src/theme', () => ({
  fonts: {}, serifLineHeight: (n: number) => n * 1.5,
  createThemedStyles: (styles: (palette: object) => object) => () => styles({ink: env.dark ? 'light-ink' : 'dark-ink'}),
}));
vi.mock('@/src/use-activity', () => ({useLearningActivity: () => ({tick: vi.fn()})}));
vi.mock('@/src/languages', () => ({languageName: () => 'English'}));
vi.mock('@/src/auth-context', () => ({
  useAuth: () => ({firebaseUser: {uid: 'learner'}, profile: {learners: [{language: 'EN', active: true}], fluentLangs: ['UK']}}),
}));
vi.mock('@/src/api', () => ({api: env.api, ApiError: class extends Error {readonly status = 503;}}));
vi.mock('@/components/ui', () => ({Title: 'Title', Body: 'Body', Card: 'Card', Toggle: 'Toggle', Button: 'Button', SectionLabel: 'Label'}));
vi.mock('@/components/sheet', () => ({Sheet: 'Sheet'}));
vi.mock('@/components/paywall-modal', () => ({PaywallModal: 'Paywall'}));
vi.mock('../app/(tabs)/lookup', () => ({WordSheet: 'WordSheet'}));

it('starts on demand, retries, opens new words in context and separates bookmarks from history', async () => {
  const client = new QueryClient();
  const story = {day: '2026-12-30', id: 'story', bookmarked: false, passage: {
    title: 'The last train', level: 'B1', interest: 'Travel', words: ['scarce'], paragraphs: ['Seats were scarce.', 'Maya stood up.'],
  }};
  let ready = false;
  env.api.dailyRead.mockImplementation(async () => ({day: story.day, interests: ['Travel'], candidates: 2, today: ready ? story : null}));
  env.api.createDailyRead.mockRejectedValueOnce(new ApiError("unavailable", 503)).mockImplementation(async () => {ready = true; return story;});
  env.api.discover.mockResolvedValue({entry: 'Maya', language: 'EN', senses: []});
  env.api.recordEncounter.mockResolvedValue(undefined);
  env.api.dailyHistory.mockResolvedValue({items: [], more: false});
  let screen!: ReactTestRenderer;
  const output = () => JSON.stringify(screen.toJSON());
  const press = async (text: string) => {
    const node = screen.root.findAll(n => n.props.onPress && n.children.includes(text))[0];
    expect(node, text).toBeDefined();
    await act(async () => {node.props.onPress();});
    await settle();
  };
  async function settle() {
    await act(async () => {await new Promise(resolve => setTimeout(resolve, 8));});
  }
  await act(async () => {screen = create(<QueryClientProvider client={client}><DailyReadScreen /></QueryClientProvider>);});
  try {
    await settle();
    expect(screen.root.findAllByProps({children: 'English'})).toHaveLength(0);
    expect(env.api.createDailyRead).not.toHaveBeenCalled();
    const tab = screen.root.findAllByProps({accessibilityRole: 'tab'})[2];
    expect(tab.props.style({pressed: true})[2]).toEqual({opacity: 0.65});
    await press('Create today’s read');
    expect(output()).toContain('This didn’t use an attempt');
    env.dark = true;
    await press('Create today’s read');
    expect(env.api.createDailyRead).toHaveBeenCalledWith('EN', true);
    expect(output()).toContain('The last train');
    expect(output()).toContain('light-ink');
    expect(env.api.recordEncounter).not.toHaveBeenCalled();
    await press('Maya');
    expect(env.api.recordEncounter).toHaveBeenCalledWith(expect.objectContaining({
      entries: ['Maya'], context: 'Maya stood up.', kind: 'INSPECTED', bookTitle: story.passage.title,
    }));
    await press('Back to the story');
    await act(async () => tab.props.onPress());
    await settle();
    expect(env.api.dailyHistory).toHaveBeenCalledWith('EN', true, undefined);
    expect(output()).toContain('Bookmark a story');
  } finally {
    await act(async () => screen.unmount());
    client.clear();
  }
});
