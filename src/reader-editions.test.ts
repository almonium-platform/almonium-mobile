import { describe, expect, it } from 'vitest';
import { readingLevels, byCefrLevel, chooseCompanion, companionEditions, editionLabel, originalEditionLink, ownLanguageCompanion, isOtherEditionTranslation, parallelEditionPath, swapReaderParams, translatedEditions, translationCredit, translationSourceId } from './reader-editions';
import { parallelScript } from './reader-parallel';
import type { BookEditionVariant } from './types';

const original: BookEditionVariant = {id: 'one', editionSlug: 'original', language: 'EN', cefrLevel: 'C1', editionType: 'original'};
const adapted: BookEditionVariant = {id: 'two', editionSlug: 'b2', language: 'EN', cefrLevel: 'B2', editionType: 'adaptation'};
const ukrainian: BookEditionVariant = {id: 'three', aligned: true, editionSlug: 'uk', language: 'UK', cefrLevel: 'C1', editionType: 'machine_translation'};

describe('edition-addressed reading', () => {
  it('lists published translations in other languages of this work even without alignment', () => {
    const book = { workSlug: 'dracula', language: 'EN' };
    const translation = { ...ukrainian, ...book, language: 'UK', title: 'Дракула', aligned: false, isTranslation: true };
    expect(translatedEditions(book, [
      translation, { ...translation, language: 'EN' }, { ...translation, workSlug: 'other' },
      { ...translation, editionSlug: undefined }, { ...translation, isTranslation: false },
    ])).toEqual([translation]);
  });

  it('orders editions and translations from A1 to C2 with provisional levels hidden last', () => {
    expect([original, adapted].sort(byCefrLevel)).toEqual([adapted, original]);
    const book = { workSlug: 'dracula', language: 'EN' };
    const hard = { ...ukrainian, workSlug: book.workSlug, title: 'Дракула', isTranslation: true };
    const easy = { ...hard, editionSlug: 'fr', language: 'FR', cefrLevel: 'A2' as const };
    const unrated = { ...easy, editionSlug: 'de', language: 'DE', levelProvisional: true };
    expect(translatedEditions(book, [unrated, hard, easy]).map(row => [row.editionSlug, row.cefrLevel]))
      .toEqual([['fr', 'A2'], ['uk', 'C1'], ['de', null]]);
  });

  it('links to the original even without alignment or a learner in its language', () => {
    const book = { isTranslation: true, languageVariants: [adapted, ukrainian, original] };
    expect(originalEditionLink(book, [adapted, original])).toEqual({ original, native: true });
    expect(originalEditionLink(book, [])).toEqual({ original, native: false });
    expect(originalEditionLink({ ...book, isTranslation: false }, [original])).toBeUndefined();
    expect(originalEditionLink({ ...book, languageVariants: [adapted] }, [adapted])).toBeUndefined();
  });

  it('names human translators and labels machine editions regardless of their translator metadata', () => {
    const t = (key: string, values?: Record<string, string | number>) => key.replace('{translator}', String(values?.translator));
    expect(translationCredit(t, { editionType: 'machine_translation', translator: 'AI (neutral)' })).toBe('Machine translation');
    expect(translationCredit(t, { editionType: 'machine_translation' })).toBe('Machine translation');
    expect(translationCredit(t, { editionType: 'human_translation', translator: 'Jane Doe' })).toBe('Translated by Jane Doe');
    expect(translationCredit(t, { editionType: 'human_translation' })).toBeNull();
  });

  it('distinguishes original-derived translations from ones made for the adaptation', () => {
    const inherited = {...ukrainian, sourceEditionSlug: 'original'};
    const direct = {...ukrainian, sourceEditionSlug: 'b2'};
    expect(isOtherEditionTranslation(inherited, adapted)).toBe(true);
    expect(isOtherEditionTranslation(direct, adapted)).toBe(false);
    expect(isOtherEditionTranslation(original, adapted)).toBe(false);
    expect(isOtherEditionTranslation(inherited, original)).toBe(false);
    expect(editionLabel(inherited, adapted)).toContain('not this adaptation');
    expect(editionLabel(direct, adapted)).not.toContain('not this adaptation');
  });
  it('offers only other-language editions as companions', () => {
    expect(companionEditions([original, adapted, ukrainian], 'two')).toEqual([ukrainian]);
    expect(chooseCompanion([original, adapted, ukrainian], 'two', 'original', ['UK'])).toEqual(ukrainian);
    expect(chooseCompanion([original, adapted, ukrainian], 'two', undefined, ['UK'])).toEqual(ukrainian);
    expect(chooseCompanion([original, adapted, ukrainian], 'two', undefined, [])).toBeUndefined();
  });
  it('finds the edition in the reader’s own language: fluent, not the book’s, the phone’s first', () => {
    const french = { ...ukrainian, id: 'four', editionSlug: 'fr', language: 'FR' };
    const variants = [original, ukrainian, french];
    expect(ownLanguageCompanion(variants, 'one', 'EN', ['EN', 'FR', 'UK'], ['UK'])).toEqual(ukrainian);
    expect(ownLanguageCompanion(variants, 'one', 'EN', ['FR', 'UK'], ['DE'])).toEqual(french);
    expect(ownLanguageCompanion([original, french], 'one', 'EN', ['UK'], ['UK'])).toBeUndefined();
    expect(ownLanguageCompanion(variants, 'one', 'EN', ['EN'], ['EN'])).toBeUndefined();
  });
  it('skips an unaligned translation even when it is the remembered choice or the fluent default', () => {
    const human = { ...ukrainian, id: 'human', editionSlug: 'fr-human', language: 'FR', aligned: false };
    const variants = [original, human, ukrainian];
    expect(companionEditions(variants, original.id)).toEqual([ukrainian]);
    expect(chooseCompanion(variants, original.id, human.editionSlug, ['FR'])).toBeUndefined();
    expect(chooseCompanion(variants, original.id, 'FR', ['FR'])).toBeUndefined();
    expect(chooseCompanion(variants, original.id, undefined, ['FR', 'UK'])).toBe(ukrainian);
  });
  it('keeps downloaded-only metadata readable without inventing a companion slug', () => {
    expect(companionEditions([{id: 'one', language: 'EN'}], 'one')).toEqual([]);
  });
  it('labels edition identity and encodes the request path', () => {
    expect(editionLabel(adapted)).toBe('EN · B2 · adaptation');
    expect(parallelEditionPath('book one', 'en/b2')).toBe('/public/books/book%20one/parallel-edition/en%2Fb2');
  });
  it('disables enhancement in single mode and safely quotes language input', () => {
    expect(parallelScript('EN', 'off')).toBe('');
    expect(() => new Function(parallelScript("en';throw Error('oops');//", 'on-demand'))).not.toThrow();
    expect(parallelScript('EN', 'inline')).toContain("side === 'secondary'");
  });
});


