import { describe, expect, it } from 'vitest';

import { restInOriginal, sampleLabel } from './book-sample';
import { t } from './i18n';
import type { BookEditionVariant } from './types';

const original: BookEditionVariant = { id: 'one', editionSlug: 'original', language: 'EN', cefrLevel: 'C1', editionType: 'original' };
const first: BookEditionVariant = {
  id: 'two', editionSlug: 'b1', language: 'EN', cefrLevel: 'B1', editionType: 'adaptation', sourceEditionSlug: 'original',
  sample: { chapters: 1, of: 21, next: 3 },
};

describe('a level published as its first chapter', () => {
  it('is named so, and a whole book is not', () => {
    expect(sampleLabel(t, first)).toBe('first chapter');
    expect(sampleLabel(t, { sample: { chapters: 2, of: 21, next: 4 } })).toBe('first 2 chapters');
    expect(sampleLabel(t, { sample: { chapters: 1, of: 8, next: 4, oneStory: true } })).toBe('one story');
    expect(sampleLabel(t, original)).toBeNull();
    expect(sampleLabel(t, { sample: null })).toBeNull();
  });

  it('goes on in the original it was made from, where it stops', () => {
    expect(restInOriginal([original, first], first)).toEqual({ bookId: 'one', slug: 'original', language: 'EN', chapter: '3' });
  });

  it('offers no way on without the original, or without a place in it', () => {
    expect(restInOriginal([first], first)).toBeNull();
    expect(restInOriginal([original, first], { ...first, sample: { chapters: 1, of: 21, next: null } })).toBeNull();
    expect(restInOriginal([original], original)).toBeNull();
    expect(restInOriginal([original], undefined)).toBeNull();
  });
});
