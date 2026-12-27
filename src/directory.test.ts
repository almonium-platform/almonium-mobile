import {matchingWorks, startingPoint, preferred} from './directory';
import type {BookSummary as Book} from './types';
import {describe, it, expect} from 'vitest';

describe('Library connections', () => {
  const original = {language: 'EN', editionType: 'original', cefrLevel: 'C1', wordCount: 100} as Book;
  const adapted = {...original, editionType: 'adaptation', cefrLevel: 'B1', wordCount: 200} as Book;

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
