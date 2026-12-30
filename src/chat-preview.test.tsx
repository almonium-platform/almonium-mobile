import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import { i18next } from './i18n';
import { ChatPreview } from '@/components/chat-embed';
import { api } from './api';

vi.mock('react-native', () => ({ View: 'View', Text: 'Text' }));
vi.mock('expo-router', () => ({ router: {} }));
vi.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
vi.mock('@/src/theme', () => ({ useTheme: () => ({ colors: {} }), createThemedStyles: () => () => ({}) }));
vi.mock('@/components/book-cover', () => ({ BookCover: 'Cover' }));
vi.mock('@/components/game-invite-art', () => ({ GameInviteArt: 'GameArt' }));
vi.mock('@/src/api', () => ({ api: { publicSharedCard: vi.fn(), publicSharedDeck: vi.fn(), cardgameRoom: vi.fn() } }));

it.each([true, false])('prints a book without a cover URL and only shows a confirmed level (provisional %s)', async provisional => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const id = 'gullivers-travels-en-original';
  const book = {
    title: "Gulliver's Travels", author: 'Jonathan Swift', language: 'EN', workSlug: 'gullivers-travels',
    coverUrl: null, cefrLevel: 'C1', levelProvisional: provisional, hook: provisional ? null : 'A shipwrecked surgeon.',
  };
  client.setQueryData(['chat-preview', 'book', id, i18next.language], { book });
  let view!: ReactTestRenderer;
  await act(async () => {
    view = create(<QueryClientProvider client={client}>
      <ChatPreview link={{ kind: 'book', id, caption: '', url: 'https://almonium.com/books/' + id }} />
    </QueryClientProvider>);
  });
  try {
    expect(view.root.findByProps({ workSlug: book.workSlug, width: 72 }).props.coverUrl).toBeNull();
    const text = view.root.findAll(node => String(node.type) === 'Text').flatMap(node => node.children);
    expect(text).toEqual(expect.arrayContaining(['English', book.title, book.author]));
    expect(text.includes('C1')).toBe(!provisional);
    expect(text.includes('A shipwrecked surgeon.')).toBe(!provisional);
  } finally {
    await act(async () => { view.unmount(); client.clear(); });
  }
});

async function renderText(kind: 'card' | 'deck' | 'game') {
  const client = new QueryClient();
  let view!: ReactTestRenderer;
  await act(async () => {
    view = create(<QueryClientProvider client={client}>
      <ChatPreview link={{ kind, id: 'test', caption: '', url: 'https://almonium.com' }} />
    </QueryClientProvider>);
  });
  try {
    await act(async () => { await vi.waitFor(() => expect(client.isFetching()).toBe(0)); });
    const text = () => view.root.findAll(node => String(node.type) === 'Text').flatMap(node => node.children);
    await vi.waitFor(() => expect(text().length).toBeGreaterThan(1));
    return text();
  } finally {
    await act(async () => { view.unmount(); client.clear(); });
  }
}

const word = {
  id: '1', entry: 'mer', partOfSpeech: 'NOUN', selectedSense: '1: sea', translations: ['sea'],
  examples: [{ example: 'La mer est calme.', translation: null }], sourceContext: 'Une mer agitée.',
};
const sharer = { username: 'marta', avatarUrl: null, premium: false };

it('previews a card with a readable meaning and one sentence', async () => {
  vi.mocked(api.publicSharedCard).mockResolvedValue({ language: 'FR', word, sharer });
  expect(await renderText('card')).toEqual(['French', 'noun', 'mer', 'sea', 'La mer est calme.']);
  vi.mocked(api.publicSharedCard).mockResolvedValue({ language: 'FR', word: { ...word, translations: [], examples: [] }, sharer });
  expect(await renderText('card')).toEqual(['French', 'noun', 'mer', 'sea', 'Une mer agitée.']);
});

it('samples three pairs from an active deck and hides the contents after revocation', async () => {
  const deck = { language: 'FR', title: 'At sea', shareId: 'test', sharer, words: [word, word, word, word] };
  vi.mocked(api.publicSharedDeck).mockResolvedValue({ ...deck, status: 'ACTIVE' });
  expect(await renderText('deck')).toEqual(['French', '4 words', 'At sea', 'mer', 'sea', 'mer', 'sea', 'mer', 'sea']);
  vi.mocked(api.publicSharedDeck).mockResolvedValue({ ...deck, status: 'REVOKED' });
  expect(await renderText('deck')).toEqual(['Shared deck', 'This deck is no longer shared']);
});

it.each([['LOBBY', '2 of 4 seats taken'], ['ACTIVE', 'In progress'], ['FINISHED', 'Game over']] as const)(
  'previews a %s table', async (status, caption) => {
    vi.mocked(api.cardgameRoom).mockResolvedValue({ status, players: [{}, {}], seats: 4 });
    expect(await renderText('game')).toEqual(['Game invite', 'Forbidden Library', caption]);
  },
);
