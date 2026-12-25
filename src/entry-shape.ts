import {scriptName, writtenForm} from './entry-details';
import type { DiscoverPronunciation, DiscoverForm, DiscoverGrammar, DiscoverLabels, DiscoverLexeme, DiscoverRegion, DiscoverRelation, DiscoverSense } from './discover';
import { msg, type Translate } from './i18n';
import { languageVarieties } from './language-varieties';
import { languageName } from './languages';
import { countryName } from './rights-report';

/**
 * The lexicon's keys in the words the sheet prints. An entry says what a word is with closed sets of keys (a label
 * "informal", a grammar value "Mass", a form's feature "Plur"); this file is the one place they become text. A key
 * this build does not know is shown as it came, so a new label reads plainly before it is named here. Keep the
 * wording aligned with the web client's `entry-shape.ts`.
 */

export type { Translate };

const LABELS: Record<string, string> = {
  formal: msg('formal'), informal: msg('informal'), slang: msg('slang'),
  derogatory: msg('derogatory'), offensive: msg('offensive'), vulgar: msg('vulgar'), humorous: msg('humorous'),
  ironic: msg('ironic'), euphemistic: msg('euphemistic'), endearing: msg('endearing'), disapproving: msg('disapproving'),
  dated: msg('dated'), archaic: msg('archaic'), historical: msg('historical'),
  literary: msg('literary'), poetic: msg('poetic'), elevated: msg('elevated'), official: msg('official'),
  nonstandard: msg('nonstandard'), proscribed: msg('often considered wrong'),
  familiar: msg('familiar'), polite: msg('polite'), honorific: msg('honorific'), humble: msg('humble'),
};

const DOMAINS: Record<string, string> = {
  agriculture: msg('agriculture'), anatomy: msg('anatomy'), architecture: msg('architecture'), art: msg('art'),
  astronomy: msg('astronomy'), aviation: msg('aviation'), biology: msg('biology'), botany: msg('botany'),
  chemistry: msg('chemistry'), computing: msg('computing'), cooking: msg('cooking'), economics: msg('economics'),
  education: msg('education'), electricity: msg('electricity'), finance: msg('finance'), fishing: msg('fishing'),
  geography: msg('geography'), geology: msg('geology'), grammar: msg('grammar'), history: msg('history'),
  hunting: msg('hunting'), law: msg('law'), linguistics: msg('linguistics'), literature: msg('literature'),
  mathematics: msg('mathematics'), medicine: msg('medicine'), military: msg('military'), music: msg('music'),
  mythology: msg('mythology'), nautical: msg('nautical'), philosophy: msg('philosophy'), photography: msg('photography'),
  physics: msg('physics'), politics: msg('politics'), psychology: msg('psychology'), religion: msg('religion'),
  sport: msg('sport'), technology: msg('technology'), theatre: msg('theatre'), transport: msg('transport'),
  zoology: msg('zoology'),
};

/**
 * A grammar value in words, by key; a value under `mainly` is said with "usually" in front, one under `often` with
 * "often", one under `sometimes` with "sometimes".
 */
const GRAMMAR: Record<string, Record<string, string>> = {
  countability: { Count: msg('countable'), Mass: msg('uncountable'), Both: msg('countable or uncountable') },
  valency: {
    Tr: msg('transitive'), Intr: msg('intransitive'), Both: msg('transitive or intransitive'),
    Refl: msg('reflexive'), Impers: msg('impersonal'),
  },
  number: { Sing: msg('singular only'), Plur: msg('plural only') },
  position: { Attr: msg('only before a noun'), Pred: msg('not before a noun') },
  aspect: { Imp: msg('imperfective'), Perf: msg('perfective'), Both: msg('imperfective and perfective') },
  // Hum is the Polish masculine noun for a man: the dictionaries' mos (męskoosobowy)
  animacy: { Hum: msg('personal'), Anim: msg('animate'), Inan: msg('inanimate') },
  gender: { Masc: msg('masculine'), Fem: msg('feminine'), Neut: msg('neuter'), Com: msg('common gender') },
};

/**
 * `Com` on a word that is not a noun: "inteligente", "feliz" agree with either gender in the one form. On a noun
 * it is "el/la estudiante", which is what "common gender" names.
 */
const ONE_FORM_FOR_BOTH_GENDERS = msg('one form for both genders');
const NOUNS = new Set(['NOUN', 'PROPN']);
/** The values of `gender_also`. */
const ALSO_GENDERS = ['Masc', 'Fem', 'Neut'];

const MAINLY: Record<string, Record<string, string>> = {
  countability: { Count: msg('usually countable'), Mass: msg('usually uncountable') },
  valency: { Tr: msg('usually transitive'), Intr: msg('usually intransitive') },
  number: { Sing: msg('usually singular'), Plur: msg('usually plural') },
  position: { Attr: msg('usually before a noun'), Pred: msg('usually not before a noun') },
};

/** The same values where they hold for many uses, but not for most. */
const OFTEN: Record<string, Record<string, string>> = {
  countability: { Count: msg('often countable'), Mass: msg('often uncountable') },
  valency: { Tr: msg('often transitive'), Intr: msg('often intransitive') },
  number: { Sing: msg('often singular'), Plur: msg('often plural') },
  position: { Attr: msg('often before a noun'), Pred: msg('often not before a noun') },
};

/** The same values where they hold for some uses, fewer than under `often`. */
const SOMETIMES: Record<string, Record<string, string>> = {
  countability: { Count: msg('sometimes countable'), Mass: msg('sometimes uncountable') },
  valency: { Tr: msg('sometimes transitive'), Intr: msg('sometimes intransitive') },
  number: { Sing: msg('sometimes singular'), Plur: msg('sometimes plural') },
  position: { Attr: msg('sometimes before a noun'), Pred: msg('sometimes not before a noun') },
};

/** A value said four ways: where it holds without exception, under `mainly`, under `often`, under `sometimes`. */
type Levelled = [string, string, string, string];

/** `Attr` on a noun: "barroom" stands before another noun ("a barroom brawl"). An adjective keeps the words above. */
const BEFORE_ANOTHER_NOUN: Levelled = [
  msg('used before another noun'), msg('usually before another noun'), msg('often before another noun'),
  msg('sometimes before another noun'),
];

/**
 * How a noun stands with an article (the Hague, a must, Malta), the number of the verb it takes (the news is, the
 * police are, the team is or are), and the side of its noun a modifier stands on (French "petit" before, "à
 * retardement" after); then where in its sentence a word stands (`Both` is the start or the end), and the verb "to
 * be" a Spanish or Portuguese adjective takes, in the language's own word.
 */
