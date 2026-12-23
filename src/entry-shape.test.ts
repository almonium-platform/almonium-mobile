import { describe, expect, it } from 'vitest';

import { parseDiscoverLookup, type DiscoverForm } from './discover';
import { readingLabel, formLabel, grammarMarks, lexemeFacts, partOfSpeechLabel, relationLabel, senseMarks, type Translate } from './entry-shape';

// The English text is the key, so the test's translator only fills the places.
const t: Translate = (key: string, values: Record<string, string | number> = {}) => key.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''));
const form = (features: Record<string, string>, extra: Partial<DiscoverForm> = {}): DiscoverForm => ({
  form: 'x', features, varieties: [], senses: [], reading: null, note: null, ...extra,
});
const noLabels = parseDiscoverLookup({ senses: [{}] }).senses[0].labels;

describe('entry shape', () => {
  it('labels tour grammar and forms without leaking dictionary codes', () => {
    expect(grammarMarks({classifier: '台'}, 'JA', t)).toEqual(['counter 台']);
    expect(formLabel(form({Number: 'Count'}), t)).toBe('after numbers');
    expect(formLabel(form({Case: 'Par'}), t)).toBe('partitive');
    expect(formLabel(form({Case: 'Loc'}), t, 'RU')).toBe('second locative');
    expect(formLabel(form({Case: 'Loc'}), t, 'UK')).toBe('locative');
    expect(formLabel(form({Mood: 'Ind'}), t)).toBe('indicative');
  });

  it('says where a sense is used first, then how, then its field', () => {
    const labels = { ...noLabels, formality: 'informal', attitude: ['humorous'], domain: 'computing', figurative: true };
    const regions = [{ variety: 'en-GB', extent: 'only' }, { variety: 'en-US', extent: 'mainly' }];
    expect(senseMarks(labels, regions, t)).toEqual(['British', 'mainly American', 'informal', 'humorous', 'figurative', 'computing']);
  });

  it('names a country or a UN area the app has no variety for from its own lists, and leaves only an unknown tag as it came', () => {
    const regions = [
      { variety: 'en-IE', extent: 'only' }, { variety: 'es-419', extent: 'mainly' }, { variety: 'en-021', extent: 'only' },
      { variety: 'en-ZZ', extent: 'only' }, { variety: 'it', extent: 'only' },
    ];
    expect(senseMarks(noLabels, regions, t)).toEqual(['Ireland', 'mainly Latin America', 'North America', 'en-ZZ', 'it']);
  });

  it('shows a label this build does not know as it came', () => {
    expect(senseMarks({ ...noLabels, style: ['very_new'], domain: 'beekeeping' }, [], t)).toEqual(['very new', 'beekeeping']);
  });

  it('gives a German noun its article and plural, and other languages the name of the gender', () => {
    expect(grammarMarks({ gender: 'Fem', plural_class: '-¨e', countability: 'Both' }, 'DE', t))
      .toEqual(['die', 'plural -¨e', 'countable or uncountable']);
    expect(grammarMarks({ gender: 'Fem' }, 'FR', t)).toEqual(['feminine']);
    expect(grammarMarks({ gender: 'Masc', by_variety: { 'de-AT': { gender: 'Neut' } } }, 'DE', t)).toEqual(['der', 'Austria: das']);
  });

  it('says a word that is not a noun has one form for both genders, and leaves a noun its common gender', () => {
    // inteligente, feliz; el/la estudiante
    expect(grammarMarks({ gender: 'Com' }, 'ES', t, 'ADJ')).toEqual(['one form for both genders']);
    expect(grammarMarks({ gender: 'Com' }, 'PT', t, 'det')).toEqual(['one form for both genders']);
    expect(grammarMarks({ gender: 'Com' }, 'ES', t, 'NOUN')).toEqual(['common gender']);
    expect(grammarMarks({ gender: 'Com' }, 'ES', t, 'PROPN')).toEqual(['common gender']);
    expect(grammarMarks({ gender: 'Com' }, 'ES', t)).toEqual(['common gender']);
    expect(grammarMarks({ gender: 'Masc', by_variety: { 'es-MX': { gender: 'Com' } } }, 'ES', t, 'ADJ'))
      .toEqual(['masculine', 'Mexico: one form for both genders']);
    const word = (partOfSpeech: string) =>
      parseDiscoverLookup({ lexemes: [{ index: 1, lemma: 'x', partOfSpeech, grammar: { gender: 'Com' } }] }).lexemes[0];
    expect(lexemeFacts(word('ADJ'), 'ES', t).grammar).toEqual(['one form for both genders']);
    expect(lexemeFacts(word('NOUN'), 'ES', t).grammar).toEqual(['common gender']);
  });

  it('names the article an Italian word takes where its first sound does not say', () => {
    // l'hotel, il whisky, lo swing, l'haiku or lo haiku; la webcam, la hall, la hostess or l'hostess
    expect(grammarMarks({ gender: 'Masc', initial: 'Vowel' }, 'IT', t)).toEqual(['masculine', 'takes l’']);
    expect(grammarMarks({ gender: 'Masc', initial: 'Cons' }, 'IT', t)).toEqual(['masculine', 'takes il']);
    expect(grammarMarks({ initial: 'Impure' }, 'IT', t)).toEqual(['takes lo']);
    expect(grammarMarks({ gender: 'Com', initial: 'Both' }, 'IT', t).slice(-1)).toEqual(['takes l’ or lo']);
    expect(grammarMarks({ gender: 'Fem', initial: 'Cons' }, 'IT', t)).toEqual(['feminine', 'takes la']);
    expect(grammarMarks({ gender: 'Fem', initial: 'Impure' }, 'IT', t)).toEqual(['feminine', 'takes la, not l’']);
    expect(grammarMarks({ gender: 'Fem', initial: 'Both' }, 'IT', t)).toEqual(['feminine', 'takes l’ or la']);
    expect(grammarMarks({ initial: 'Impure' }, 'FR', t)).toEqual([]);
  });

  it('says "usually" for a value that holds for most uses, and names the auxiliary in the language’s own word', () => {
    expect(grammarMarks({ position: 'Attr', mainly: ['position'] }, 'EN', t)).toEqual(['usually before a noun']);
    expect(grammarMarks({ valency: 'Intr', auxiliary: 'be', irregular: true, separable: true, separable_prefix: 'auf' }, 'DE', t))
      .toEqual(['intransitive', 'with sein', 'irregular', 'separable', 'prefix auf']);
    expect(grammarMarks({ auxiliary: 'both' }, 'FR', t)).toEqual(['with avoir or être']);
    // le ouistiti, le héros, le onze; l'hyène or la hyène; l'homme
    expect(grammarMarks({ gender: 'Masc', initial: 'Cons' }, 'FR', t)).toEqual(['masculine', 'no elision or liaison before it']);
    expect(grammarMarks({ initial: 'Both' }, 'FR', t)).toEqual(['elision and liaison optional']);
    expect(grammarMarks({ initial: 'Vowel' }, 'FR', t)).toEqual(['elision and liaison allowed']);
    expect(grammarMarks({ comparable: false, conjugation: '1', declension: 'weak', note: 'said of people' }, 'FR', t))
      .toEqual(['not comparable', 'conjugation 1', 'weak declension']);
  });

  it('names a form by its features in the order a learner says them', () => {
    expect(formLabel(form({ Case: 'Gen', Number: 'Sing' }), t)).toBe('genitive singular');
    expect(formLabel(form({ Person: '3', Number: 'Sing', Tense: 'Pres' }), t)).toBe('3rd person singular present');
    expect(formLabel(form({ Tense: 'Past', VerbForm: 'Part' }), t)).toBe('past participle');
    expect(formLabel(form({ Tense: 'Past', VerbForm: 'Fin,Part' }), t)).toBe('past and past participle');
    expect(formLabel(form({ Tense: 'Past', VerbForm: 'Part' }, { varieties: ['en-US'], note: 'in the passive' }), t))
      .toBe('past participle, American, in the passive');
    expect(formLabel(form({Number: 'Plur'}, {ipa: {'fr-FR': '/ˈø/'}}), t)).toBe('/ˈø/, plural');
    expect(formLabel(form({}), t)).toBe('');
  });

  it('says which form of another word a word is', () => {
    const formOf = (features: Record<string, string> | null) =>
      relationLabel({ type: 'form_of', lemma: 'x', partOfSpeech: 'PRON', senses: [], features }, t);
    expect(formOf({ Case: 'Acc', Number: 'Plur', Person: '3' })).toBe('3rd person accusative plural form of');
    expect(formOf({ Gender: 'Masc,Fem', Number: 'Sing', PronType: 'Prs' })).toBe('masculine / feminine singular form of');
    expect(formOf({ PronType: 'Prs' })).toBe('form of');
    expect(formOf(null)).toBe('form of');
  });

  it('heads a word by the lexicon’s tag in words and lets a provider’s own word through', () => {
    expect(partOfSpeechLabel('NOUN', t)).toBe('noun');
    expect(partOfSpeechLabel('Phrase', t)).toBe('phrase');
    expect(partOfSpeechLabel(null, t)).toBe('');
  });

  it('gathers what holds for the whole word', () => {
    const lexeme = parseDiscoverLookup({
      lexemes: [{
        index: 1, lemma: 'program', partOfSpeech: 'VERB', grammar: { note: 'also written program in computing' },
        spellings: [{ text: 'program', varieties: ['en-US'] }, { text: 'programme', varieties: ['en-GB'] }],
        forms: [{ form: 'programmed', features: { Tense: 'Past', VerbForm: 'Fin,Part' } }],
        relations: [{ type: 'derived_from', targetLexemeId: 'destination', lemma: 'program', partOfSpeech: 'NOUN', senses: [2] }],
      }],
    }).lexemes[0];
    expect(lexemeFacts(lexeme, 'EN', t)).toEqual({
      grammar: [],
      note: 'also written program in computing',
      spellings: [{ text: 'program', where: 'American' }, { text: 'programme', where: 'British' }],
      forms: [{ form: 'programmed', label: 'past and past participle', senses: [] }],
      relations: [{ label: 'from', targetLexemeId: 'destination', lemma: 'program', partOfSpeech: 'noun', senses: [2] }],
    });
  });
});

it('labels the matching inflection on a lookup with headword and form pronunciations', () => {
  const lookup = parseDiscoverLookup({
    lexemes: [{ index: 1, lemma: 'œuf', forms: [{ form: 'œufs', features: { Number: 'Plur' }, ipa: { 'fr-FR': '/ø/' } }] }],
    pronunciations: [{ variety: 'fr-FR', ipa: '/œf/' }, { variety: 'fr-FR', ipa: '/ø/', form: 'œufs', matchesContext: true }],
  });
  expect(readingLabel(lookup.pronunciations[0], lookup.lexemes, t)).toBe('');
  expect(readingLabel(lookup.pronunciations[1], lookup.lexemes, t)).toBe('œufs · plural');
  expect(lookup.pronunciations[1].matchesContext).toBe(true);
});