describe('companion identity across adaptation levels', () => {
  it.each(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const)('keeps %s identity separate from original-derived Ukrainian', (level) => {
    const primary = {...adapted, cefrLevel: level, editionSlug: `book-${level}`};
    const inherited = {...ukrainian, sourceEditionSlug: 'original'};
    const direct = {...ukrainian, sourceEditionSlug: primary.editionSlug};
    expect(editionLabel(primary)).toBe(`EN · ${level} · adaptation`);
    expect(isOtherEditionTranslation(inherited, primary)).toBe(true);
    expect(isOtherEditionTranslation(direct, primary)).toBe(false);
  });
});

describe('reading the companion as the main edition', () => {
  const translated = {...ukrainian, sourceEditionSlug: original.editionSlug};

  it('moves the reader and its progress to the translation while keeping the original beside it', () => {
    expect(swapReaderParams(original, translated, 'chapter-11')).toEqual({
      bookId: translated.id, slug: 'uk', language: 'UK', parallel: 'original', chapter: '11',
    });
    expect(swapReaderParams(translated, original, 'chapter-0')?.chapter).toBe('0');
  });

  it('keeps the exact companion between sibling translations and avoids guessing unlinked chapters', () => {
    const other = {...translated, id: 'four', language: 'ES', editionSlug: 'es'};
    expect(swapReaderParams(translated, other, 'chapter-5')?.parallel).toBe('uk');
    expect(swapReaderParams(original, ukrainian, 'chapter-5')).toBeUndefined();
    expect(swapReaderParams(original, translated, 'preface')).toBeUndefined();
    expect(swapReaderParams(original, adapted, 'chapter-2')).toBeUndefined();
  });
});

it('requests and finds pending translations against the source from any edition', () => {
  const translation = { id: ukrainian.id, originalId: original.id, languageVariants: [ukrainian, original] };
  expect(translationSourceId(translation)).toBe(original.id);
  expect(translationSourceId({ ...translation, languageVariants: [] })).toBe(original.id);
  expect(translationSourceId({ ...translation, originalId: ukrainian.id })).toBe(original.id);
  expect(translationSourceId({ id: original.id, languageVariants: [] })).toBe(original.id);
});

it('keeps the current level, aligned siblings and their source separate from companions', () => {
  const current = { ...adapted, sourceEditionSlug: original.editionSlug };
  const sibling = { ...current, id: '4', editionSlug: 'b1', cefrLevel: 'B1' as const, aligned: true };
  const source = { ...original, aligned: true };
  expect(readingLevels([source, current, sibling, ukrainian, { ...sibling, id: '5', aligned: false },
    { ...sibling, id: '6', sourceEditionSlug: 'other' }], current.id)).toEqual([sibling, current, source]);
});
