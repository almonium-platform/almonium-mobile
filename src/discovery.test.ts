import {describe, expect, it} from 'vitest';
import {collectionsOn, discover, tagId, tags} from './discovery';

describe('book discovery', () => {
  const book = (workSlug: string, subjects = ['FKC', 'FYL'], language = 'EN', cefrLevel = 'B1') =>
    ({workSlug, subjects, language, cefrLevel});

  it('links narrower subjects to their shelf filters', () => {
    expect(tags(['FFC', 'FXD', '1DDU-GB-ESL', '3MNQX']).map(tagId))
      .toEqual(['genre:crime', 'theme:love', 'period:19th', 'place:GB']);
  });

  it('requires three distinct works matching every part of the collection', () => {
    const books = [book('a'), book('a'), book('b'), book('c', ['FYL'])];
    expect(collectionsOn(books)).toEqual([]);
    const rows = collectionsOn([...books, book('d')]);
    expect(rows.length).toBe(1);
    expect([...rows[0].works.keys()]).toEqual(['a', 'b', 'd']);
  });

  it('excludes the work itself, other languages and incidental matches, choosing a suitable edition', () => {
    const source = book('a', ['FKC', 'FYL', '3MN']);
    const shelf = [source, book('a'), book('b', ['FKC'], 'FR'), book('c', ['3MN']),
      book('d', undefined, 'EN', 'C1'), book('d'), book('e', ['FK'])];
    const {similar} = discover(source, shelf);
    expect(similar.map(match => match.book)).toEqual([book('d'), book('e', ['FK'])]);
    expect(similar[0].reasons).toContain('Gothic');
    expect(discover(source, []).similar).toEqual([]);
  });

  it('counts a historical crime code only once and limits the result', () => {
    const shelf = ['a', 'b', 'c', 'd', 'e', 'f'].map(key => book(key, ['FFH']));
    const {similar} = discover(shelf[0], shelf);
    expect(similar.length).toBe(4);
    expect(similar[0].reasons.length).toBe(1);
  });
});
