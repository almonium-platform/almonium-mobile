import { expect, it } from 'vitest';
import { affixIn, affixQuery, formations, matchingGuides, parseAffixes } from './affixes';

it('recognizes affix notation independently of words and other languages', () => {
  expect(affixQuery(' Un‑ ', 'EN')).toBe('un-');
  expect(affixQuery('-ness', 'en')).toBe('-ness');
  for (const word of ['un', 're-enter', 'happiness', '-', 'a - b']) expect(affixQuery(word, 'EN')).toBeNull();
  expect(affixQuery('un-', 'FR')).toBe('un-');
  expect(affixQuery('-LIK', 'TR')).toBe('-lık');
  expect(affixQuery('GE‑…‑ET', 'DE')).toBe('ge-...-et');
  expect(affixQuery('-的', 'JA')).toBe('-的');
});

it('uses the named base for a spelling change and never infers from a matching ending', () => {
  const guide = {language: 'en', form: '-ness', kind: 'suffix', variants: [], caution: 'Watch the spelling.', patterns: [{
    meaning: 'A quality', productivity: 'Works with many adjectives.', baseClass: 'adjective', resultClass: 'noun',
    examples: [{base: 'happy', word: 'happiness', baseAvailable: true, wordAvailable: false, gloss: 'the state of being happy'}],
  }]};
  const catalogue = parseAffixes([guide], 'EN');
  expect(formations(catalogue, 'happiness')[0].pair.base).toBe('happy');
  expect(formations(catalogue, 'business')).toEqual([]);
  expect(formations([{...catalogue[0], patterns: [...catalogue[0].patterns, ...catalogue[0].patterns]}], 'happiness')).toHaveLength(1);
  expect(() => parseAffixes([{...guide, kind: 'circumfix'}], 'EN')).toThrow();
  expect(() => parseAffixes([guide], 'DE')).toThrow();
  expect(() => parseAffixes([{...guide, patterns: []}], 'EN')).toThrow();
  expect(parseAffixes([], 'DE')).toEqual([]);
});

it('cuts a made word around its affix, or leaves it whole when the spelling does not show it', () => {
  expect(affixIn({form: 'un-', kind: 'prefix'}, 'unhappy')).toEqual({prefix: 'un', stem: 'happy', suffix: ''});
  expect(affixIn({form: '-ness', kind: 'suffix'}, 'happiness')).toEqual({prefix: '', stem: 'happi', suffix: 'ness'});
  expect(affixIn({form: 'in-', kind: 'prefix'}, 'impossible')).toEqual({prefix: '', stem: 'impossible', suffix: ''});
});

it('matches paired variants and highlights only the visible spelling', () => {
  const guide = {language: 'de', form: 'ge-...-t', kind: 'circumfix' as const,
    variants: [{form: 'ge-...-et', when: 'After t'}], patterns: [], caution: ''};
  expect(matchingGuides([guide], 'ge-...-et')).toEqual([guide]);
  expect(affixIn(guide, 'gepunktet')).toEqual({prefix: 'ge', stem: 'punkt', suffix: 'et'});
  expect(affixIn(guide, 'Punkt').stem).toBe('Punkt');
});
