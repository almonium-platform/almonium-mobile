import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import { i18next } from './i18n';
import { Linking } from 'react-native';
import { router } from 'expo-router';
import type { BookDetails } from './types';
import type { StreamChat } from 'stream-chat';
import { quizPlay } from './quiz-play';
import { toChatMessage } from './chat';
import { ChatQuiz } from '@/components/chat-quiz';
import { ChatPreview, openEmbed } from '@/components/chat-embed';
import { api } from './api';

vi.mock('react-native', () => ({ View: 'View', Text: 'Text', Pressable: 'Pressable', Linking: {openURL: vi.fn()} }));
vi.mock('@/src/config', () => ({config: {webBaseUrl: 'https://almonium.com'}}));
vi.mock('expo-router', () => ({ router: {push: vi.fn()} }));
vi.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
vi.mock('@/src/theme', () => ({ useTheme: () => ({ colors: {} }), createThemedStyles: () => () => ({}) }));
vi.mock('@/components/book-cover', () => ({ BookCover: 'Cover' }));
vi.mock('@/components/game-invite-art', () => ({ GameInviteArt: 'GameArt' }));
vi.mock('@/src/api', () => ({ api: { publicCardQuiz: vi.fn(), addSharedCard: vi.fn(), createCardgameRoom: vi.fn(), publicPassage: vi.fn(), publicBook: vi.fn(), publicSharedCard: vi.fn(), publicSharedDeck: vi.fn(), cardgameRoom: vi.fn() } }));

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

