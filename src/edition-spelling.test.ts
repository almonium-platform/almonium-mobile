import { describe, expect, it } from 'vitest';

import { spellingLabel } from './edition-spelling';

describe('spellingLabel', () => {
  it('says British, American or both', () => {
    expect(spellingLabel('en-GB')).toBe('British spelling');
    expect(spellingLabel('en-US')).toBe('American spelling');
    expect(spellingLabel('mixed')).toBe('British and American spelling');
  });

  it('says nothing of a book that does not say, or of a label it does not know', () => {
    expect(spellingLabel(null)).toBeNull();
    expect(spellingLabel(undefined)).toBeNull();
    expect(spellingLabel('en-AU')).toBeNull();
    expect(spellingLabel('toString')).toBeNull();
  });
});
