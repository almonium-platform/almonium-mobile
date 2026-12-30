import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import './i18n';
import ChatShareSheet from '@/components/chat-share-sheet';

const stream = vi.hoisted(() => ({
  send: vi.fn(), notice: vi.fn(), push: vi.fn(), channel: vi.fn(),
}));
vi.mock('@/src/analytics', () => ({ analytics: { track: vi.fn() } }));
vi.mock('@/src/api', () => ({ api: { friends: async () => [
  { id: 'friend', relationshipId: '123', username: 'Pat', relationshipStatus: 'FRIENDS', avatarUrl: null },
] } }));
vi.mock('@/src/chat-client', () => ({ useChat: () => ({
  userId: 'me', status: 'ready', client: { userID: 'me', channel: stream.channel, queryChannels: async () => [] },
}) }));
vi.mock('@/src/notice-context', () => ({ useNotice: () => stream.notice }));
vi.mock('@/src/config', () => ({ config: { webBaseUrl: 'https://almonium.com' } }));
vi.mock('expo-clipboard', () => ({}));
vi.mock('expo-router', () => ({ router: { push: stream.push } }));
vi.mock('react-native', () => ({
  KeyboardAvoidingView: 'KeyboardAvoidingView', Modal: 'Modal', Platform: { OS: 'android' },
  Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', TextInput: 'TextInput', View: 'View',
}));
vi.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
vi.mock('@/src/theme', () => ({ useTheme: () => ({ colors: {} }), createThemedStyles: () => () => ({}) }));
vi.mock('@/components/ui', () => ({ Button: 'Button' }));
vi.mock('@/components/chat-avatar', () => ({ ChatAvatar: 'Avatar' }));
vi.mock('@/components/chat-embed', () => ({ ChatPreview: 'Preview' }));

it('searches friends, preserves the caption on failure and opens the chat only on request', async () => {
  const query = new QueryClient();
  const close = vi.fn();
  const url = 'https://almonium.com/d/abcd1234';
  stream.channel.mockReturnValue({ create: vi.fn(), sendMessage: stream.send });
  stream.send.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({});
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<QueryClientProvider client={query}><ChatShareSheet url={url} onClose={close} /></QueryClientProvider>);
  });
  try {
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    const content = () => JSON.stringify(screen.toJSON());
    expect(content()).toContain('Saved Messages');
    await act(async () => screen.root.findByProps({ accessibilityLabel: 'Search friends' }).props.onChangeText('@pat'));
    expect(content()).not.toContain('Saved Messages');
    await act(async () => screen.root.find(node => node.props.accessibilityState?.selected === false).props.onPress());
    await act(async () => screen.root.findByProps({ accessibilityLabel: 'Caption' }).props.onChangeText('Hi'));
    const send = () => act(async () => { screen.root.findByProps({ children: 'Send to Pat' }).props.onPress(); });
    await send();
    expect(content()).toContain('Could not send');
    expect(close).not.toHaveBeenCalled();
    await send();
    expect(stream.channel).toHaveBeenCalledWith('private', 'private_123', { members: ['me', 'friend'], created_by_id: 'me' });
    expect(stream.send).toHaveBeenLastCalledWith({ text: 'Hi\n' + url });
    expect(close).toHaveBeenCalledOnce();
    expect(stream.push).not.toHaveBeenCalled();
    stream.notice.mock.calls[0][0].action.onPress();
    expect(stream.push).toHaveBeenCalledWith({ pathname: '/chat/[type]/[id]', params: { type: 'private', id: 'private_123', title: 'Pat' } });
  } finally {
    await act(async () => { screen.unmount(); query.clear(); });
  }
});