const LEVELLED: Record<string, Record<string, Levelled>> = {
  article: {
    Def: [
      msg('with the definite article'), msg('usually with the definite article'), msg('often with the definite article'),
      msg('sometimes with the definite article'),
    ],
    Ind: [
      msg('with the indefinite article'), msg('usually with the indefinite article'), msg('often with the indefinite article'),
      msg('sometimes with the indefinite article'),
    ],
    No: [
      msg('without an article'), msg('usually without an article'), msg('often without an article'),
      msg('sometimes without an article'),
    ],
  },
  agreement: {
    Sing: [
      msg('takes a singular verb'), msg('usually takes a singular verb'), msg('often takes a singular verb'),
      msg('sometimes takes a singular verb'),
    ],
    Plur: [
      msg('takes a plural verb'), msg('usually takes a plural verb'), msg('often takes a plural verb'),
      msg('sometimes takes a plural verb'),
    ],
    Both: [
      msg('takes a singular or plural verb'), msg('usually takes a singular or plural verb'),
      msg('often takes a singular or plural verb'), msg('sometimes takes a singular or plural verb'),
    ],
  },
  placement: {
    Pre: [msg('before the noun'), msg('usually before the noun'), msg('often before the noun'), msg('sometimes before the noun')],
    Post: [msg('after the noun'), msg('usually after the noun'), msg('often after the noun'), msg('sometimes after the noun')],
  },
  sentence_place: {
    Start: [
      msg('at the start of a sentence'), msg('usually at the start of a sentence'), msg('often at the start of a sentence'),
      msg('sometimes at the start of a sentence'),
    ],
    End: [
      msg('at the end of a sentence'), msg('usually at the end of a sentence'), msg('often at the end of a sentence'),
      msg('sometimes at the end of a sentence'),
    ],
    Both: [
      msg('at the start or the end of a sentence'), msg('usually at the start or the end of a sentence'),
      msg('often at the start or the end of a sentence'), msg('sometimes at the start or the end of a sentence'),
    ],
  },
  copula: {
    ser: [msg('with ser'), msg('usually with ser'), msg('often with ser'), msg('sometimes with ser')],
    estar: [msg('with estar'), msg('usually with estar'), msg('often with estar'), msg('sometimes with estar')],
  },
};

/** What holds of a word when the key is true: it is printed in italics (lexeme only), it stands between commas. */
const LEVELLED_FLAGS: Record<string, Levelled> = {
  italics: [
    msg('written in italics'), msg('usually written in italics'), msg('often written in italics'),
    msg('sometimes written in italics'),
  ],
  parenthetical: [
    msg('set off by commas'), msg('usually set off by commas'), msg('often set off by commas'),
    msg('sometimes set off by commas'),
  ],
  gender_fixed: [msg('same gender for a man or a woman'), msg('usually the same gender for a man or a woman'), msg('often the same gender for a man or a woman'), msg('sometimes the same gender for a man or a woman')],
  address: [msg('used to address someone'), msg('usually used to address someone'), msg('often used to address someone'), msg('sometimes used to address someone')],
  title: [msg('used as a title before a name'), msg('usually used as a title before a name'), msg('often used as a title before a name'), msg('sometimes used as a title before a name')],
  stands_alone: [msg('used alone as a sentence'), msg('usually used alone as a sentence'), msg('often used alone as a sentence'), msg('sometimes used alone as a sentence')],
};

/**
 * What the reflexive pronoun of a verb means, the case of an object, the mood of the clause that follows: each said
 * the four ways of a `Levelled`.
 */
const SAID_OF_THE_WORD: Record<string, Record<string, Levelled>> = {
  reflexive_meaning: {
    Self: [msg('the pronoun means oneself'), msg('the pronoun usually means oneself'), msg('the pronoun often means oneself'), msg('the pronoun sometimes means oneself')],
    Each: [msg('the pronoun means each other'), msg('the pronoun usually means each other'), msg('the pronoun often means each other'), msg('the pronoun sometimes means each other')],
    Change: [msg('the pronoun marks a change of state'), msg('the pronoun usually marks a change of state'), msg('the pronoun often marks a change of state'), msg('the pronoun sometimes marks a change of state')],
    Fixed: [msg('the pronoun has no meaning of its own'), msg('the pronoun usually has no meaning of its own'), msg('the pronoun often has no meaning of its own'), msg('the pronoun sometimes has no meaning of its own')],
    Passive: [msg('the pronoun makes a passive'), msg('the pronoun usually makes a passive'), msg('the pronoun often makes a passive'), msg('the pronoun sometimes makes a passive')],
    NotSelf: [msg('the pronoun does not mean oneself'), msg('the pronoun usually does not mean oneself'), msg('the pronoun often does not mean oneself'), msg('the pronoun sometimes does not mean oneself')],
  },
  object_case: {
    Acc: [msg('takes an accusative object'), msg('usually takes an accusative object'), msg('often takes an accusative object'), msg('sometimes takes an accusative object')],
    Dat: [msg('takes a dative object'), msg('usually takes a dative object'), msg('often takes a dative object'), msg('sometimes takes a dative object')],
    Gen: [msg('takes a genitive object'), msg('usually takes a genitive object'), msg('often takes a genitive object'), msg('sometimes takes a genitive object')],
    // Turkish: korkmak takes the ablative, evlenmek what stands with ile, ısrar etmek the locative
    Abl: [msg('takes an ablative object'), msg('usually takes an ablative object'), msg('often takes an ablative object'), msg('sometimes takes an ablative object')],
    Ins: [msg('takes an instrumental object'), msg('usually takes an instrumental object'), msg('often takes an instrumental object'), msg('sometimes takes an instrumental object')],
    Loc: [msg('takes a locative object'), msg('usually takes a locative object'), msg('often takes a locative object'), msg('sometimes takes a locative object')],
  },
  mood_after: {
    Sub: [msg('followed by the subjunctive'), msg('usually followed by the subjunctive'), msg('often followed by the subjunctive'), msg('sometimes followed by the subjunctive')],
    Ind: [msg('followed by the indicative'), msg('usually followed by the indicative'), msg('often followed by the indicative'), msg('sometimes followed by the indicative')],
  },
};

/** What kind of number word it is, and the case of a German verb's reflexive pronoun: said one way only. */
const KINDS: Record<string, Record<string, string>> = {
  num_type: { Card: msg('cardinal number'), Ord: msg('ordinal number'), Frac: msg('fraction'), Mult: msg('multiplicative number') },
  reflexive_case: { Acc: msg('reflexive pronoun in the accusative'), Dat: msg('reflexive pronoun in the dative') },
};

/** What a word is when the key is true, with no "usually": a collective noun, a proverb, a verb that lacks forms. */
const KIND_FLAGS: Record<string, string> = {
  collective: msg('collective noun'), proverb: msg('proverb'), defective: msg('lacks some forms'),
};

