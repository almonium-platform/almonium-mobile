import { describe, expect, it } from 'vitest';

import { parseDiscoverLookup, type DiscoverForm } from './discover';
import { readingLabel, formLabel, grammarMarks, lexemeFacts, partOfSpeechLabel, relationLabel, senseFacts, senseMarks, type Translate } from './entry-shape';

// The English text is the key, so the test's translator only fills the places.
const t: Translate = (key: string, values: Record<string, string | number> = {}) => key.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''));
const form = (features: Record<string, string>, extra: Partial<DiscoverForm> = {}): DiscoverForm => ({
  form: 'x', features, varieties: [], senses: [], reading: null, note: null, ...extra,
});
const noLabels = parseDiscoverLookup({ senses: [{}] }).senses[0].labels;

describe('entry shape', () => {
  it('names the morphological features of forms and keeps alternatives together', () => {
    const label = (features: Record<string, string>) => formLabel(form(features), t);
    expect(label({Case: 'Acc', Animacy: 'Anim,Inan'})).toBe('accusative animate / inanimate');
    expect(label({Definite: 'Def', PronType: 'Art'})).toBe('definite article');
    expect(label({Definite: 'Ind', PronType: 'Ind'})).toBe('indefinite');
    expect(label({Definite: 'Cons,Spec'})).toBe('construct state / specific');
    expect(label({NumType: 'Card,Ord,Frac,Mult'})).toBe('cardinal / ordinal / fractional / multiplicative');
    expect(label({PronType: 'Dem,Int,Rel,Tot,Neg'})).toBe('demonstrative / interrogative / relative / universal / negative');
    expect(label({Poss: 'Yes'})).toBe('possessive');
    expect(label({Reflex: 'Yes'})).toBe('reflexive');
  });

  it('shows regular as a regional exception for spell', () => {
    expect(grammarMarks({irregular: false}, 'EN', t)).toEqual([]);
    expect(grammarMarks({irregular: true, by_variety: {'en-US': {irregular: false}}}, 'EN', t))
      .toEqual(['irregular', 'American: regular']);
  });

  it('shows reflexive once whether the flag, the valency or both supply it', () => {
    expect(grammarMarks({reflexive: true}, 'EN', t)).toEqual(['reflexive']);
    expect(grammarMarks({valency: 'Refl'}, 'EN', t)).toEqual(['reflexive']);
    expect(grammarMarks({valency: 'Refl', reflexive: true}, 'EN', t)).toEqual(['reflexive']);
  });

  it('labels tour grammar and forms without leaking dictionary codes', () => {
    expect(grammarMarks({root: 'ك ت ب'}, 'AR', t)).toEqual(['root ك ت ب']);
    expect(grammarMarks({noun_class: '7/8'}, 'SW', t)).toEqual(['noun class 7/8']);
    expect(grammarMarks({classifier: '台'}, 'JA', t)).toEqual(['counter 台']);
    expect(formLabel(form({Number: 'Count'}), t)).toBe('after numbers');
    expect(formLabel(form({Case: 'Par'}), t)).toBe('partitive');
    expect(formLabel(form({Case: 'Gen,Loc'}), t, 'RU', 'NUM')).toBe('genitive / prepositional');
    expect(formLabel(form({Case: 'Loc'}), t, 'RU', 'NOUN')).toBe('second locative');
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

  it('says "often" for a value that holds for many uses but not for most', () => {
    expect(grammarMarks({ number: 'Plur', often: ['number'] }, 'EN', t)).toEqual(['often plural']);
    expect(grammarMarks({ number: 'Sing', often: ['number'] }, 'EN', t)).toEqual(['often singular']);
    expect(grammarMarks({ number: 'Plur', mainly: ['number'] }, 'EN', t)).toEqual(['usually plural']);
    expect(grammarMarks({ position: 'Attr', often: ['position'] }, 'EN', t, 'ADJ')).toEqual(['often before a noun']);
    expect(grammarMarks({ position: 'Pred', often: ['position'] }, 'EN', t)).toEqual(['often not before a noun']);
    expect(grammarMarks({ countability: 'Mass', valency: 'Tr', often: ['countability', 'valency'] }, 'EN', t))
      .toEqual(['often uncountable', 'often transitive']);
    expect(grammarMarks({ countability: 'Count', valency: 'Intr', often: ['countability', 'valency'] }, 'EN', t))
      .toEqual(['often countable', 'often intransitive']);
    expect(grammarMarks({ comparable: false, often: ['comparable'] }, 'EN', t)).toEqual(['often not comparable']);
    expect(grammarMarks({ comparable: true, often: ['comparable'] }, 'EN', t)).toEqual([]);
    // A value with no words of its own under "often" is said as it stands, and a key under neither list is untouched.
    expect(grammarMarks({ countability: 'Both', number: 'Plur', often: ['countability'] }, 'EN', t))
      .toEqual(['countable or uncountable', 'plural only']);
    expect(grammarMarks({ number: 'Plur', often: 'number' }, 'EN', t)).toEqual(['plural only']);
  });

  it('says a noun stands before another noun, and leaves an adjective before a noun', () => {
    // a barroom brawl
    expect(grammarMarks({ position: 'Attr' }, 'EN', t, 'NOUN')).toEqual(['used before another noun']);
    expect(grammarMarks({ position: 'Attr', mainly: ['position'] }, 'EN', t, 'NOUN')).toEqual(['usually before another noun']);
    expect(grammarMarks({ position: 'Attr', often: ['position'] }, 'EN', t, 'noun')).toEqual(['often before another noun']);
    expect(grammarMarks({ position: 'Attr', often: ['position'] }, 'EN', t, 'PROPN')).toEqual(['often before another noun']);
    expect(grammarMarks({ position: 'Attr' }, 'EN', t, 'ADJ')).toEqual(['only before a noun']);
    expect(grammarMarks({ position: 'Attr', mainly: ['position'] }, 'EN', t, 'ADJ')).toEqual(['usually before a noun']);
    expect(grammarMarks({ position: 'Attr', often: ['position'] }, 'EN', t)).toEqual(['often before a noun']);
    expect(grammarMarks({ position: 'Pred', often: ['position'] }, 'EN', t, 'NOUN')).toEqual(['often not before a noun']);
    const grammar = { position: 'Attr', often: ['position'] };
    const sense = (partOfSpeech: string) => parseDiscoverLookup({ senses: [{ headword: 'barroom', partOfSpeech, grammar }] }).senses[0];
    expect(senseFacts(sense('NOUN'), 'EN', t).grammar).toEqual(['often before another noun']);
    expect(senseFacts(sense('ADJ'), 'EN', t).grammar).toEqual(['often before a noun']);
    const word = parseDiscoverLookup({ lexemes: [{ index: 1, lemma: 'barroom', partOfSpeech: 'NOUN', grammar }] }).lexemes[0];
    expect(lexemeFacts(word, 'EN', t).grammar).toEqual(['often before another noun']);
  });

  it('says how a noun stands with an article, plainly, usually and often', () => {
    // the Hague, a must, Malta
    expect(grammarMarks({ article: 'Def' }, 'EN', t)).toEqual(['with the definite article']);
    expect(grammarMarks({ article: 'Def', mainly: ['article'] }, 'EN', t)).toEqual(['usually with the definite article']);
    expect(grammarMarks({ article: 'Def', often: ['article'] }, 'EN', t)).toEqual(['often with the definite article']);
    expect(grammarMarks({ article: 'Ind' }, 'EN', t)).toEqual(['with the indefinite article']);
    expect(grammarMarks({ article: 'Ind', mainly: ['article'] }, 'EN', t)).toEqual(['usually with the indefinite article']);
    expect(grammarMarks({ article: 'Ind', often: ['article'] }, 'EN', t)).toEqual(['often with the indefinite article']);
    expect(grammarMarks({ article: 'No' }, 'EN', t)).toEqual(['without an article']);
    expect(grammarMarks({ article: 'No', mainly: ['article'] }, 'EN', t)).toEqual(['usually without an article']);
    expect(grammarMarks({ article: 'No', often: ['article'] }, 'EN', t)).toEqual(['often without an article']);
    expect(grammarMarks({ article: 'Zero' }, 'EN', t)).toEqual([]);
  });

  it('says the number of the verb a noun takes, plainly, usually and often', () => {
    // the news is, the police are, the team is or are
    expect(grammarMarks({ agreement: 'Sing' }, 'EN', t)).toEqual(['takes a singular verb']);
    expect(grammarMarks({ agreement: 'Sing', mainly: ['agreement'] }, 'EN', t)).toEqual(['usually takes a singular verb']);
    expect(grammarMarks({ agreement: 'Sing', often: ['agreement'] }, 'EN', t)).toEqual(['often takes a singular verb']);
    expect(grammarMarks({ agreement: 'Plur' }, 'EN', t)).toEqual(['takes a plural verb']);
    expect(grammarMarks({ agreement: 'Plur', mainly: ['agreement'] }, 'EN', t)).toEqual(['usually takes a plural verb']);
    expect(grammarMarks({ agreement: 'Plur', often: ['agreement'] }, 'EN', t)).toEqual(['often takes a plural verb']);
    expect(grammarMarks({ agreement: 'Both' }, 'EN', t)).toEqual(['takes a singular or plural verb']);
    expect(grammarMarks({ agreement: 'Both', mainly: ['agreement'] }, 'EN', t)).toEqual(['usually takes a singular or plural verb']);
    expect(grammarMarks({ agreement: 'Both', often: ['agreement'] }, 'EN', t)).toEqual(['often takes a singular or plural verb']);
  });

  it('says the side of its noun a modifier stands on, plainly, usually and often', () => {
    // French "petit", "à retardement"
    expect(grammarMarks({ placement: 'Pre' }, 'FR', t)).toEqual(['before the noun']);
    expect(grammarMarks({ placement: 'Pre', mainly: ['placement'] }, 'FR', t)).toEqual(['usually before the noun']);
    expect(grammarMarks({ placement: 'Pre', often: ['placement'] }, 'FR', t)).toEqual(['often before the noun']);
    expect(grammarMarks({ placement: 'Post' }, 'FR', t)).toEqual(['after the noun']);
    expect(grammarMarks({ placement: 'Post', mainly: ['placement'] }, 'FR', t)).toEqual(['usually after the noun']);
    expect(grammarMarks({ placement: 'Post', often: ['placement'] }, 'FR', t)).toEqual(['often after the noun']);
  });

  it('says the form or the kind of sentence a word is met in, the items as alternatives', () => {
    expect(grammarMarks({used_in: [{ Voice: 'Pass' }]}, 'EN', t)).toEqual(['used in the passive']);
    expect(grammarMarks({used_in: [{ Voice: 'Pass' }], mainly: ['used_in']}, 'EN', t)).toEqual(['usually in the passive']);
    expect(grammarMarks({used_in: [{ Voice: 'Pass' }], often: ['used_in']}, 'EN', t)).toEqual(['often in the passive']);
    expect(grammarMarks({used_in: [{ Polarity: 'Neg' }, { Mood: 'Int' }]}, 'EN', t)).toEqual(['used in negative sentences or in questions']);
    expect(grammarMarks({used_in: [{ Polarity: 'Neg' }, { Mood: 'Int' }], mainly: ['used_in']}, 'EN', t))
      .toEqual(['usually in negative sentences or in questions']);
    expect(grammarMarks({used_in: [{ Polarity: 'Neg' }, { Mood: 'Int' }], often: ['used_in']}, 'EN', t))
      .toEqual(['often in negative sentences or in questions']);
    expect(grammarMarks({used_in: [{ Mood: 'Imp' }]}, 'EN', t)).toEqual(['used as an order']);
    expect(grammarMarks({used_in: [{ VerbForm: 'Part' }, { VerbForm: 'Inf' }, { Aspect: 'Prog' }]}, 'EN', t))
      .toEqual(['used as a participle or in the infinitive or in the progressive']);
    // The person comes as a string or as a number.
    expect(grammarMarks({used_in: [{ Person: '3' }]}, 'EN', t)).toEqual(['used in the third person']);
    expect(grammarMarks({used_in: [{ Person: 3 }]}, 'EN', t)).toEqual(['used in the third person']);
    expect(grammarMarks({used_in: [{ Person: 3, Number: 'Sing' }]}, 'EN', t)).toEqual(['used in the third person singular']);
    expect(grammarMarks({used_in: [{ Number: 'Plur', Person: '3' }], often: ['used_in']}, 'EN', t)).toEqual(['often in the third person plural']);
  });

  it('leaves out an item of used_in it has no words for, and says nothing when none is left', () => {
    expect(grammarMarks({used_in: [{ Polarity: 'Neg' }, { Mood: 'Opt' }, { Mood: 'Int' }], often: ['used_in']}, 'EN', t))
      .toEqual(['often in negative sentences or in questions']);
    expect(grammarMarks({used_in: [{ Voice: 'Pass', Tense: 'Past' }, { Voice: 'Pass' }]}, 'EN', t)).toEqual(['used in the passive']);
    expect(grammarMarks({used_in: [{ Person: 3, Number: 'Dual' }, 'Pass', null, []], mainly: ['used_in']}, 'EN', t)).toEqual([]);
    expect(grammarMarks({ used_in: [], often: ['used_in'] }, 'EN', t)).toEqual([]);
    expect(grammarMarks({used_in: { Voice: 'Pass' }}, 'EN', t)).toEqual([]);
  });

  it('puts the new marks after the ones a word already had, before what a variety does differently', () => {
    expect(grammarMarks({
      gender: 'Masc', countability: 'Count', irregular: true, declension: 'weak', used_in: [{ Polarity: 'Neg' }], placement: 'Post',
      agreement: 'Plur', article: 'Def', mainly: ['article'], often: ['agreement'], by_variety: { 'de-AT': { gender: 'Neut' } },
    }, 'DE', t, 'NOUN')).toEqual([
      'der', 'countable', 'irregular', 'weak declension', 'usually with the definite article', 'often takes a plural verb',
      'after the noun', 'used in negative sentences', 'Austria: das',
    ]);
    expect(grammarMarks({ gender: 'Fem', plural_class: '-¨e', countability: 'Both' }, 'DE', t, 'NOUN'))
      .toEqual(['die', 'plural -¨e', 'countable or uncountable']);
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
    expect(formOf({ Gender: 'Masc,Fem', Number: 'Sing', PronType: 'Prs' })).toBe('masculine / feminine singular personal pronoun form of');
    expect(formOf({ PronType: 'Prs' })).toBe('personal pronoun form of');
    expect(formOf({PronType: 'Prs', Reflex: 'Yes'})).toBe('reflexive pronoun form of');
    expect(formOf({PronType: 'Prs', Poss: 'Yes'})).toBe('possessive pronoun form of');
    expect(formOf(null)).toBe('form of');
  });

  it('heads a word by the lexicon’s tag in words and lets a provider’s own word through', () => {
    expect(partOfSpeechLabel('NOUN', t)).toBe('noun');
    expect(partOfSpeechLabel('Phrase', t)).toBe('phrase');
    expect(partOfSpeechLabel(null, t)).toBe('');
  });

  it('says the phrase a word lives in and the verb it is conjugated like', () => {
    const label = (type: string) => relationLabel({ type, lemma: 'x', partOfSpeech: null, senses: [], features: null }, t);
    expect(label('only_in')).toBe('only in');
    expect(label('mainly_in')).toBe('mostly in');
    expect(label('inflects_like')).toBe('conjugated like');
    const garaus = parseDiscoverLookup({
      lexemes: [{ index: 1, lemma: 'Garaus', partOfSpeech: 'NOUN', relations: [{ type: 'only_in', lemma: 'den Garaus machen' }] }],
    }).lexemes[0];
    // The phrase's entry may not be written yet: the relation has no target and is said all the same.
    expect(lexemeFacts(garaus, 'DE', t).relations).toEqual([{ label: 'only in', lemma: 'den Garaus machen', partOfSpeech: '', senses: [] }]);
  });

  it('says how often a word is written one way, and in which meanings when not in all', () => {
    const facts = (spellings: unknown[], senses: unknown[] = []) => {
      const lookup = parseDiscoverLookup({ senses, lexemes: [{ index: 1, lemma: 'x', partOfSpeech: 'NOUN', spellings }] });
      return lexemeFacts(lookup.lexemes[0], 'EN', t, lookup.senses).spellings;
    };
    expect(facts([{ text: 'sphynx' }, { text: 'Sphynx', frequency: 'mainly' }], [{ index: 1, lexeme: 1 }, { index: 2, lexeme: 1 }]))
      .toEqual([{ text: 'sphynx', where: '', senses: [] }, { text: 'Sphynx', where: 'usually', senses: [] }]);
    expect(facts([{ text: 'pinotage' }, { text: 'Pinotage', frequency: 'often' }])[1]).toEqual({ text: 'Pinotage', where: 'often', senses: [] });
    expect(facts([{ text: 'Vaseline', varieties: ['en-GB'], pre_reform: true, frequency: 'mainly' }])[0].where)
      .toBe('British, before the spelling reform, usually');
    // "Earth" is written so in the second meaning only; the third sense is another word's and is not counted.
    const earth = [{ text: 'earth' }, { text: 'Earth', frequency: 'mainly' }];
    expect(facts(earth, [{ index: 1, lexeme: 1, spellings: ['earth'] }, { index: 2, lexeme: 1, spellings: ['earth', 'Earth'] }, { index: 3, lexeme: 2 }]))
      .toEqual([{ text: 'earth', where: '', senses: [] }, { text: 'Earth', where: 'usually', senses: [2] }]);
    expect(facts(earth, [{ index: 1, lexeme: 1, spellings: ['earth', 'Earth'] }, { index: 2, lexeme: 1 }])[1].senses).toEqual([]);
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
      spellings: [{ text: 'program', where: 'American', senses: [] }, { text: 'programme', where: 'British', senses: [] }],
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
