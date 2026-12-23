import { describe, expect, it } from 'vitest';

import { spellingLabel, spellingNote } from './edition-spelling';

describe('spellingLabel', () => {
  it('says British, American or both', () => {
    expect(spellingLabel('en-GB')).toBe('British spelling');
    expect(spellingLabel('en-US')).toBe('American spelling');
    expect(spellingLabel('mixed')).toBe('British and American spelling');
  });

  it('says which Portuguese a Portuguese book is in', () => {
    expect(spellingLabel('pt-BR')).toBe('Brazilian Portuguese');
    expect(spellingLabel('pt-PT')).toBe('European Portuguese');
    // a Portuguese original is not respelled, so nothing is said of a change
    expect(spellingNote('pt-BR', true)).toBeNull();
  });

  it('says nothing of a book that does not say, or of a label it does not know', () => {
    expect(spellingLabel(null)).toBeNull();
    expect(spellingLabel(undefined)).toBeNull();
    expect(spellingLabel('en-AU')).toBeNull();
    expect(spellingLabel('de-1996')).toBeNull();
    expect(spellingLabel('toString')).toBeNull();
  });
});

describe('spellingNote', () => {
  it('says that the spelling of an original was updated, in the spelling it now has', () => {
    expect(spellingNote('en-US', true)).toBe('Spelling updated to modern American. No words were changed.');
    expect(spellingNote('en-GB', true)).toBe('Spelling updated to modern British. No words were changed.');
    expect(spellingNote('de-1996', true)).toBe("Spelling updated to today's German. No words were changed.");
  });

  it('says nothing of any other book', () => {
    expect(spellingNote('en-US', false)).toBeNull();
    expect(spellingNote('en-US', undefined)).toBeNull();
    expect(spellingNote('en-US', null)).toBeNull();
    // a book that does not say how it is spelled has nothing to say of a change to it
    expect(spellingNote(null, true)).toBeNull();
    expect(spellingNote('mixed', true)).toBeNull();
    // a German original says nothing until it is in today's spelling
    expect(spellingNote('de-1901', true)).toBeNull();
  });
});