/** A part of speech as the word is "also used as" one, and as what stands beside a word. */
const A_PART_OF_SPEECH: Record<string, string> = {
  NOUN: msg('a noun'), ADJ: msg('an adjective'), ADV: msg('an adverb'), VERB: msg('a verb'),
  INTJ: msg('an interjection'), PRON: msg('a pronoun'), DET: msg('a determiner'), ADP: msg('a preposition'),
  CONJ: msg('a conjunction'), NUM: msg('a number'), PROPN: msg('a name'),
};

/** What stands beside a word, where it is not a part of speech: an item of `beside` names these under `kinds`. */
const BESIDE_KINDS: Record<string, string> = {
  ...A_PART_OF_SPEECH,
  Inf: msg('an infinitive'), Part: msg('a past participle'), Ger: msg('a gerund'), Comp: msg('a comparative'),
  Sup: msg('a superlative'), Poss: msg('a possessive'), Neg: msg('a negative word'), Clause: msg('a clause'),
  Bare: msg('a noun without an article'), Plur: msg('a plural noun'), Sing: msg('a singular noun'),
};

/** Who or what a word is said of: an item of `said_of` names these under `kinds`. */
const SAID_OF_KINDS: Record<string, string> = {
  Person: msg('a person'), Man: msg('a man'), Woman: msg('a woman'), Child: msg('a child'),
  Animal: msg('an animal'), Plant: msg('a plant'), Thing: msg('a thing'), Place: msg('a place'),
  Group: msg('a group'),
};

/** Where an item's `level` stands in a `Levelled`. */
const ITEM_LEVELS: Record<string, 1 | 2 | 3> = { mainly: 1, often: 2, sometimes: 3 };

/** A name that began as a trademark: one that still is one, and one that no longer is. */
const TRADEMARK: Record<string, string> = { Yes: msg('a trademark'), Orig: msg('originally a trademark') };

/** The languages of `loan` the app's own list (`languages.ts`) has no name for. */
const LOAN_LANGUAGES: Record<string, string> = { nah: msg('Nahuatl'), tup: msg('Tupi') };

/**
 * The form or the kind of sentence a word is met in, by the features an item of `used_in` carries, written the way
 * Universal Dependencies writes them: names in order, joined with "|".
 */
const USED_IN: Record<string, string> = {
  'Voice=Pass': msg('in the passive'),
  'Polarity=Neg': msg('in negative sentences'),
  'Mood=Int': msg('in questions'),
  'Mood=Imp': msg('as an order'),
  'Person=3': msg('in the third person'),
  'Number=Sing|Person=3': msg('in the third person singular'),
  'Number=Plur|Person=3': msg('in the third person plural'),
  'VerbForm=Part': msg('as a participle'),
  'VerbForm=Inf': msg('in the infinitive'),
  'Aspect=Prog': msg('in the progressive'),
};

/** A grammar key that is true or false, in words: [when true, when false]; an empty word says nothing. */
const FLAGS: Record<string, [string, string]> = {
  irregular: [msg('irregular'), ''],
  reflexive: [msg('reflexive'), ''],
  separable: [msg('separable'), msg('inseparable')],
  invariable: [msg('never changes its form'), ''],
  comparable: ['', msg('not comparable')],
  suru: [msg('makes a verb with する'), ''],
};

/** The flags that have words of their own under `mainly`, `often` and `sometimes`. */
const MAINLY_FLAGS: Record<string, [string, string]> = {
  reflexive: [msg('usually reflexive'), ''],
  invariable: [msg('usually does not change its form'), ''],
};

const OFTEN_FLAGS: Record<string, [string, string]> = {
  reflexive: [msg('often reflexive'), ''],
  invariable: [msg('often does not change its form'), ''],
  comparable: ['', msg('often not comparable')],
};

const SOMETIMES_FLAGS: Record<string, [string, string]> = {
  reflexive: [msg('sometimes reflexive'), ''],
  invariable: [msg('sometimes does not change its form'), ''],
  comparable: ['', msg('sometimes not comparable')],
};

/**
 * How the word before treats the start of this one, where its first sound does not say: le ouistiti beside l'oiseau,
 * le héros, le onze.
 */
const INITIAL: Record<string, string> = {
  Vowel: msg('elision and liaison allowed'),
  Cons: msg('no elision or liaison before it'),
  Both: msg('elision and liaison optional'),
};

/**
 * Italian shows the same fact in the article: l'hotel and la hostess both begin with a silent h, l'uomo and il whisky
 * with the sound of w, il suono and lo swing with that of sw. First the masculine article, then the feminine.
 */
const ITALIAN_INITIAL: Record<string, [string, string]> = {
  Vowel: [msg('takes l’'), msg('takes l’')],
  Cons: [msg('takes il'), msg('takes la')],
  Impure: [msg('takes lo'), msg('takes la, not l’')],
  Both: [msg('takes l’ or lo'), msg('takes l’ or la')],
};

/** A Spanish feminine noun whose first syllable is a stressed a: el agua fría, las aguas; la hache. */
const SPANISH_INITIAL: Record<string, string> = {
  Vowel: msg('takes el and un in the singular'),
  Cons: msg('takes la, not el'),
};

/** How an abbreviation is said aloud: usw. as "und so weiter", USA letter by letter, NATO as a word. */
const READ: Record<string, string> = {
  Full: msg('read as the full words'),
  Letters: msg('said letter by letter'),
  Word: msg('said as a word'),
};

/** The perfect auxiliary in the language's own word: a German verb takes "sein", a French one "être". */
const AUXILIARIES: Record<string, { have: string; be: string }> = {
  DE: { have: 'haben', be: 'sein' }, FR: { have: 'avoir', be: 'être' }, IT: { have: 'avere', be: 'essere' },
  PT: { have: 'ter', be: 'ser' }, ES: { have: 'haber', be: 'ser' }, NL: { have: 'hebben', be: 'zijn' },
};

const GERMAN_ARTICLES: Record<string, string> = { Masc: 'der', Fem: 'die', Neut: 'das' };
// Swedish has two genders and names them by the article: an en word (utrum, Com in the entry) and an ett word.
const SWEDISH_ARTICLES: Record<string, string> = { Com: 'en', Neut: 'ett' };
// Dutch learners know a noun as a de word or a het word; masculine and feminine are both de words.
const DUTCH_ARTICLES: Record<string, string> = { Masc: 'de', Fem: 'de', Com: 'de', Neut: 'het' };