async function renderText(kind: 'card' | 'deck' | 'game' | 'passage' | 'result') {
  const client = new QueryClient();
  let view!: ReactTestRenderer;
  await act(async () => {
    view = create(<QueryClientProvider client={client}>
      <ChatPreview link={kind === 'passage' ? passage : { kind, id: 'test', caption: '', url: 'https://almonium.com' }} />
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
    vi.mocked(api.cardgameRoom).mockResolvedValue({ status, players: [{seat: 0, username: 'a'}, {seat: 1, username: 'b'}], seats: 4, result: null });
    expect(await renderText('game')).toEqual(['Game invite', 'Forbidden Library', caption]);
  },
);

const passage = {
  kind: 'passage', id: 'emma-en', chapter: 4, text: 'A sentence.', caption: '',
  url: 'https://almonium.com/books/emma-en/4?passage=A%20sentence.',
} as const;

it('shows a verified quotation instead of the book pitch and opens it in the native reader', async () => {
  const book = {id: 'edition-id', language: 'EN', title: 'Emma', author: 'Jane Austen', hook: 'Pitch'} as BookDetails;
  vi.mocked(api.publicPassage).mockResolvedValue({book, chapter: 'Chapter IV', text: passage.text});
  expect(await renderText('passage')).toEqual(['A sentence.', 'Book passage', 'Emma', 'Chapter IV', 'Jane Austen']);
  expect(api.publicPassage).toHaveBeenCalledWith('emma-en', 4, 'A sentence.');
  vi.mocked(api.publicBook).mockResolvedValue(book);
  await openEmbed(passage);
  expect(router.push).toHaveBeenCalledWith({pathname: '/reader/[bookId]', params: {
    bookId: 'edition-id', language: 'EN', title: 'Emma', slug: 'emma-en', chapter: '4', passage: 'A sentence.',
  }});
});

it('shows both winners before a higher-level player who lost', async () => {
  vi.mocked(api.cardgameRoom).mockResolvedValue({
    status: 'FINISHED', seats: 3, result: {winners: [1, 2], reason: 'shared', levels: [9, 7, 8]},
    players: ['Olena', 'Marta', 'Ivan'].map((username, seat) => ({seat, username})),
  });
  expect(await renderText('result')).toEqual([
    'Game results', 'Forbidden Library', 'Ivan', 'Level 8', 'Marta', 'Level 7', 'Olena', 'Level 9',
  ]);
});

it('creates a rematch only on tap and retries opening the same table', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(['chat-preview', 'result', 'old', i18next.language], {
    title: 'Forbidden Library', label: 'Game results', result: {scores: [], seats: 4},
  });
  vi.mocked(api.createCardgameRoom).mockResolvedValue({id: 'next'});
  vi.mocked(Linking.openURL).mockRejectedValueOnce(new Error('offline'));
  let view!: ReactTestRenderer;
  await act(async () => {
    view = create(<QueryClientProvider client={client}>
      <ChatPreview allowRematch link={{kind: 'result', id: 'old', caption: '', url: 'https://almonium.com/play/cardgame/old'}} />
    </QueryClientProvider>);
  });
  try {
    expect(api.createCardgameRoom).not.toHaveBeenCalled();
    const tap = () => view.root.findByProps({accessibilityRole: 'button'}).props.onPress({stopPropagation: vi.fn()});
    await act(async () => { tap(); });
    expect(view.root.findByProps({accessibilityRole: 'alert'})).toBeDefined();
    await act(async () => { tap(); });
    expect(api.createCardgameRoom).toHaveBeenCalledExactlyOnceWith(4);
    expect(Linking.openURL).toHaveBeenCalledWith('https://almonium.com/play/cardgame/next');
  } finally {
    await act(async () => { view.unmount(); client.clear(); });
  }
});

it('waits for a guess before looking up the correct choice and saves only on request', async () => {
  const client = new QueryClient();
  const link = { kind: 'quiz' as const, id: 'card', caption: '', round: 42, url: 'https://almonium.com/c/card?quiz=42' };
  vi.mocked(api.publicCardQuiz).mockResolvedValueOnce({ language: 'FR', prompt: 'mer', reverse: false, choices: ['tide', 'sea', 'bay', 'sand'] });
  vi.mocked(api.publicSharedCard).mockClear().mockResolvedValueOnce({
    language: 'FR', word: { entry: 'mer', translations: ['sea'] },
  } as Awaited<ReturnType<typeof api.publicSharedCard>>);
  vi.mocked(api.addSharedCard).mockResolvedValueOnce({ added: 1, alreadyHeld: 0, firstDueAt: null });
  let view!: ReactTestRenderer;
  const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
  await act(async () => {
    view = create(<QueryClientProvider client={client}><ChatQuiz link={link} /></QueryClientProvider>);
  });
  try {
    await settle();
    expect(api.publicCardQuiz).toHaveBeenCalledWith('card', 42);
    expect(api.publicSharedCard).not.toHaveBeenCalled();
    const buttons = () => view.root.findAllByProps({ accessibilityRole: 'button' });
    expect(buttons()).toHaveLength(4);
    await act(async () => { buttons()[0].props.onPress(); });
    await settle();
    expect(api.publicSharedCard).toHaveBeenCalledWith('card');
    expect(JSON.stringify(view.toJSON())).toContain('The answer is sea.');
    expect(api.addSharedCard).not.toHaveBeenCalled();
    await act(async () => { buttons()[4].props.onPress(); });
    await settle();
    expect(api.addSharedCard).toHaveBeenCalledWith('card');
    expect(JSON.stringify(view.toJSON())).toContain('Added to my words');
  } finally {
    await act(async () => { view.unmount(); client.clear(); });
  }
});

it('shares the selected text only in a friend DM and restores it to the sender on the right message', async () => {
  const query = new QueryClient();
  const link = { kind: 'quiz' as const, id: 'card', caption: '', round: 42, url: 'https://almonium.com/c/card?quiz=42' };
  const raw = { id: 'quiz1', user: { id: 'sender' }, created_at: new Date(), text: link.url };
  const sendReaction = vi.fn().mockResolvedValue({});
  const channel = vi.fn(() => ({ sendReaction }));
  const recipient = { userID: 'friend', channel } as unknown as StreamChat;
  const sender = { userID: 'sender', channel } as unknown as StreamChat;
  const message = toChatMessage(raw, 'friend', 'private:private_123').quizMessage!;
  expect(quizPlay(link, { ...message, cid: 'self:friend' }, recipient)).toBeUndefined();
  expect(quizPlay(link, { ...message, cid: 'private:almo_me_en' }, recipient)).toBeUndefined();
  const question = { language: 'FR', prompt: 'mer', reverse: false, choices: ['tide', 'sea', 'bay', 'sand'] };
  query.setQueryData(['chat-quiz', link.url], question);
  vi.mocked(api.publicSharedCard).mockResolvedValue({
    language: 'FR', word: { entry: 'mer', translations: ['sea'] },
  } as Awaited<ReturnType<typeof api.publicSharedCard>>);
  let view!: ReactTestRenderer;
  const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
  const render = (play: ReturnType<typeof quizPlay>, key: string) =>
    <QueryClientProvider client={query}><ChatQuiz key={key} link={link} play={play} /></QueryClientProvider>;
  await act(async () => { view = create(render(quizPlay(link, message, recipient), 'friend')); });
  try {
    expect(JSON.stringify(view.toJSON())).toContain('share your answer');
    await act(async () => { view.root.findAllByProps({ accessibilityRole: 'button' })[0].props.onPress(); });
    await settle();
    expect(channel).toHaveBeenCalledWith('private', 'private_123');
    const data = { type: 'quiz_answer', quiz_url: link.url, quiz_choice: 'tide' };
    expect(sendReaction).toHaveBeenCalledWith('quiz1', data);
    const reaction = { ...data, user: { id: 'friend', name: 'Pat' }, message_id: 'quiz1' };
    const incoming = { ...message, latest_reactions: [reaction] };
    expect(quizPlay({ ...link, url: link.url + '1' }, incoming, sender)?.reply).toBeUndefined();
    await act(async () => { view.update(render(quizPlay(link, message, sender), 'sender')); });
    expect(JSON.stringify(view.toJSON())).toContain('Waiting for an answer');
    expect(view.root.findAllByProps({ accessibilityRole: 'button' }).every(button => button.props.disabled)).toBe(true);
    await act(async () => { view.update(render(quizPlay(link, incoming, sender), 'sender')); });
    await settle();
    expect(JSON.stringify(view.toJSON())).toContain('Pat chose tide');
    expect(JSON.stringify(view.toJSON())).toContain('The answer is sea.');
    expect(sendReaction).toHaveBeenCalledOnce();
  } finally {
    await act(async () => { view.unmount(); query.clear(); });
  }
});
