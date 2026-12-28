import { describe, expect, it } from 'vitest';

import { allEditions, authorSurname, editionLabel, editionLevels, filterLibrary, hyphenateForWidth, libraryEntries, presentLevels, shelfRows, shortTitle, thousands } from './shelf';
import type { BookSummary } from './types';

const book = (over: Partial<BookSummary>): BookSummary => ({
  id: 'id', workSlug: 'work', title: 'Title', author: 'Some Author', publicationYear: 1800, coverUrl: null, wordCount: 10_000,
  language: 'EN', cefrLevel: 'B2', progressPercentage: null, currentChapter: null, place: null, chapterCount: null, hasParallelTranslation: true, hasTranslation: true, isTranslation: false,
  ...over,
});

describe('the typographic cover', () => {
  it('carries the short title and the surname, never the app name', () => {
    expect(shortTitle('Frankenstein; or, The Modern Prometheus')).toBe('Frankenstein');
    expect(shortTitle('Alice’s Adventures in Wonderland: A Tale')).toBe('Alice’s Adventures in Wonderland');
    expect(shortTitle('Dubliners')).toBe('Dubliners');
    expect(authorSurname('Mary Shelley')).toBe('Shelley');
    expect(authorSurname('H. G. Wells')).toBe('Wells');
    expect(authorSurname('Dumas, Alexandre')).toBe('Dumas');
    expect(authorSurname('')).toBe('');
  });
  it('hyphenates only a word wider than the cover', () => {
    expect(hyphenateForWidth('Pride and Prejudice', 9)).toBe('Pride and Prejudice');
    expect(hyphenateForWidth('Frankenstein', 9)).toBe('Franke\u00ADnstein');
    expect(hyphenateForWidth('Adventures', 9)).toBe('Adven\u00ADtures');
    expect(hyphenateForWidth('Frankenstein', 20)).toBe('Frankenstein');
  });
});

describe('the shelf', () => {
  it('shows a book once, with offline as a state of the row', () => {
    const started = [book({ id: 'a', progressPercentage: 12 }), book({ id: 'b', progressPercentage: 41 })];
    const downloads = [book({ id: 'a' }), book({ id: 'c', progressPercentage: null }), book({ id: 'd', language: 'DE' })];
    const rows = shelfRows(started, downloads, 'EN');
    expect(rows.map((row) => [row.book.id, row.offline, row.progress])).toEqual([['a', true, 12], ['b', false, 41], ['c', true, 0]]);
  });
});