const FEATURES: Record<string, Record<string, string>> = {
  Number: { Sing: msg('singular'), Plur: msg('plural'), Dual: msg('dual'), Count: msg('after numbers') },
  Case: {
    Nom: msg('nominative'), Gen: msg('genitive'), Dat: msg('dative'), Acc: msg('accusative'),
    Ins: msg('instrumental'), Loc: msg('locative'), Loc2: msg('second locative'), Par: msg('partitive'), Voc: msg('vocative'), Abl: msg('ablative'),
  },
  // Vir and Nvir are the two genders of the Polish plural: the dictionaries' mos and nmos
  Gender: {
    Masc: msg('masculine'), Fem: msg('feminine'), Neut: msg('neuter'),
    Vir: msg('masculine personal'), Nvir: msg('not masculine personal'),
  },
  Animacy: { Hum: msg('personal'), Anim: msg('animate'), Inan: msg('inanimate') },
  Definite: { Def: msg('definite'), Ind: msg('indefinite'), Cons: msg('construct state'), Spec: msg('specific') },
  NumType: { Card: msg('cardinal'), Ord: msg('ordinal'), Frac: msg('fractional'), Mult: msg('multiplicative') },
  Poss: { Yes: msg('possessive') },
  PronType: {
    Prs: msg('personal'), Dem: msg('demonstrative'), Int: msg('interrogative'), Rel: msg('relative'),
    Ind: msg('indefinite'), Tot: msg('universal'), Neg: msg('negative'), Art: msg('article'),
  },
  Reflex: { Yes: msg('reflexive') },
  Degree: { Cmp: msg('comparative'), Sup: msg('superlative'), Dim: msg('diminutive') },
  // The register of a form where it is not the word's own: Polish se beside sobie
  Style: { Coll: msg('colloquial'), Form: msg('formal'), Arch: msg('dated'), Vrnc: msg('dialect'), Nstd: msg('nonstandard') },
  Mood: { Ind: msg('indicative'), Sub: msg('subjunctive'), Imp: msg('imperative'), Cnd: msg('conditional') },
  Tense: { Past: msg('past'), Pres: msg('present'), Fut: msg('future'), Imp: msg('imperfect'), Pqp: msg('pluperfect') },
  Person: { 1: msg('1st person'), 2: msg('2nd person'), 3: msg('3rd person') },
  Polite: { Infm: msg('informal'), Form: msg('polite'), Elev: msg('honorific'), Humb: msg('humble') },
  Variant: { Short: msg('short form') },
  PrepCase: { Pre: msg('after a preposition'), Npr: msg('without a preposition') },
  // The form a word takes only on one side of its noun: Spanish gran, buen, primer
  Placement: { Pre: msg('before the noun'), Post: msg('after the noun') },
  // A form a spelling reform introduced beside the traditional one: Ukrainian радости beside радості (2019)
  Reformed: { Yes: msg('since the spelling reform') },
};

/**
 * How the next word begins when a form is the one used (a form's Before): Italian quel before a consonant, quell'
 * before a vowel, quello before s and a consonant; French bel and cet before a vowel.
 */
const NEXT_START: Record<string, string> = {
  Vowel: msg('a vowel'), Cons: msg('a consonant'), Impure: msg('s + consonant, z, gn'),
};

/** "before a vowel or s + consonant, z, gn": what a form stands before, or nothing when the next word does not choose it. */
function standsBefore(stated: string | undefined, t: Translate): string {
  const starts = (stated ?? '').split(',').filter(start => NEXT_START[start]);
  if (!starts.length) return '';
  // Italian la and una stand before every consonant, the ordinary ones and the ones that take lo.
  const named = starts.includes('Cons') && starts.includes('Impure')
    ? [...starts.filter(start => start === 'Vowel').map(start => t(NEXT_START[start])), t('any consonant')]
    : starts.map(start => t(NEXT_START[start]));
  return t('before {what}', { what: named.reduce((said, phrase) => said ? t('{said} or {phrase}', { said, phrase }) : phrase, '') });
}

/** The features of a form in the order a learner says them: "3rd person singular present", "genitive plural". */
const FEATURE_ORDER = ['Style', 'Variant', 'Person', 'Gender', 'Case', 'Number', 'Animacy', 'Degree', 'Mood', 'Tense', 'Polite',
  'NumType', 'Definite', 'PronType', 'Poss', 'Reflex', 'PrepCase', 'Placement', 'Reformed'];

const RELATIONS: Record<string, string> = {
  derived_from: msg('from'),
  diminutive_of: msg('diminutive of'),
  augmentative_of: msg('augmentative of'),
  endearing_of: msg('endearing form of'),
  feminine_of: msg('feminine of'),
  agent_noun_of: msg('the one who does it:'),
  verbal_noun_of: msg('noun of the verb'),
  abstract_noun_of: msg('abstract noun of'),
  adjective_of: msg('adjective of'),
  adverb_of: msg('adverb of'),
  aspect_partner: msg('aspect partner'),
  confusable: msg('not to be confused with'),
  form_of: msg('form of'),
  only_in: msg('only in'),
  mainly_in: msg('mostly in'),
  inflects_like: msg('conjugated like'),
  short_form: msg('shortened to'),
  short_for: msg('short for'),
  causative_of: msg('causative of'),
  passive_of: msg('passive of'),
  reciprocal_of: msg('reciprocal of'),
  reflexive_of: msg('reflexive of'),
};

/** Universal part-of-speech tags as the sheet heads its words; a provider's own word ("noun") passes through. */
const PARTS_OF_SPEECH: Record<string, string> = {
  ADJ: msg('adjective'), ADP: msg('preposition'), ADV: msg('adverb'), AUX: msg('auxiliary verb'), CCONJ: msg('conjunction'),
  CONJ: msg('conjunction'), DET: msg('determiner'), INTJ: msg('interjection'), NOUN: msg('noun'), NUM: msg('numeral'),
  PART: msg('particle'), PRON: msg('pronoun'), PROPN: msg('proper noun'), SCONJ: msg('conjunction'), VERB: msg('verb'),
};

/** The UN M.49 areas a region may name besides a country; the backend's EntrySchema.UN_REGIONS lists the same. */
const UN_AREAS: Record<string, string> = {
  '419': msg('Latin America'), '029': msg('the Caribbean'), '005': msg('South America'), '013': msg('Central America'),
  '021': msg('North America'), '150': msg('Europe'), '002': msg('Africa'), '142': msg('Asia'), '009': msg('Oceania'),
};

