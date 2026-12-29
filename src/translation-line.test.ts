import { expect, it } from 'vitest';
import { isolated, translationLine } from './translation-line';

it('lists translations with the comma of their script', () => {
  expect(translationLine(['wardrobe', 'closet'])).toBe('wardrobe, closet');
  expect(translationLine(['шафа', 'гардероб'])).toBe('шафа, гардероб');
  expect(translationLine(['خزانة', 'دولاب'])).toBe('خزانة، دولاب');
  expect(translationLine(['آدم', 'انسان'])).toBe('آدم، انسان');
  expect(translationLine(['کمد'])).toBe('کمد');
  expect(translationLine([])).toBe('');
});

it('keeps Arabic and Persian text in its own direction inside a left-to-right line', () => {
  expect(isolated('اغلب با فعل مجهول مثل man')).toBe('\u2068اغلب با فعل مجهول مثل man\u2069');
  expect(isolated('often a passive')).toBe('often a passive');
  expect(isolated('')).toBe('');
});
