import {expect, it} from 'vitest';
import {newlyVisible} from './encounters';

it('only reports saved words once per reader visit', () => {
  const seen = new Set<string>();
  const saved = new Set(['fox', 'hare']);
  expect(newlyVisible(['Fox', 'fox', 'bee', null], saved, seen)).toEqual(['fox']);
  expect(newlyVisible(['FOX', 'Hare'], saved, seen)).toEqual(['hare']);
  expect(newlyVisible('hare', saved, new Set())).toEqual([]);
});