function named(table: Record<string, string> | undefined, key: string, t: Translate): string {
  const known = table?.[key];
  return known ? t(known) : key.replace(/_/g, ' ');
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

export function partOfSpeechLabel(partOfSpeech: string | null, t: Translate): string {
  if (!partOfSpeech) return '';
  const known = PARTS_OF_SPEECH[partOfSpeech.toUpperCase()];
  return known ? t(known) : partOfSpeech.toLowerCase();
}

/**
 * "British" for en-GB; for a tag the product has no variety for, its country (en-IE, "Ireland") or UN area
 * (es-419, "Latin America"). The names are the app's own, translated like the rest of its text: Hermes has no
 * Intl.DisplayNames to ask. Only a tag that names neither stands as it came.
 */
export function varietyName(tag: string, t: Translate): string {
  const known = Object.values(languageVarieties).flat().find((variety) => variety.tag.toLowerCase() === tag.toLowerCase());
  if (known) return t(known.label);
  const area = (tag.split('-')[1] ?? '').toUpperCase();
  if (!area) return tag;
  if (UN_AREAS[area]) return t(UN_AREAS[area]);
  const country = countryName(area);
  return country !== area ? country : tag;
}

/** Where a sense is used: "British", "mainly Latin America". */
export function regionLabel(region: DiscoverRegion, t: Translate): string {
  const place = varietyName(region.variety, t);
  return region.extent === 'mainly' ? t('mainly {place}', { place }) : place;
}

/** What kind of word a sense is, as the short marks beside it: where it is used first, then how, then its field. */
export function senseMarks(labels: DiscoverLabels, regions: DiscoverRegion[], t: Translate): string[] {
  const keys = [labels.formality, labels.politeness, ...labels.attitude, labels.time, ...labels.style, labels.normativity]
    .filter((key): key is string => !!key);
  return [
    ...regions.map((region) => regionLabel(region, t)),
    ...keys.map((key) => named(LABELS, key, t)),
    ...(labels.figurative ? [t('figurative')] : []),
    ...(labels.rare ? [t('rare')] : []),
    ...(labels.domain ? [named(DOMAINS, labels.domain, t)] : []),
  ];
}

/**
 * "in negative sentences or in questions": the items of `used_in` as alternatives. An item this build has no words
 * for is left out, and nothing is said when none is left.
 */
function usedIn(items: unknown, t: Translate): string {
  if (!Array.isArray(items)) return '';
  const phrases = (items as unknown[]).map((item) => item && typeof item === 'object' && !Array.isArray(item)
    ? USED_IN[Object.entries(item as Record<string, unknown>).map(([name, value]) => `${name}=${String(value)}`).sort().join('|')]
    : undefined).filter((phrase): phrase is string => !!phrase);
  return [...new Set(phrases)].reduce((said, phrase) => said ? t('{said} or {phrase}', { said, phrase: t(phrase) }) : t(phrase), '');
}

/**
 * A word of the entry's language inside a line the app writes in the display language stands between these two, so
 * the sheet can print it apart: "the subject is usually a thing or événement" has one English word and one French
 * one side by side. They are Unicode's isolates for text set into a sentence of another language: they print
 * nothing, so a place that shows the line as plain text shows it as before.
 */
const CITED_START = '\u2068';
const CITED_END = '\u2069';

function cited(word: string): string {
  return CITED_START + word + CITED_END;
}

/** A line in the pieces the sheet prints: the app's own words, and each word of the entry's language (`cited`). */
export function citedParts(line: string): { text: string; cited: boolean }[] {
  const parts: { text: string; cited: boolean }[] = [];
  line.split(CITED_START).forEach((piece, at) => {
    const [inside, after] = at === 0 ? ['', piece] : piece.includes(CITED_END) ? piece.split(CITED_END, 2) : ['', piece];
    if (inside) parts.push({ text: inside, cited: true });
    if (after) parts.push({ text: after, cited: false });
  });
  return parts;
}

/** The line as plain text, for a place that prints every word alike. */
export function withoutCitations(line: string): string {
  return line.split(CITED_START).join('').split(CITED_END).join('');
}

/** The kinds and the words one item of `beside` or `said_of` names, as alternatives; empty when it names none the app knows. */
function namedIn(item: Record<string, unknown>, kinds: Record<string, string>, t: Translate): string {
  return alternatives([...strings(item.kinds).map((each) => kinds[each]).filter(Boolean).map((each) => t(each)), ...strings(item.words).map(cited)], t);
}

/** What stands beside the word, an item to a mark: "usually before an adjective", "before de", "with a possessive". */
function beside(items: unknown, t: Translate): string[] {
  if (!Array.isArray(items)) return [];
  return (items as unknown[]).flatMap((each) => {
    if (!each || typeof each !== 'object' || Array.isArray(each)) return [];
    const item = each as Record<string, unknown>;
    const what = namedIn(item, BESIDE_KINDS, t);
    if (!what) return [];
    const level = ITEM_LEVELS[text(item.level) ?? ''] ?? 0;
    const side = text(item.side);
    if (side === 'Before') {
      return [[
        t('before {what}', { what }), t('usually before {what}', { what }), t('often before {what}', { what }),
        t('sometimes before {what}', { what }),
      ][level]];
    }
    if (side === 'After') {
      return [[
        t('after {what}', { what }), t('usually after {what}', { what }), t('often after {what}', { what }),
        t('sometimes after {what}', { what }),
      ][level]];
    }
    if (side === 'With') {
      return [[
        t('with {what}', { what }), t('usually with {what}', { what }), t('often with {what}', { what }),
        t('sometimes with {what}', { what }),
      ][level]];
    }
    return [];
  });
}

/** Who or what the word is said of, an item to a mark: "the subject is usually a thing", "said of fruit". */
function saidOf(items: unknown, t: Translate): string[] {
  if (!Array.isArray(items)) return [];
  return (items as unknown[]).flatMap((each) => {
    if (!each || typeof each !== 'object' || Array.isArray(each)) return [];
    const item = each as Record<string, unknown>;
    const what = namedIn(item, SAID_OF_KINDS, t);
    if (!what) return [];
    const level = ITEM_LEVELS[text(item.level) ?? ''] ?? 0;
    const role = text(item.role);
    if (role === 'Subject') {
      return [[
        t('the subject is {what}', { what }), t('the subject is usually {what}', { what }),
        t('the subject is often {what}', { what }), t('the subject is sometimes {what}', { what }),
      ][level]];
    }
    if (role === 'Object') {
      return [[
        t('the object is {what}', { what }), t('the object is usually {what}', { what }),
        t('the object is often {what}', { what }), t('the object is sometimes {what}', { what }),
      ][level]];
    }
    return [[
      t('said of {what}', { what }), t('usually said of {what}', { what }), t('often said of {what}', { what }),
      t('sometimes said of {what}', { what }),
    ][level]];
  });
}

/** "e", "e or i", "a, o or u": alternatives, the last joined with "or". */
function alternatives(items: string[], t: Translate): string {
  return items.length < 2 ? items.join('') : t('{said} or {phrase}', { said: items.slice(0, -1).join(', '), phrase: items[items.length - 1] });
}

/** The strings of a list, each once; nothing for a value that is not a list. */
function strings(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set((value as unknown[]).filter((item): item is string => typeof item === 'string' && !!item))] : [];
}

