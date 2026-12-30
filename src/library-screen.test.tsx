import { Fragment, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import LibraryScreen from '../app/library';

const env = vi.hoisted(() => ({
  api: { publicBooks: vi.fn(), bookshelf: vi.fn() }, open: vi.fn(), replace: vi.fn(),
}));
vi.mock('react-native', () => ({
  ActivityIndicator: 'Spinner', Pressable: 'Pressable', ScrollView: 'ScrollView', TextInput: 'Input', Text: 'Text', View: 'View',
  FlatList: ({ ListHeaderComponent, ListEmptyComponent, data, renderItem }: { ListHeaderComponent: ReactNode; ListEmptyComponent: ReactNode; data: {workSlug: string}[]; renderItem(args: {item: unknown}): ReactNode }) => <>
    {ListHeaderComponent}{data.length ? data.map((item) => <Fragment key={item.workSlug}>{renderItem({ item })}</Fragment>) : ListEmptyComponent}
  </>,
}));
vi.mock('expo-router', () => ({ Stack: { Screen: 'Screen' }, useLocalSearchParams: () => ({ language: 'EN' }), router: { replace: env.replace } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (text: string) => text }) }));
vi.mock('@/src/theme', () => ({
  fonts: {}, titleLineHeight: Number, useTheme: () => ({ colors: {} }),
  createThemedStyles: (styles: (palette: object) => object) => () => styles({}),
}));
vi.mock('@/src/languages', () => ({ languageName: (code: string) => code }));
vi.mock('@/src/auth-context', () => ({
  useAuth: () => ({ firebaseUser: { uid: 'reader' }, profile: { learners: [{ language: 'EN', active: true }] } }),
}));
vi.mock('@/src/offline-books', () => ({ downloadedBooks: async () => [] }));
vi.mock('@/src/api', () => ({ api: env.api }));
vi.mock('@/components/book-connections', () => ({ useDirectory: () => ({}), openEdition: env.open }));
vi.mock('@/components/book-tile', () => ({ BookTile: 'Tile', tileGap: 12, useTileGrid: () => ({ columns: 2, tile: 120 }) }));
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