describe('the library', () => {
  const books = [
    book({ id: 'pp-b2', workSlug: 'pride', title: 'Pride and Prejudice', author: 'Jane Austen', cefrLevel: 'B2', wordCount: 122_000 }),
    book({ id: 'pp-c1', workSlug: 'pride', title: 'Pride and Prejudice', author: 'Jane Austen', cefrLevel: 'C1', wordCount: 122_400 }),
    book({ id: 'tm', workSlug: 'time', title: 'The Time Machine', author: 'H. G. Wells', cefrLevel: 'B1', wordCount: 33_000 }),
    book({ id: 'fr-c1', workSlug: 'frank', title: 'Frankenstein', author: 'Mary Shelley', cefrLevel: 'C1', wordCount: 75_000 }),
    book({ id: 'fr-b2', workSlug: 'frank', title: 'Frankenstein', author: 'Mary Shelley', cefrLevel: 'B2', wordCount: 74_000 }),
  ];
  it('folds level editions into one entry, sorted by level then title', () => {
    const entries = libraryEntries(books, new Set(['fr-c1']));
    expect(entries.map((entry) => [entry.title, entry.levels.join(' · '), entry.book.id, entry.onShelf])).toEqual([
      ['The Time Machine', 'B1', 'tm', false],
      ['Frankenstein', 'B2 · C1', 'fr-c1', true],
      ['Pride and Prejudice', 'B2 · C1', 'pp-b2', false],
    ]);
    expect(presentLevels(entries)).toEqual(['B1', 'B2', 'C1']);
  });
  it('carries the line that sells the work, from whichever edition has one', () => {
    const hook = 'A scientist makes a man and cannot bear to look at him.';
    const entries = libraryEntries([
      ...books.filter((entry) => entry.workSlug === 'pride'),
      book({ id: 'fr-c1', workSlug: 'frank', title: 'Frankenstein', author: 'Mary Shelley', cefrLevel: 'C1', hook }),
      book({ id: 'fr-b2', workSlug: 'frank', title: 'Frankenstein', author: 'Mary Shelley', cefrLevel: 'B2', hook: null }),
      book({ id: 'tm', workSlug: 'time', title: 'The Time Machine', author: 'H. G. Wells', cefrLevel: 'B1', hook: '  ' }),
    ]);
    expect(entries.map((entry) => [entry.title, entry.book.id, entry.hook])).toEqual([
      ['The Time Machine', 'tm', null],
      ['Frankenstein', 'fr-b2', hook],
      ['Pride and Prejudice', 'pp-b2', null],
    ]);
  });
  it('filters by words, level and length', () => {
    const entries = books;
    expect(libraryEntries(filterLibrary(entries, { ...allEditions, search: 'wells', level: null, length: null })).map((entry) => entry.title)).toEqual(['The Time Machine']);
    expect(libraryEntries(filterLibrary(entries, { ...allEditions, search: '', level: 'C1', length: null })).map((entry) => entry.title)).toEqual(['Frankenstein', 'Pride and Prejudice']);
    expect(libraryEntries(filterLibrary(entries, { ...allEditions, search: '', level: null, length: 'MEDIUM' })).map((entry) => entry.title)).toEqual(['The Time Machine']);
    expect(libraryEntries(filterLibrary(entries, { ...allEditions, search: '', level: 'B1', length: 'LONG' }))).toEqual([]);
  });
  it('says which editions a work actually has, original first, and promises no other level', () => {
    const editions = editionLevels([
      book({ id: 'b2', cefrLevel: 'B2', editionType: 'adaptation' }),
      book({ id: 'c1', cefrLevel: 'C1', editionType: 'original' }),
      book({ id: 'c1-again', cefrLevel: 'C1', editionType: 'original' }),
      book({ id: 'uk', cefrLevel: 'C1', isTranslation: true, editionType: 'machine_translation' }),
    ]);
    const t = (key: string, options?: Record<string, unknown>) => key.replace('{level}', String(options?.level));
    expect(editions.map((edition) => editionLabel(t, edition))).toEqual(['Original C1', 'Adapted B2', 'Machine translation C1']);
    expect(libraryEntries([book({ id: 'b2', cefrLevel: 'B2', editionType: 'adaptation' }), book({ id: 'c1', cefrLevel: 'C1', editionType: 'original' })])[0].editions)
      .toEqual([{ kind: 'original', level: 'C1' }, { kind: 'adapted', level: 'B2' }]);
  });
  it('names a lightly modernised C1 edition separately from its original', () => {
    const editions = editionLevels([
      book({ id: 'original-c1', cefrLevel: 'C1', editionType: 'original' }),
      book({ id: 'modern-c1', cefrLevel: 'C1', editionType: 'adaptation', literaryRegister: 'lightly modernised' }),
    ]);
    const t = (key: string, options?: Record<string, unknown>) => key.replace('{level}', String(options?.level));
    expect(editions.map((edition) => editionLabel(t, edition))).toEqual(['Original C1', 'Lightly modernised C1']);
  });
  it('rounds word counts to thousands', () => {
    expect(thousands(122_400)).toBe('122k');
    expect(thousands(27_500)).toBe('28k');
    expect(thousands(640)).toBe('640');
  });
});


describe('multiple adaptation levels in one work', () => {
  it.each(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const)('opens the exact %s edition selected by the level filter', (level) => {
    const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
    const raw = levels.map((cefrLevel) => book({ id: cefrLevel, cefrLevel, editionType: 'adaptation' }));
    const entries = libraryEntries(raw, new Set(['C2']));
    expect(libraryEntries(filterLibrary(raw, { ...allEditions, level }), new Set(['C2']))[0].book.id).toBe(level);
    expect(presentLevels(entries)).toEqual(levels);
    expect(entries[0].book.id).toBe('C2');
  });
  it('applies the length filter to the edition that will actually open', () => {
    const entries = [book({ id: 'a2', cefrLevel: 'A2', wordCount: 10000 }), book({ id: 'b1', cefrLevel: 'B1', wordCount: 50000 })];
    expect(libraryEntries(filterLibrary(entries, { ...allEditions, search: '', level: 'B1', length: 'LONG' }))[0].book.id).toBe('b1');
    expect(libraryEntries(filterLibrary(entries, { ...allEditions, search: '', level: 'B1', length: 'SHORT' }))).toEqual([]);
  });
});

it('matches titles from the same work and narrows the exact edition before grouping', () => {
  const ai = book({ id: 'ai', title: 'El proceso', otherTitles: ['Der Prozess', 'The Trial'], editionType: 'machine_translation', isTranslation: true });
  const human = { ...ai, id: 'human', editionType: 'human_translation', hasParallelTranslation: false };
  const editions = [human, ai, book({ id: 'adapted', editionType: 'adaptation' }), book({ id: 'original', editionType: 'original' })];
  const filters = { ...allEditions, search: ' THE trial ', type: 'translation' as const };
  expect(filterLibrary(editions, filters)).toEqual([human, ai]);
  expect(filterLibrary(editions, { ...filters, type: 'machine_translation', search: 'der prozess' })).toEqual([ai]);
  expect(filterLibrary(editions, { ...filters, type: 'human_translation' })).toEqual([human]);
  expect(filterLibrary(editions, { ...allEditions, type: 'adaptation' }).map(item => item.id)).toEqual(['adapted']);
  expect(filterLibrary(editions, { ...allEditions, type: 'original' }).map(item => item.id)).toEqual(['original']);
  expect(libraryEntries(filterLibrary(editions, { ...filters, parallel: true }), new Set(['human']))[0].book.id).toBe('ai');
});