/**
 * "French" for fr, in the display language; nothing for a code that names no language the app knows. The names are
 * the app's own: Hermes has no Intl.DisplayNames to ask.
 */
function loanLanguage(code: string, t: Translate): string | undefined {
  if (!/^[a-z]{2,3}$/.test(code)) return undefined;
  if (LOAN_LANGUAGES[code]) return t(LOAN_LANGUAGES[code]);
  const name = languageName(code);
  return name !== code.toUpperCase() ? name : undefined;
}

/**
 * How a letter of the stem is respelt in some forms, one sentence for each item of `respelling`, made from its
 * fields: "c becomes qu before e: toqué", "l doubles: excelled", "e becomes ie when stressed: pienso". An item that
 * does not say which letter becomes what is left out.
 */
function respellings(items: unknown, t: Translate): string[] {
  if (!Array.isArray(items)) return [];
  return (items as unknown[]).flatMap((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
    const { change, to, before, when, optional, examples } = item as Record<string, unknown>;
    const [letter, becomes] = [text(change), text(to)];
    if (!letter || !becomes) return [];
    let said = becomes === letter + letter
      ? optional === true ? t('{letter} can double', { letter }) : t('{letter} doubles', { letter })
      : optional === true ? t('{letter} can become {to}', { letter, to: becomes }) : t('{letter} becomes {to}', { letter, to: becomes });
    const letters = alternatives(strings(before), t);
    if (letters) said = t('{rule} before {letters}', { rule: said, letters });
    if (when === 'silent') said = t('{rule} before a silent ending', { rule: said });
    else if (when === 'stressed') said = t('{rule} when stressed', { rule: said });
    const shown = strings(examples);
    return [shown.length ? `${said}: ${shown.join(', ')}` : said];
  });
}

/**
 * Grammar in words, in the order a dictionary gives it. `language` is the entry's code in capitals: it picks the
 * auxiliary's own word, and for German the article in place of the gender's name. `partOfSpeech` is the word's: it
 * tells an adjective's one form for both genders from a noun's common gender, and a noun that stands before another
 * noun from an adjective that stands before a noun.
 */
