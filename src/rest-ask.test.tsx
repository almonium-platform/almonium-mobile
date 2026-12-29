import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { beforeEach, expect, it, vi } from 'vitest';

import { RestAsk } from '../components/rest-ask';
import './i18n';

const world = vi.hoisted(() => ({ user: null as { uid: string } | null, asked: false, calls: [] as string[], fails: false }));
vi.mock('react-native', () => ({ Text: 'Text', View: 'View', Pressable: 'Pressable' }));
vi.mock('@/components/ui', () => ({ Button: 'Button' }));
vi.mock('@/src/theme', () => ({ createThemedStyles: () => () => ({}), darkColors: {}, fonts: {} }));
vi.mock('@/src/analytics', () => ({ analytics: { track: () => {} } }));
vi.mock('@/src/auth-context', () => ({ useAuth: () => ({ firebaseUser: world.user }) }));
vi.mock('@/src/api', () => {
  const answer = (name: string, asked?: boolean) => async () => {
    world.calls.push(name);
    if (world.fails) throw new Error('unavailable');
    if (asked !== undefined) world.asked = asked;
    return { asked: world.asked };
  };
  return { api: { restAsked: answer('get'), askForRest: answer('put', true), takeBackRest: answer('delete', false) } };
});

beforeEach(() => Object.assign(world, { user: null, asked: false, calls: [], fails: false }));

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

function visible(node: ReactTestInstance | string): string {
  return typeof node === 'string' ? node : node.children.map(visible).join(' ');
}

async function render(oneStory = false) {
  const signUp = vi.fn();
  const original = vi.fn();
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(
      <QueryClientProvider client={new QueryClient()}>
        <RestAsk bookId="b1" sample={{ chapters: 1, of: 21, next: 3, oneStory }} level="B1" night={false} onSignUp={signUp} onOriginal={original} />
      </QueryClientProvider>,
    );
  });
  await settle();
  const press = async (label: string) => {
    const target = screen.root.findAll((node) => typeof node.props.onPress === 'function' && visible(node) === label)[0];
    expect(target, label).toBeDefined();
    await act(async () => { target.props.onPress(); });
    await settle();
  };
  return { text: () => visible(screen.root), press, signUp, original };
}

it('sends a guest to a free account and asks the server nothing', async () => {
  const ask = await render();
  expect(ask.text()).toContain('That was chapter 1 of 21.');
  expect(ask.text()).toContain('The rest is not at B1 yet');
  await ask.press('Sign up free for the rest');
  expect(ask.signUp).toHaveBeenCalledOnce();
  expect(world.calls).toEqual([]);
});

it('takes a member’s ask, and takes it back', async () => {
  world.user = { uid: 'u1' };
  const ask = await render();
  await ask.press('Ask for the rest');
  expect(ask.text()).toContain('You asked for the rest.');
  await ask.press('I changed my mind');
  expect(ask.text()).toContain('Ask for the rest');
  expect(world.calls).toEqual(['get', 'put', 'delete']);
});

it('says when the ask did not go through, and keeps the button', async () => {
  world.user = { uid: 'u1' };
  world.fails = true;
  const ask = await render();
  await ask.press('Ask for the rest');
  expect(ask.text()).toContain('That did not go through.');
  expect(ask.text()).toContain('Ask for the rest');
});

it('leads on to the original', async () => {
  const ask = await render();
  await ask.press('Read on in the original');
  expect(ask.original).toHaveBeenCalledOnce();
});

it('calls a story out of a collection one, and counts no chapters', async () => {
  const ask = await render(true);
  expect(ask.text()).toContain('That was one story from this book.');
  expect(ask.text()).toContain('The rest of its stories is not at B1 yet');
  expect(ask.text()).not.toContain('chapter 1');
});
