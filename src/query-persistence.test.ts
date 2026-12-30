import { expect, it } from 'vitest';
import { shouldDehydrateQuery } from './query-persistence';

it('keeps full editions out of the shared cache in both reading directions', () => {
  const saved = (...queryKey: string[]) => shouldDehydrateQuery({ queryKey, state: { status: 'success' } });
  expect(saved('public-book-text', 'de')).toBe(false);
  expect(saved('book-text', 'user', 'es')).toBe(false);
  expect(saved('book-words', 'user', 'EN', 'book')).toBe(false);
  expect(saved('book-parallel-edition', 'de', 'es')).toBe(false);
  expect(saved('book-parallel-edition', 'es', 'de')).toBe(false);
  expect(saved('public-book', 'es')).toBe(true);
  expect(shouldDehydrateQuery({ queryKey: ['public-book', 'es'], state: { status: 'error' } })).toBe(false);
});
