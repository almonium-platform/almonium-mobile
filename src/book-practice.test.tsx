import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import { BookPractice } from '@/components/book-words';

vi.mock('react-native', () => ({ View: 'View', Text: 'Text', Pressable: 'Pressable', StyleSheet: {} }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (text: string) => text }) }));
vi.mock('expo-router', () => ({ router: {} }));
vi.mock('@/src/auth-context', () => ({}));
vi.mock('@/src/api', () => ({}));
vi.mock('@/src/theme', () => ({ createThemedStyles: () => () => ({}) }));
vi.mock('@/components/book-cover', () => ({}));
vi.mock('@/components/loading-mark', () => ({}));
vi.mock('@/components/ui', () => ({ Body: 'Body', Button: 'Button' }));

it('reveals the saved meaning only on request and resets it on the next word', async () => {
  const word = { itemId: 'one', entry: 'apple', meaning: 'pomme', context: 'An apple.', chapter: 1, sequence: 0 };
  const done = vi.fn();
  let view!: ReactTestRenderer;
  await act(async () => {
    view = create(<BookPractice words={[word, { ...word, itemId: 'two', entry: 'pear', meaning: 'poire' }]} onDone={done} />);
  });
  const tap = (label: string) => act(async () => view.root.findByProps({ children: label }).props.onPress());
  try {
    expect(JSON.stringify(view.toJSON())).toContain('An apple.');
    expect(JSON.stringify(view.toJSON())).not.toContain('pomme');
    await tap('Show meaning');
    expect(JSON.stringify(view.toJSON())).toContain('pomme');
    await tap('Next word');
    expect(JSON.stringify(view.toJSON())).toContain('pear');
    expect(JSON.stringify(view.toJSON())).not.toContain('poire');
    await tap('Done');
    expect(done).toHaveBeenCalledOnce();
  } finally {
    await act(async () => view.unmount());
  }
});
