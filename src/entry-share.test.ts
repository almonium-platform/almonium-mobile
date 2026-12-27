import { describe, expect, it } from 'vitest';

import { entryShareMessage } from './entry-share';

const sense = { key: 'abcdef12-1111-4111-8111-111111111111', headword: 'café au lait', definition: 'du café avec du lait chaud' };

describe('entryShareMessage', () => {
  it('sends the word, its meaning and the public page, opened at one meaning when asked', () => {
    expect(entryShareMessage('https://almonium.com', 'FR', sense, false)).toBe(
      'café au lait: du café avec du lait chaud\nhttps://almonium.com/dictionary/fr/caf%C3%A9%20au%20lait?via=share');
    expect(entryShareMessage('https://almonium.com', 'FR', { ...sense, definition: null }, true)).toBe(
      'café au lait\nhttps://almonium.com/dictionary/fr/caf%C3%A9%20au%20lait?sense=abcdef12');
  });

  it('has nothing to send for a sense without a published entry', () => {
    expect(entryShareMessage('https://almonium.com', 'FR', undefined, true)).toBeNull();
    expect(entryShareMessage('https://almonium.com', 'FR', { ...sense, key: null }, true)).toBeNull();
    expect(entryShareMessage('https://almonium.com', 'EN', { ...sense, headword: 'and/or' }, true)).toBeNull();
  });
});
