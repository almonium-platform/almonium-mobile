import {expect, it} from 'vitest';
import {inView, partsOf} from './daily-read';
import {shouldDehydrateQuery} from './query-persistence';

it('matches whole words, with offsets for Discover and precise on-screen evidence', () => {
  const parts = partsOf('🐾 Fox foxes. A cat!', 'EN', ['fox', 'cat']);
  expect(parts.filter(p => p.target).map(p => p.start)).toEqual([2, 15]);
  const lines = [{text: '🐾 Fox foxes. ', y: 0, height: 30}, {text: 'A cat!', y: 30, height: 30}];
  expect([...inView(parts, lines, 0, 48)]).toEqual(['fox']);
  expect([...inView(parts, lines, 15, 60)]).toEqual(['cat']);
  expect([...inView(parts, lines, 31, 60)]).toEqual([]);
});

it('leaves the personal story out of the shared device cache', () => {
  expect(shouldDehydrateQuery({queryKey: ['daily-read', 'uid', 'EN'], state: {status: 'success'}})).toBe(false);
});
