import { Fragment, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import { BookTile } from '@/components/book-tile';
import LibraryScreen from '../app/library';

const env = vi.hoisted(() => ({
  api: { coverArt: async () => [], publicBooks: vi.fn(), bookshelf: vi.fn() }, open: vi.fn(), replace: vi.fn(),
}));
vi.mock('@/components/loading-mark', () => ({ LoadingMark: 'Spinner' }));
vi.mock('react-native', () => ({
  StyleSheet: { create: (styles: object) => styles },
  useWindowDimensions: () => ({ width: 320, fontScale: 1.4 }),
  Pressable: 'Pressable', ScrollView: 'ScrollView', TextInput: 'Input', Text: 'Text', View: 'View',
  FlatList: ({ ListHeaderComponent, ListEmptyComponent, data, renderItem }: { ListHeaderComponent: ReactNode; ListEmptyComponent: ReactNode; data: {workSlug: string}[]; renderItem(args: {item: unknown}): ReactNode }) => <>
    {ListHeaderComponent}{data.length ? data.map((item) => <Fragment key={item.workSlug}>{renderItem({ item })}</Fragment>) : ListEmptyComponent}
  </>,
}));
vi.mock('expo-router', () => ({ Stack: { Screen: 'Screen' }, useLocalSearchParams: () => ({ language: 'EN' }), router: { replace: env.replace } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (text: string) => text }) }));
vi.mock('@/src/theme', () => ({
  fonts: {}, radii: {}, titleLineHeight: Number, useTheme: () => ({ colors: {} }),
  createThemedStyles: (styles: (palette: object) => object) => () => styles({}),
}));
vi.mock('@/src/languages', () => ({ languageName: (code: string) => code }));
vi.mock('@/src/auth-context', () => ({
  useAuth: () => ({ firebaseUser: { uid: 'reader' }, profile: { learners: [{ language: 'EN', active: true }] } }),
}));
vi.mock('@/src/offline-books', () => ({ downloadedBooks: async () => [] }));
vi.mock('@/src/api', () => ({ api: env.api }));
vi.mock('@/components/book-connections', () => ({ useDirectory: () => ({}), openEdition: env.open }));
vi.mock('expo-image', () => ({ Image: 'Image' }));
vi.mock('@/src/config', () => ({ config: { apiBaseUrl: 'https://api.test/v1' } }));
vi.mock('@/components/book-discovery', () => ({ Collections: 'Collections', useCollections: (selected: unknown) => ({ selected, select: vi.fn() }) }));
vi.mock('@/components/catalog-results', () => ({ CatalogResults: 'Catalog' }));
vi.mock('@/components/ui', () => ({ Button: 'Button', SectionLabel: 'Label' }));
vi.mock('@/components/sheet', () => ({ Sheet: () => null }));
vi.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));

it('keeps the learner and search while widening a mobile library search and visiting Authors', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const book = { id: 'pt', workSlug: 'maias', title: 'Os Maias', author: 'Eça', language: 'PT', wordCount: 200 };
  const english = { ...book, id: 'en', workSlug: 'walden', title: 'Walden', language: 'EN' };
  env.api.publicBooks.mockResolvedValue([book, english]);
  env.api.bookshelf.mockResolvedValue({ available: [english], favorites: [], continueReading: [] });
  let screen!: ReactTestRenderer;
  await act(async () => { screen = create(<QueryClientProvider client={client}><LibraryScreen /></QueryClientProvider>); });
  try {
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    const output = () => screen.root.findAll(node => !!node.props.title).map(node => node.props.title);
    expect(output()).toContain('Walden');
    expect(output()).not.toContain('Os Maias');
    const input = screen.root.find(node => !!node.props.onChangeText);
    expect(input.props.placeholder).toBe('Search');
    expect(input.props.accessibilityHint).toBe('Title or author');
    const languages = screen.root.findByProps({ horizontal: true });
    expect(languages.props.style).toMatchObject({ flexGrow: 0, flexShrink: 0 });
    await act(async () => input.props.onChangeText('maias'));
    const button = screen.root.find(node => node.children.includes('Search all languages'));
    await act(async () => button.props.onPress());
    expect(output()).toContain('Os Maias');
    expect(output()).not.toContain('Walden');
    screen.root.findByProps({ title: 'Os Maias' }).props.onPress();
    expect(env.open).toHaveBeenCalledWith(book);
    screen.root.findAllByProps({ accessibilityRole: 'tab' })[1].props.onPress();
    expect(env.replace).toHaveBeenCalledWith({ pathname: '/authors', params: { language: 'EN', browse: 'all' } });
    expect(env.api.bookshelf).toHaveBeenCalledExactlyOnceWith('EN');
  } finally {
    await act(async () => screen.unmount());
    client.clear();
  }
});

it('keeps the printed lettering proportional while letting long captions and page counts wrap', async () => {
  const client = new QueryClient();
  const title = "Alice's Adventures in Wonderland";
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<QueryClientProvider client={client}>
      <BookTile title={title} author="Lewis Carroll" workSlug="alice" coverUrl={null} width={136}
        levels={['B1', 'B2']} note="108 pages" onPress={vi.fn()} />
    </QueryClientProvider>);
  });
  try {
    const cover = screen.root.findByProps({ accessibilityRole: 'image' });
    expect(cover.findByProps({ children: title }).props.allowFontScaling).toBe(false);
    expect(cover.findByProps({ children: 'LEWIS CARROLL' }).props.allowFontScaling).toBe(false);
    for (const text of [title, 'Lewis Carroll', '108 pages']) {
      const caption = screen.root.find(node => node.children.includes(text) && node.props.allowFontScaling !== false);
      expect(caption.props.numberOfLines).toBeUndefined();
    }
  } finally {
    await act(async () => screen.unmount());
    client.clear();
  }
});
