import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import { i18next } from './i18n';
import { ChatPreview } from '@/components/chat-embed';

vi.mock('react-native', () => ({ View: 'View', Text: 'Text' }));
vi.mock('expo-router', () => ({ router: {} }));
vi.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
vi.mock('@/src/theme', () => ({ useTheme: () => ({ colors: {} }), createThemedStyles: () => () => ({}) }));
vi.mock('@/components/book-cover', () => ({ BookCover: 'Cover' }));
vi.mock('@/src/api', () => ({ api: {} }));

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
