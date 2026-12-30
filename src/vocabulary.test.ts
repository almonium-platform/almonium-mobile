import { describe, expect, it } from 'vitest';

import { compareVocabulary } from './vocabulary';

const edition = (id: string, wordsFor95: number | null, language = 'EN') => ({
  id, language, vocabulary: { words: 160000, names: 4800, headwords: 6500, sentenceWords: 17.8, wordsFor95, wordsFor98: null, coverage: [] },
});

describe('compareVocabulary', () => {
  it('puts the editions side by side, to the hundred, the most words first', () => {
    const rows = compareVocabulary([edition('b1', 3097), edition('original', 6183)])!;
    expect(rows.map((row) => [row.edition.id, row.words, row.beyond, row.share])).toEqual([['original', 6200, false, 1], ['b1', 3100, false, 0.5]]);
  });

  it('says "more than 30,000" of a text past the word lists instead of leaving it out', () => {
    const rows = compareVocabulary([edition('b2', 15000), edition('original', 79176), edition('unlisted', null)])!;
    expect(rows.map((row) => [row.edition.id, row.words, row.beyond, row.share])).toEqual([
      ['unlisted', 30000, true, 1], ['original', 30000, true, 1], ['b2', 15000, false, 0.5],
    ]);
  });

  it('shows a single counted edition in any language', () => {
    expect(compareVocabulary([edition('hu', 5841, 'HU')])?.[0].words).toBe(5800);
    expect(compareVocabulary([edition('uk', 62738, 'UK')])?.[0].beyond).toBe(true);
  });

  it('leaves out editions without a vocabulary profile', () => {
    expect(compareVocabulary([{ language: 'EN' }, { language: 'EN', vocabulary: null }])).toBeNull();
  });
});