export function grammarMarks(grammar: DiscoverGrammar, language: string, t: Translate, partOfSpeech?: string | null): string[] {
  const mainly: unknown[] = Array.isArray(grammar.mainly) ? grammar.mainly : [];
  const often: unknown[] = Array.isArray(grammar.often) ? grammar.often : [];
  const sometimes: unknown[] = Array.isArray(grammar.sometimes) ? grammar.sometimes : [];
  /** Where a key's value stands in a `Levelled`: 0 without exception, 1 under `mainly`, 2 under `often`, 3 under `sometimes`. */
  const level = (key: string): 0 | 1 | 2 | 3 => mainly.includes(key) ? 1 : often.includes(key) ? 2 : sometimes.includes(key) ? 3 : 0;
  const noun = !!partOfSpeech && NOUNS.has(partOfSpeech.toUpperCase());
  const marks: string[] = [];
  const gender = text(grammar.gender);
  if (gender) {
    const oneForm = gender === 'Com' && !!partOfSpeech && !NOUNS.has(partOfSpeech.toUpperCase());
    const article = language === 'DE' ? GERMAN_ARTICLES[gender] : language === 'SV' && !oneForm ? SWEDISH_ARTICLES[gender] : '';
    const dutch = language === 'NL' && !!partOfSpeech && NOUNS.has(partOfSpeech.toUpperCase()) ? DUTCH_ARTICLES[gender] : '';
    // de fiets, het huis; a de word that is masculine or feminine says which after the article
    if (dutch) marks.push(dutch, ...(gender === 'Masc' || gender === 'Fem' ? [named(GRAMMAR.gender, gender, t)] : []));
    else marks.push(article || (oneForm ? t(ONE_FORM_FOR_BOTH_GENDERS) : named(GRAMMAR.gender, gender, t)));
  }
  // der or das Joghurt: the genders a noun is also used with. De or het matras: a Dutch noun's other article.
  const dutchNoun = language === 'NL' && !!partOfSpeech && NOUNS.has(partOfSpeech.toUpperCase());
  const otherArticle = (each: string): string => dutchNoun && gender && DUTCH_ARTICLES[each] !== DUTCH_ARTICLES[gender]
    ? DUTCH_ARTICLES[each] : t(GRAMMAR.gender[each]);
  const also = alternatives(strings(grammar.gender_also).filter((each) => ALSO_GENDERS.includes(each)).map(otherArticle), t);
  if (also) marks.push(t('also {genders}', { genders: also }));
  const plural = text(grammar.plural_class);
  if (plural) marks.push(t('plural {ending}', { ending: plural }));
  for (const key of ['countability', 'number', 'valency', 'position', 'aspect', 'animacy']) {
    const value = text(grammar[key]);
    if (key === 'valency' && value === 'Refl' && grammar['reflexive'] === true) continue;
    if (!value) continue;
    const weaker = key === 'position' && value === 'Attr' && noun
      ? BEFORE_ANOTHER_NOUN[level(key)]
      : [undefined, MAINLY, OFTEN, SOMETIMES][level(key)]?.[key]?.[value];
    marks.push(weaker ? t(weaker) : named(GRAMMAR[key], value, t));
    // обещать: imperfective, and sometimes used as a perfective too
    const second = key === 'aspect' ? text(grammar.aspect_also) : '';
    if (second && second !== value && GRAMMAR.aspect[second]) marks.push(t('also {aspect}', { aspect: t(GRAMMAR.aspect[second]) }));
  }
  // здесь пахнет дымом: a verb with a valency of its own that is also used without a subject
  if (text(grammar.valency_also) === 'Impers' && text(grammar.valency) !== 'Impers') {
    marks.push([t('also impersonal'), t('also impersonal'), t('often impersonal'), t('sometimes impersonal')][level('valency_also')]);
  }
  // twee jaar, tien euro: a noun of measure that does not take the plural after a number
  if (text(grammar.after_number) === 'Sing') marks.push(t('singular after a number'));
  const auxiliary = text(grammar.auxiliary);
  if (auxiliary) {
    const words = AUXILIARIES[language];
    const verb = !words
      ? auxiliary
      : auxiliary === 'both'
        ? t('{have} or {be}', { have: cited(words.have), be: cited(words.be) })
        : cited(auxiliary === 'be' ? words.be : words.have);
    marks.push(t('with {auxiliary}', { auxiliary: verb }));
    // ik heb gelopen, ik ben naar huis gelopen: a verb of movement takes "be" when where it goes is said
    if (text(grammar.be_with) === 'Direction') marks.push(t('{be} when a direction is named', { be: words ? cited(words.be) : 'be' }));
  }
  for (const [key, always] of Object.entries(FLAGS)) {
    if (typeof grammar[key] !== 'boolean') continue;
    const [yes, no] = [undefined, MAINLY_FLAGS, OFTEN_FLAGS, SOMETIMES_FLAGS][level(key)]?.[key] ?? always;
    const word = grammar[key] ? yes : no;
    if (word) marks.push(t(word));
  }
  const counter = text(grammar.classifier);
  if (counter) marks.push(t('counter {counter}', {counter}));
  const root = text(grammar.root);
  if (root) marks.push(t('root {root}', {root}));
  const nounClass = text(grammar.noun_class);
  if (nounClass) marks.push(t('noun class {nounClass}', {nounClass}));
  const stated = text(grammar.initial) ?? '';
  // Spanish states it on a feminine noun in stressed a: el agua and un hacha, or la hache and la a all the same.
  const initial = language === 'IT' ? ITALIAN_INITIAL[stated]?.[gender === 'Fem' ? 1 : 0]
    : language === 'ES' ? SPANISH_INITIAL[stated] : INITIAL[stated];
  if (initial) marks.push(t(initial));
  // Italian a, è, tre: the next word's first consonant is said double (a casa), which spelling does not show.
  if (text(grammar.next_start) === 'Double') marks.push(t('doubles the next consonant'));
  const read = READ[text(grammar.read) ?? ''];
  if (read) marks.push(t(read));
  const prefix = text(grammar.separable_prefix);
  if (prefix) marks.push(t('prefix {prefix}', { prefix: cited(prefix) }));
  for (const key of ['conjugation', 'declension']) {
    const value = text(grammar[key]);
    if (!value) continue;
    const kind = key === 'conjugation' ? t('conjugation') : t('declension');
    marks.push(/^\d$/.test(value) ? `${kind} ${value}` : `${value} ${kind}`);
  }
  for (const key of ['article', 'agreement', 'placement']) {
    const said = LEVELLED[key][text(grammar[key]) ?? '']?.[level(key)];
    if (said) marks.push(t(said));
  }
  const where = usedIn(grammar.used_in, t);
  if (where) {
    marks.push([
      t('used {where}', { where }), t('usually {where}', { where }), t('often {where}', { where }), t('sometimes {where}', { where }),
    ][level('used_in')]);
  }
  const loan = loanLanguage(text(grammar.loan) ?? '', t);
  if (loan) marks.push(t('borrowed from {language}', { language: loan }));
  const trademark = TRADEMARK[text(grammar.trademark) ?? ''];
  if (trademark) marks.push(t(trademark));
  if (grammar.italics === true) marks.push(t(LEVELLED_FLAGS.italics[level('italics')]));
  marks.push(...respellings(grammar.respelling, t));
  const places = strings(grammar.sentence_place).filter((place) => place === 'Start' || place === 'End');
  const place = LEVELLED.sentence_place[places.length > 1 ? 'Both' : places[0] ?? '']?.[level('sentence_place')];
  if (place) marks.push(t(place));
  if (grammar.parenthetical === true) marks.push(t(LEVELLED_FLAGS.parenthetical[level('parenthetical')]));
  const copula = LEVELLED.copula[text(grammar.copula) ?? '']?.[level('copula')];
  if (copula) marks.push(t(copula));
  const notWhere = usedIn(grammar.not_used_in, t);
  if (notWhere) {
    marks.push([
      t('not used {where}', { where: notWhere }), t('not usually used {where}', { where: notWhere }),
      t('often not used {where}', { where: notWhere }), t('sometimes not used {where}', { where: notWhere }),
    ][level('not_used_in')]);
  }
  for (const key of ['reflexive_meaning', 'object_case', 'mood_after']) {
    const said = SAID_OF_THE_WORD[key][text(grammar[key]) ?? '']?.[level(key)];
    if (said) marks.push(t(said));
  }
  for (const key of ['num_type', 'reflexive_case']) {
    const said = KINDS[key][text(grammar[key]) ?? ''];
    if (said) marks.push(t(said));
  }
  for (const [key, said] of Object.entries(KIND_FLAGS)) {
    if (grammar[key] === true) marks.push(t(said));
  }
  for (const key of ['gender_fixed', 'address', 'title', 'stands_alone']) {
    if (grammar[key] === true) marks.push(t(LEVELLED_FLAGS[key][level(key)]));
  }
  const alsoAs = alternatives(strings(grammar.also_as).map((each) => A_PART_OF_SPEECH[each]).filter(Boolean).map((each) => t(each)), t);
  if (alsoAs) {
    marks.push([
      t('also used as {what}', { what: alsoAs }), t('mostly used as {what}', { what: alsoAs }),
      t('often used as {what}', { what: alsoAs }), t('sometimes used as {what}', { what: alsoAs }),
    ][level('also_as')]);
  }
  marks.push(...beside(grammar.beside, t), ...saidOf(grammar.said_of, t));
  const byVariety = grammar.by_variety;
  if (byVariety && typeof byVariety === 'object') {
    for (const [variety, own] of Object.entries(byVariety as Record<string, DiscoverGrammar>)) {
      const differing = grammarMarks(own, language, t, partOfSpeech);
      // A regular form is worth marking when it overrides an irregular default, as in US "spelled".
      if (grammar['irregular'] === true && own['irregular'] === false) differing.push(t('regular'));
      if (differing.length) marks.push(`${varietyName(variety, t)}: ${differing.join(', ')}`);
    }
  }
  return marks;
}

