import { describe, expect, it } from 'vitest';
import { guestTranslationLanguage, readerReturnPath, safeReturnPath } from './guest';

describe('guest reading', () => {
  it('pairs the word card with the phone language, never the book language', () => {
    expect(guestTranslationLanguage(['de-AT', 'en-US'], 'EN')).toBe('DE');
    expect(guestTranslationLanguage(['en-GB'], 'en')).toBe('UK');
    expect(guestTranslationLanguage([], 'UK')).toBe('EN');
    expect(guestTranslationLanguage(['pseudo-x'], 'EN')).toBe('UK');
  });
  it('returns only to in-app paths after signing in', () => {
    expect(safeReturnPath('/reader/abc?slug=x&title=Frankenstein')).toBe('/reader/abc?slug=x&title=Frankenstein');
    expect(safeReturnPath('https://evil.example')).toBeNull();
    expect(safeReturnPath('//evil.example')).toBeNull();
    expect(safeReturnPath(42)).toBeNull();
  });
  it('builds the reader address with its public identity', () => {
    expect(readerReturnPath('id-1', 'shelley-frankenstein-en-orig', 'Frankenstein')).toBe('/reader/id-1?slug=shelley-frankenstein-en-orig&title=Frankenstein');
    expect(safeReturnPath(readerReturnPath('id-1', 'slug', 'A title with spaces'))).not.toBeNull();
    expect(readerReturnPath('id-1', undefined, undefined)).toBe('/reader/id-1');
  });
});

describe('guest library', () => {
  it('opens on the phone language when the library has it, else the fullest shelf', async () => {
    const { defaultGuestLanguage } = await import('./guest');
    const counts = new Map([['EN', 4], ['DE', 7], ['FR', 2]]);
    expect(defaultGuestLanguage(counts, ['fr-CA', 'en-US'])).toBe('FR');
    expect(defaultGuestLanguage(counts, ['ja-JP'])).toBe('DE');
    expect(defaultGuestLanguage(new Map(), ['en'])).toBeNull();
  });

  it('never opens on a quiet language by itself', async () => {
    const { defaultGuestLanguage } = await import('./guest');
    const counts = new Map([['RU', 47], ['UK', 13], ['EN', 4]]);
    expect(defaultGuestLanguage(counts, ['ru-UA', 'uk-UA'])).toBe('UK');
    expect(defaultGuestLanguage(counts, ['ru-RU'])).toBe('UK');
    expect(defaultGuestLanguage(new Map([['RU', 47]]), ['ru-RU'])).toBeNull();
  });
});
