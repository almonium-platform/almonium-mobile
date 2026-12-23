import { describe, expect, it } from 'vitest';

import {
  bookExampleParts, bookExampleReaderParams, bookExamplesFor, bookSourceLine, parseBookExamples,
  type BookExample, type BookExampleSource,
} from './book-examples';
import { t } from './i18n';

const anne: BookExampleSource = {
  editionSlug: 'anne-of-green-gables-en-original-b1', title: 'Anne of Green Gables', author: 'L. M. Montgomery',
  cefrLevel: 'B1', editionType: 'adaptation',
};
const sentence: BookExample = {
  text: 'All kinds of mornings are interesting, don’t you think?', wordStart: 4, wordEnd: 9, chapterSequence: 4, book: anne,
};

describe('book sentences under a sense', () => {
  it('keeps the sentences of each sense and leaves out what it cannot show', () => {
    const answer = parseBookExamples({
      entry: 'kind', language: 'EN',
      senses: [
        { senseKey: 'a', examples: [sentence, { ...sentence, book: { ...anne, editionType: 'abridgement' } }, { ...sentence, text: '' }, null] },
        { senseKey: 'b', examples: [{ ...sentence, wordStart: '4' }] },
        { senseKey: 'c', examples: [{ ...sentence, book: { ...anne, author: null, cefrLevel: null, editionType: 'original' } }] },
        { examples: [sentence] },
      ],
    });
    expect(answer.map((sense) => sense.senseKey)).toEqual(['a', 'c']);
    expect(answer[0].examples).toEqual([sentence]);
    expect(answer[1].examples[0].book).toMatchObject({ author: null, cefrLevel: null, editionType: 'original' });
    expect(bookExamplesFor(answer, 'a')).toEqual([sentence]);
    expect(bookExamplesFor(answer, 'b')).toEqual([]);
    expect(bookExamplesFor(answer, null)).toEqual([]);
    expect(bookExamplesFor(undefined, 'a')).toEqual([]);
  });

  it('reads an empty or broken answer as no sentences', () => {
    expect(parseBookExamples({ entry: 'kind', language: 'EN', senses: [] })).toEqual([]);
    expect(parseBookExamples({ status: 500 })).toEqual([]);
    expect(parseBookExamples(null)).toEqual([]);
  });

  it('cuts the sentence around its word by code points, not UTF-16 units', () => {
    expect(bookExampleParts(sentence)).toEqual({ before: 'All ', word: 'kinds', after: ' of mornings are interesting, don’t you think?' });
    // The musical sign is one code point and two UTF-16 units: a cut by units would start one letter early.
    expect(bookExampleParts({ ...sentence, text: '𝄞 a kind word', wordStart: 4, wordEnd: 8 }))
      .toEqual({ before: '𝄞 a ', word: 'kind', after: ' word' });
    expect(bookExampleParts({ ...sentence, text: 'kind', wordStart: 2, wordEnd: 40 })).toEqual({ before: 'ki', word: 'nd', after: '' });
  });

  it('says whose text a sentence is: the author’s, a level of ours, or a translation', () => {
    expect(bookSourceLine({ ...anne, editionType: 'original' }, t)).toBe('Anne of Green Gables · L. M. Montgomery');
    expect(bookSourceLine({ ...anne, editionType: 'original', author: null }, t)).toBe('Anne of Green Gables');
    expect(bookSourceLine(anne, t)).toBe('Anne of Green Gables · B1 version');
    expect(bookSourceLine({ ...anne, cefrLevel: null }, t)).toBe('Anne of Green Gables · adapted version');
    expect(bookSourceLine({ ...anne, editionType: 'machine_translation' }, t)).toBe('Anne of Green Gables · translation');
    expect(bookSourceLine({ ...anne, editionType: 'human_translation' }, t)).toBe('Anne of Green Gables · translation');
  });

  it('addresses the reader by the book’s id, with the chapter and the sentence to open at', () => {
    const book = { id: '01a213b0-897b-713a-8b51-cdd973bdb973', language: 'EN', title: 'Anne of Green Gables' };
    expect(bookExampleReaderParams(sentence, book)).toEqual({
      bookId: book.id, language: 'EN', title: 'Anne of Green Gables', slug: anne.editionSlug, chapter: '4', passage: sentence.text,
    });
    expect(Array.from(bookExampleReaderParams({ ...sentence, text: '𝄞'.repeat(400) }, book).passage)).toHaveLength(300);
  });
});