/** What a form is: "plural", "past participle", "3rd person singular present"; empty when its features say nothing. */
export function formLabel(form: DiscoverForm, t: Translate, language = '', partOfSpeech?: string | null): string {
  const { features } = form;
  // Prs also covers possessives and reflexives. Prefer the more specific label when available.
  const specific = features['Poss'] === 'Yes' || features['Reflex'] === 'Yes';
  const words = FEATURE_ORDER.filter(name => features[name] && !(name === 'PronType' && features[name] === 'Prs' && specific))
    .map(name => features[name].split(',').map(value => {
      // Russian grammar calls its locative the prepositional case; the second locative (в лесу) is Loc2 in the entry.
      if (language === 'RU' && name === 'Case' && value === 'Loc') return t('prepositional');
      if (partOfSpeech === 'PRON') {
        if (name === 'PronType' && value === 'Prs') return t('personal pronoun');
        if (name === 'Reflex' && value === 'Yes') return t('reflexive pronoun');
        if (name === 'Poss' && value === 'Yes') return t('possessive pronoun');
      }
      return named(FEATURES[name], value, t);
    }).join(' / '));
  const verbForms = (features.VerbForm ?? '').split(',');
  if (verbForms.includes('Part')) {
    const participle = features.Tense === 'Past' ? t('past participle') : features.Tense === 'Pres' ? t('present participle') : t('participle');
    const tense = features.Tense ? words.indexOf(named(FEATURES.Tense, features.Tense, t)) : -1;
    // "Fin,Part" is one form doing both jobs: "past and past participle".
    if (tense >= 0) {
      words.splice(tense, 1, verbForms.includes('Fin') ? t('{tense} and {participle}', { tense: words[tense], participle }) : participle);
    } else words.push(participle);
  } else if (verbForms.includes('Inf')) words.push(t('infinitive'));
  else if (verbForms.includes('Ger')) words.push(t('gerund'));
  // The Swedish form after har and hade (talat, skrivit), which is not the past participle
  else if (verbForms.includes('Sup')) words.push(t('supine'));
  // The two presents of Turkish: geniş zaman (gelir) and the present in -iyor (geliyor)
  const aspects = (features.Aspect ?? '').split(',');
  const present = words.indexOf(named(FEATURES.Tense, 'Pres', t));
  if (present >= 0 && aspects.includes('Hab')) words.splice(present, 1, t('aorist'));
  else if (present >= 0 && aspects.includes('Prog')) words.splice(present, 1, t('present continuous'));
  const sounds = Object.entries(form.ipa ?? {});
  const readings = sounds.map(([tag, ipa]) => sounds.length === 1 ? ipa : varietyName(tag, t) + ' ' + ipa);
  // "plural, usually": the form a word mostly takes, beside another of the same features.
  const howOften = form.frequency === 'mainly' ? t('usually') : form.frequency === 'often' ? t('often')
    : form.frequency === 'sometimes' ? t('sometimes') : form.frequency === 'rarely' ? t('rarely used') : '';
  return [...readings, [...new Set(words)].join(' '), standsBefore(features.Before, t), ...form.varieties.map((variety) => varietyName(variety, t)), howOften, form.note].filter(Boolean).join(', ');
}

/**
 * A relation as the sheet says it, before the word it points at: "from", "diminutive of"; one that says which form
 * of that word this is says it as a form is said: "3rd person accusative plural form of".
 */
export function relationLabel(relation: DiscoverRelation, t: Translate, language = ''): string {
  const features = relation.type === 'form_of' && relation.features
    ? formLabel({ form: relation.lemma, features: relation.features, varieties: [], senses: [], reading: null, note: null }, t, language, relation.partOfSpeech)
    : '';
  return features ? t('{features} form of', { features }) : named(RELATIONS, relation.type, t);
}

/**
 * `DiscoverSense.index` of the senses that write the word so, when only some of the word's senses do; empty for all.
 * A sense with no spellings of its own carries every spelling of the word.
 */
function spelledIn(spelling: string, lexeme: number, senses: DiscoverSense[]): number[] {
  const own = senses.filter((sense) => sense.lexeme === lexeme);
  const carrying = own.filter((sense) => !sense.senseSpellings?.length || sense.senseSpellings.includes(spelling));
  return carrying.length < own.length ? carrying.map((sense) => sense.index) : [];
}

/** What the sheet prints under a word's part of speech. */
export interface LexemeFacts {
  structure?: string[];
  /** "die · plural -¨e · countable or uncountable". */
  grammar: string[];
  note: string | null;
  /**
   * Each spelling with who writes it so: "colour" (British, Australian). One the word is mostly or often written in
   * says so ("Earth" usually), and names in `senses` the meanings it is written so in when those are not all of them.
   */
  spellings: { text: string; where: string; senses: number[] }[];
  forms: { form: string; label: string; senses: number[] }[];
  relations: { why?: string; targetLexemeId?: string; label: string; lemma: string; partOfSpeech: string; senses: number[] }[];
}

export function lexemeFacts(lexeme: DiscoverLexeme, language: string, t: Translate, senses: DiscoverSense[] = []): LexemeFacts {
  return {
    ...(lexeme.structure?.length && {structure: lexeme.structure}),
    grammar: grammarMarks(lexeme.grammar, language, t, lexeme.partOfSpeech),
    note: text(lexeme.grammar.note),
    spellings: lexeme.spellings.map((spelling) => ({
      text: spelling.text,
      where: [
        scriptName(spelling.script, spelling.text), ...spelling.varieties.map((variety) => varietyName(variety, t)),
        ...(spelling.preReform ? [t('before the spelling reform')] : []),
        ...(spelling.reformed ? [t('since the spelling reform')] : []),
        ...(spelling.frequency ? [spelling.frequency === 'mainly' ? t('usually') : t('often')] : []),
      ].filter(Boolean).join(', '),
      senses: spelling.frequency ? spelledIn(spelling.text, lexeme.index, senses) : [],
    })),
    forms: lexeme.forms.map((form) => ({ form: writtenForm(form.form, form.reading, form.notation), label: formLabel(form, t, language, lexeme.partOfSpeech), senses: form.senses })),
    relations: lexeme.relations.map((relation) => ({
      ...(relation.why && {why: relation.why}),
      ...(relation.targetLexemeId ? {targetLexemeId: relation.targetLexemeId} : {}),
      label: relationLabel(relation, t, language),
      lemma: relation.lemma,
      partOfSpeech: partOfSpeechLabel(relation.partOfSpeech, t),
      senses: relation.senses,
    })),
  };
}

/** What the sheet prints on a sense besides its meaning and example. */
export interface SenseFacts {
  /** Where and how it is used, and its field: "British", "informal", "computing". */
  marks: string[];
  /** Its grammar where it differs from the word's: "uncountable", "usually plural". */
  grammar: string[];
  note: string | null;
}

export function senseFacts(sense: DiscoverSense, language: string, t: Translate): SenseFacts {
  return {
    marks: senseMarks(sense.labels, sense.regions, t),
    grammar: grammarMarks(sense.grammar, language, t, sense.partOfSpeech),
    note: text(sense.grammar.note),
  };
}

/** Only name the grammar when every matching form agrees. */
export function readingLabel(reading: DiscoverPronunciation, lexemes: DiscoverLexeme[] = [], t: Translate): string {
  if (!reading.form || !reading.variety) return reading.form ?? '';
  const variety = reading.variety;
  const language = variety.split('-')[0].toUpperCase();
  const labels = new Set(lexemes.flatMap(word => word.forms
    .filter(form => form.form === reading.form && form.ipa?.[variety] === reading.ipa)
    .map(form => formLabel({...form, ipa: undefined, varieties: [], note: null}, t, language, word.partOfSpeech))));
  const label = labels.size === 1 ? [...labels][0] : '';
  return label ? reading.form + ' · ' + label : reading.form;
}
