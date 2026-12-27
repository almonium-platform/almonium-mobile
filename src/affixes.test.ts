import { expect, it } from 'vitest';
import { affixIn, affixQuery, formations, parseAffixes } from './affixes';

it('recognizes affix notation independently of words and other languages', () => {
  expect(affixQuery(' Un‑ ', 'EN')).toBe('un-');
  expect(affixQuery('-ness', 'en')).toBe('-ness');
  for (const word of ['un', 're-enter', 'happiness', '-', 'a - b']) expect(affixQuery(word, 'EN')).toBeNull();
  expect(affixQuery('un-', 'FR')).toBeNull();
});

it('uses the named base for a spelling change and never infers from a matching ending', () => {
  const guide = {language: 'en', form: '-ness', kind: 'suffix', caution: 'Watch the spelling.', patterns: [{
    meaning: 'A quality', productivity: 'Works with many adjectives.', baseClass: 'adjective', resultClass: 'noun',
    examples: [{base: 'happy', word: 'happiness', gloss: 'the state of being happy'}],
  }]};
  const catalogue = parseAffixes([guide], 'EN');
  expect(formations(catalogue, 'happiness')[0].pair.base).toBe('happy');
  expect(formations(catalogue, 'business')).toEqual([]);
  expect(() => parseAffixes([guide], 'DE')).toThrow();
  expect(() => parseAffixes([{...guide, patterns: []}], 'EN')).toThrow();
  expect(parseAffixes([], 'DE')).toEqual([]);
});

it('cuts a made word around its affix, or leaves it whole when the spelling does not show it', () => {
  expect(affixIn({form: 'un-', kind: 'prefix'}, 'unhappy')).toEqual({before: '', affix: 'un', after: 'happy'});
  expect(affixIn({form: '-ness', kind: 'suffix'}, 'happiness')).toEqual({before: 'happi', affix: 'ness', after: ''});
  expect(affixIn({form: 'in-', kind: 'prefix'}, 'impossible')).toEqual({before: 'impossible', affix: '', after: ''});
});
