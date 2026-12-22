import { describe, expect, it } from 'vitest';

import type { VocabularyProfile } from './types';
import { compareVocabulary } from './vocabulary';

const profile = (wordsFor95: number | null, wordsFor98: number | null): VocabularyProfile => ({
  words: 160000, names: 4800, headwords: 6500, sentenceWords: 17.8, wordsFor95, wordsFor98, coverage: [],
});

describe('compareVocabulary', () => {
  it('puts the editions side by side at 98%, to the hundred', () => {
    const comparison = compareVocabulary([{ id: 'original', vocabulary: profile(6183, 17291) }, { id: 'b1', vocabulary: profile(3097, 6183) }])!;
    expect(comparison.percent).toBe(98);
    expect(comparison.rows.map((row) => [row.edition.id, row.words])).toEqual([['original', 17300], ['b1', 6200]]);
    expect(comparison.rows[0].share).toBe(1);
  });

  it('tells the whole group at 95% when one edition asks for too much at 98%', () => {
    const comparison = compareVocabulary([{ vocabulary: profile(12635, 37311) }, { vocabulary: profile(5000, 9000) }])!;
    expect(comparison.percent).toBe(95);
    expect(comparison.rows.map((row) => row.words)).toEqual([12600, 5000]);
  });

  it('says nothing of an edition nobody has counted, or whose words no list has', () => {
    expect(compareVocabulary([{}, { vocabulary: null }])).toBeNull();
    expect(compareVocabulary([{ vocabulary: profile(null, null) }])).toBeNull();
  });
});
