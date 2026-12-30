import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';

import { TargetLanguageProvider, useTargetLanguage } from './target-language';

const storage = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {
  getItem: async (key: string) => storage.get(key) ?? null,
  setItem: async (key: string, value: string) => { storage.set(key, value); },
} }));

it('opens directly on the last active choice for this account and replaces a removed target', async () => {
  const seen: string[] = [];
  let choose!: (code: string) => void;
  function Tab() {
    const { language, chooseLanguage } = useTargetLanguage();
    seen.push(language);
    choose = chooseLanguage;
    return null;
  }
  const app = (uid: string, languages = ['HY', 'DE']) => (
    <TargetLanguageProvider key={uid} uid={uid} learners={languages.map(language => ({language, active: true}))}>
      <Tab />
      <Tab />
    </TargetLanguageProvider>
  );
  let screen!: ReactTestRenderer;
  await act(async () => { screen = create(app('one')); });
  expect(seen).toEqual(['HY', 'HY']);
  await act(async () => choose('DE'));
  expect(seen.slice(-2)).toEqual(['DE', 'DE']);
  await act(async () => screen.unmount());
  seen.length = 0;
  await act(async () => { screen = create(app('one')); });
  expect(seen).toEqual(['DE', 'DE']);
  await act(async () => screen.update(app('two')));
  expect(seen.slice(-2)).toEqual(['HY', 'HY']);
  await act(async () => screen.update(app('one', ['HY'])));
  expect(seen.at(-1)).toBe('HY');
  await act(async () => screen.unmount());
  await act(async () => { screen = create(app('one', ['DE', 'HY'])); });
  expect(seen.at(-1)).toBe('HY');
  await act(async () => screen.unmount());
});
