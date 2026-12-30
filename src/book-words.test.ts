import { expect, it } from 'vitest';
import { savedChapters, savedSequence } from './book-words';
import { chapterEndScript } from './reader-chapters';

it('combines split chapters while keeping the exact source of each save', () => {
  const word = { itemId: 'one', entry: 'apple', meaning: 'pomme', context: null, chapter: 1, sequence: 0 };
  const next = { ...word, itemId: 'two', sequence: 1 };
  const unknown = { ...word, itemId: 'three', sequence: null, chapter: null };
  expect(savedChapters([word, next, unknown])).toEqual([
    { chapter: 1, items: [word, next] }, { chapter: null, items: [unknown] },
  ]);
  expect(savedSequence('chapter-0')).toBe(0);
  expect(savedSequence('front')).toBeUndefined();
});

it('offers private practice even without curated words, without sending sentences to the web view', () => {
  const script = chapterEndScript({ index: 0, savedLabel: 'Saved here · 2', title: '', note: '', words: [], shown: 3, allLabel: '', next: null });
  expect(script).toContain('Saved here · 2');
  expect(script).toContain("type: 'saved-practice'");
});
