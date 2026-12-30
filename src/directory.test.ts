import {authorShelf, nextWork, sequence, matchingWorks, startingPoint, preferred, lifeOf, openingLanguage, shelfLanguages, shelfRow} from './directory';
import type {BookSummary as Book} from './types';
import {describe, it, expect} from 'vitest';

describe('Library connections', () => {
  const original = {language: 'EN', editionType: 'original', cefrLevel: 'C1', wordCount: 100} as Book;
  const adapted = {...original, editionType: 'adaptation', cefrLevel: 'B1', wordCount: 200} as Book;

  it('browses authors by name, alias and book count without changing the directory', () => {
    const verne = {name: 'Jules Verne', aliases: ['Julio Verne', 'Жюль Верн'], slug: 'verne', works: ['a','b'], description: '', guide: ''};
    const dumas = {...verne, name: 'Alexandre Dumas', aliases: [], slug: 'dumas', works: ['c']};
    const authors = [verne, dumas];
    expect(authorShelf(authors, '', false)).toEqual([dumas, verne]);
    expect(authorShelf(authors, '', true)).toEqual([verne, dumas]);
    for (const term of ['VERNE', ' júlio ', 'жюль']) expect(authorShelf(authors, term, false)).toEqual([verne]);
    expect(authorShelf(authors, 'absent', false)).toEqual([]);
    const editions = [{...original, workSlug: 'a'}, {...adapted, workSlug: 'a'}, {...original, language: 'FR', workSlug: 'c'}] as Book[];
    expect(authorShelf(authors, '', true, editions, 'EN')).toEqual([{...verne, works: ['a']}]);
    expect(authorShelf(authors, '', true, editions, '')).toEqual([verne, dumas]);
    expect(authors).toEqual([verne, dumas]);
  });

  it('finds every work by a localized name or series title', () => {
    const index = {authors: [{name: 'Jules Verne', aliases: ['Julio Verne'], slug: 'verne', works: ['a','b'], description: '', guide: ''}], series: []};
    expect([...matchingWorks(index, 'júlio')]).toEqual(['a', 'b']);
    expect([...matchingWorks({authors: [], series: [{name: 'Alice', order: 'ordered', slug: 'a', works: ['x']}]}, 'alice')]).toEqual(['x']);
  });
  it('recommends the easiest rated edition, but continues in the current language and kind', () => {
    const translation = {...adapted, language: 'ES', editionType: 'human_translation'} as Book;
    expect(startingPoint([original, translation])).toBe(original);
    expect(startingPoint([translation])).toBe(translation);
    expect(startingPoint([original, adapted])).toBe(adapted);
    expect(startingPoint([{...adapted, levelProvisional: true}, original])).toBe(original);
    expect(preferred([adapted, original], original)).toBe(original);
  });
});
it('counts missing volumes and never skips one in a sequential story', () => {
  const series = {name: 'Set', slug: 'set', order: 'ordered' as const, works: ['a', 'c'],
    volumes: [{workSlug: 'a'}, {catalogWorkId: 'b'}, {workSlug: 'c'}]};
  expect(sequence(series).length).toBe(3);
  expect(nextWork(series, 'a')).toBeUndefined();
  expect(nextWork({...series, order: 'independent'}, 'a')).toBe('c');
});

describe('an author’s shelf', () => {
  const book = (workSlug: string, language: string, editionType: string, cefrLevel: string) => ({id: workSlug + language + cefrLevel, workSlug, language, editionType, cefrLevel}) as Book;
  const books = [book('a', 'EN', 'original', 'C1'), book('a', 'EN', 'adaptation', 'B1'), book('a', 'DE', 'human_translation', 'C1'), book('b', 'EN', 'original', 'B2')];

  it('splits a description into the role and the years', () => {
    expect(lifeOf('British writer (1859–1930)')).toEqual({role: 'British writer', years: '1859–1930'});
    expect(lifeOf('Ancient Greek poet')).toEqual({role: 'Ancient Greek poet', years: ''});
  });
  it('opens in a language the reader learns, else the one the works were written in', () => {
    expect(shelfLanguages(books)).toEqual([{language: 'EN', count: 2}, {language: 'DE', count: 1}]);
    expect(openingLanguage(books, ['UK', 'DE'])).toBe('DE');
    expect(openingLanguage(books, [])).toBe('EN');
  });
  it('lists the editions of a work easiest first and keeps a work the language lacks', () => {
    const row = shelfRow('a', books, 'EN');
    expect(row?.book.editionType).toBe('original');
    expect(row?.editions.map((edition) => edition.cefrLevel)).toEqual(['B1', 'C1']);
    expect(shelfRow('b', books, 'DE')).toEqual({book: books[3], editions: []});
    expect(shelfRow('c', books, 'EN')).toBeNull();
  });
});
