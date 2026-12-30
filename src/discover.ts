import {senseDetails, soundDetails, wordStructure, writtenSyllables, type SoundDetails, type SenseDetails} from './entry-details';
import type { Translate } from './i18n';

export interface DiscoverFrequency {
  score: number;
  band: string;
  provenance: string;
}

export type ClipStatus = 'verified' | 'unverified';

/** One way the word is said; `clipUrl` is a path under the API base, the client prepends its own. */
export interface DiscoverPronunciation extends SoundDetails {
  form?: string;
  matchesContext?: boolean;
  context?: string | null;
  senses?: number[];
  variety: string | null;
  ipa: string | null;
  /**
   * `ipa` written out in the letters of the reader's language, for a reader who does not read the phonetic alphabet
   * (shih-BOO-kuh); absent where the backend has none.
   */
  respelling?: string;
  clipUrl: string | null;
  clipStatus: ClipStatus | null;
}

export const PRONUNCIATION_GUIDES = ['transcription', 'stress', 'spelling', 'reading'] as const;
export type PronunciationGuide = typeof PRONUNCIATION_GUIDES[number];

export interface DiscoverExample {
  text: string;
  translation: string | null;
}

/** What kind of word a sense is, each axis by itself; the lexicon's own keys, absent ones null, empty or false. */
export interface DiscoverLabels {
  formality: string | null;
  attitude: string[];
  time: string | null;
  style: string[];
  normativity: string | null;
  domain: string | null;
  politeness: string | null;
  figurative: boolean;
  rare: boolean;
}

/** The language with a country (en-GB) or a UN area (es-419), and whether the sense is used only or mainly there. */
export interface DiscoverRegion {
  variety: string;
  extent: string;
}

/** Grammar as the lexicon writes it: gender "Fem", countability "Mass", irregular true, mainly ["position"]. */
export type DiscoverGrammar = Record<string, unknown>;

export interface DiscoverSense extends SenseDetails {
  key?: string | null;
  index: number;
  headword: string;
  partOfSpeech: string | null;
  transcription: string | null;
  translations: string[];
  definition: string | null;
  cefr: string | null;
  examples: DiscoverExample[];
  /** `DiscoverLexeme.index` of the word the sense belongs to; null when no lexicon entry stands behind it. */
  lexeme: number | null;
  labels: DiscoverLabels;
  regions: DiscoverRegion[];
  /** What differs from the word's own grammar in this sense. */
  grammar: DiscoverGrammar;
  /** How the word is built into a sentence, every open place marked: "decide on sth". */
  frames: string[];
  /** The words the sense is commonly said with, the less guessable first. */
  collocations: string[];
  antonyms: string[];
  antonymPartsOfSpeech?: string[];
  /** The standard word for a nonstandard one. */
  standardAlternative: string | null;
}

export interface DiscoverSpelling {
  script?: string;
  text: string;
  /** The varieties that write it so; empty for all of them. */
  varieties: string[];
  preReform: boolean;
  /** A spelling a reform introduced that stands beside the traditional one, both correct: French ognon, évènement. */
  reformed?: true;
  /** Set on the spelling the word is mostly (`mainly`) or often written in beside another: Sphynx, Vaseline. */
  frequency?: 'mainly' | 'often';
}

export interface DiscoverForm {
  notation?: string;
  ipa?: Record<string, string>;
  form: string;
  /** Universal Dependencies features: {Number: "Plur"}, {Tense: "Past", VerbForm: "Part"}. */
  features: Record<string, string>;
  varieties: string[];
  /** `DiscoverSense.index` of the senses the form belongs to; empty for all. */
  senses: number[];
  reading: string | null;
  note: string | null;
  /** For a form used beside another of the same features: the plural a word mostly, often or sometimes takes. */
  frequency?: 'mainly' | 'often' | 'sometimes' | 'rarely';
}

export interface DiscoverRelation {
  why?: string;
  targetLexemeId?: string;
  type: string;
  lemma: string;
  partOfSpeech: string | null;
  senses: number[];
  /** On a form_of relation, which form of the lemma this word is, in a form's own features: {Case: "Acc", Number: "Plur"}. */
  features: Record<string, string> | null;
}

/** One word behind the sheet's senses: a lemma in one part of speech, with what holds for all its senses. */
export interface DiscoverLexeme {
  structure?: string[];
  id?: string;
  index: number;
  lemma: string;
  partOfSpeech: string | null;
  grammar: DiscoverGrammar;
  spellings: DiscoverSpelling[];
  forms: DiscoverForm[];
  relations: DiscoverRelation[];
}

export interface ContextGrammar {
  groups?: {label: string; text: string}[];
  roles?: string[];
  topics?: {id: string; title: string}[];
  ref?: string;
  index?: number;
  label: string;
  explanation: string;
  verbForm?: string;
}

export interface DiscoverLookup {
  contextGrammar?: ContextGrammar;
  matchedText?: string | null;
  additionalEntries?: DiscoverLookup[];
  homophones?: {word: string; varieties: string[]; senses: number[]}[];
  contextParts?: [number, number][];
  resolutionStatus?: 'matched' | 'unmatched';
  entry: string;
  sourceContext: string | null;
  language: string;
  translationLanguage: string;
  provider: string | null;
  frequency: DiscoverFrequency | null;
  pronunciations: DiscoverPronunciation[];
  senses: DiscoverSense[];
  /** The words the senses belong to; empty unless the lexicon answered. */
  lexemes: DiscoverLexeme[];
  /** When a standalone miss was answered in another language, the language originally asked for. */
  requestedLanguage: string | null;
  /** Other lexicon languages that also hold the word. */
  availableLanguages: string[];
  /** True when the word is written in an alphabet the requested language does not use. */
  scriptMismatch: boolean;
  /**
   * What tells a learner how a word of `language` is said, as the dictionary names it: the transcription, the word
   * with its stress marked (a reading's `reading`), the spelling itself, or a reading in the language's own phonetic
   * script. A sheet leads with what it names and keeps the transcription one tap away. Absent when no lexicon entry
   * stands behind the sheet, or the backend names a value this build does not know.
   */
  pronunciationGuide?: PronunciationGuide;
  /** Set when the dictionary has no entry for the word in the language asked for. */
  miss: DiscoverMiss | null;
  /**
   * Set when a word with no entry yet has been handed to the writer: beside a NOT_WRITTEN miss, or beside an
   * abbreviation a member asked to have written.
   */
  wanted: DiscoverWanted | null;
}

export const DISCOVER_MISS_KINDS = ['NOT_WRITTEN', 'NAME', 'SHORTENED_OR_MISSPELLED', 'FRAGMENT', 'UNKNOWN'] as const;
export type DiscoverMissKind = (typeof DISCOVER_MISS_KINDS)[number];

/** The misses an entry can be written for: a word not written yet, and an abbreviation a member asked for. */
const MAY_BE_WRITTEN: readonly DiscoverMissKind[] = ['NOT_WRITTEN', 'SHORTENED_OR_MISSPELLED', 'UNKNOWN'];

/**
 * What a word with no entry is, as far as the backend can tell: a word (or a form of `word`) not written yet, a
 * name, an abbreviation or misspelling, a piece of a word, or nothing it knows. `suggestions` are entries spelled
 * nearly like it, the likeliest first; they are offered, never applied.
 */
export interface DiscoverMiss {
  generation?: 'APPROVED' | 'ON_DEMAND';
  kind: DiscoverMissKind;
  word: string | null;
  suggestions: string[];
}

export const DISCOVER_WANTED_STATES = ['QUEUED', 'WRITING', 'WRITTEN', 'LATER', 'FAILED'] as const;
export type DiscoverWantedState = (typeof DISCOVER_WANTED_STATES)[number];

/**
 * Where the writing of a missing entry stands: waiting for the writer, being written, published a moment ago
 * (look it up again at once), put off to a later day, or tried and failed. `word` is the word the entry is
 * written under, which may be the base of what was typed.
 */
export interface DiscoverWanted {
  word: string | null;
  phase?: string;
  draft?: DiscoverDraft;
  state: DiscoverWantedState;
}

interface DiscoverDraft {
  revision: string;
  senses: { definition: string; example: string }[];
}

/** What the dictionary says when asked how a missing entry's writing stands; NOT_WANTED when nobody is writing it. */
export interface DiscoverWantedStatus extends Omit<DiscoverWanted, 'state'> {
  state: DiscoverWantedState | 'NOT_WANTED';
}

/**
 * The sheet asks how the writing of an entry stands with a request the server holds open until the state changes,
 * or for `WANTED_WAIT_SECONDS`; the request itself is given a little longer. It asks again as soon as it is
 * answered, for at most `WANTED_POLL_LIMIT_MS` in all.
 */
export const WANTED_WAIT_SECONDS = 20;
export const WANTED_REQUEST_TIMEOUT_MS = 30_000;
export const WANTED_POLL_LIMIT_MS = 5 * 60_000;
/** An answer that still says "waiting" this soon was not held: the sheet pauses this long before asking again. */
export const WANTED_UNHELD_PAUSE_MS = 2_000;
/** The pause after a request that failed. */
export const WANTED_FAILED_PAUSE_MS = 3_000;

const text = (value: unknown) => (typeof value === 'string' && value ? value : null);
const record = (value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const list = (value: unknown) => (Array.isArray(value) ? value : []);
const strings = (value: unknown) => list(value).filter((item): item is string => typeof item === 'string' && !!item);
const numbers = (value: unknown) => list(value).filter((item): item is number => typeof item === 'number');

function parsePronunciation(value: unknown): DiscoverPronunciation | null {
  const data = record(value);
  if (!data) return null;
  const status = text(data.clipStatus);
  return {
    variety: text(data.variety),
    ...writtenSyllables(data.syllables),
    ...soundDetails(data.details, text(data.variety) ?? ''),
    ipa: text(data.ipa),
    ...(text(data.respelling) ? {respelling: text(data.respelling)!} : {}),
    ...(text(data.form) ? {form: text(data.form)!} : {}),
    ...(data.matchesContext === true ? {matchesContext: true} : {}),
    context: text(data.context),
    senses: numbers(data.senses),
    clipUrl: text(data.clipUrl),
    clipStatus: status === 'verified' || status === 'unverified' ? status : null,
  };
}

function parseExample(value: unknown): DiscoverExample | null {
  const data = record(value);
  const sentence = data && text(data.text);
  if (!sentence) return null;
  return { text: sentence, translation: text(data.translation) };
}

function parseSense(value: unknown): DiscoverSense | null {
  const data = record(value);
  if (!data) return null;
  return {
    index: typeof data.index === 'number' ? data.index : 0,
    key: text(data.key),
    headword: text(data.headword) ?? '',
    partOfSpeech: text(data.partOfSpeech),
    transcription: text(data.transcription),
    translations: list(data.translations).filter((item): item is string => typeof item === 'string'),
    definition: text(data.definition),
    cefr: text(data.cefr),
    examples: list(data.examples).flatMap((item) => parseExample(item) ?? []),
    lexeme: typeof data.lexeme === 'number' ? data.lexeme : null,
    labels: parseLabels(data.labels),
    regions: list(data.regions).flatMap((item) => {
      const region = record(item);
      const variety = region && text(region.variety);
      return variety ? [{ variety, extent: text(region.extent) ?? 'only' }] : [];
    }),
    grammar: record(data.grammar) ?? {},
    ...senseDetails(data),
    frames: strings(data.frames),
    collocations: strings(data.collocations),
    antonyms: strings(data.antonyms),
    antonymPartsOfSpeech: list(data.antonymPartsOfSpeech).map(pos => typeof pos === 'string' ? pos : ''),
    standardAlternative: text(data.standardAlternative),
  };
}

function parseLabels(value: unknown): DiscoverLabels {
  const labels = record(value) ?? {};
  return {
    formality: text(labels.formality),
    attitude: strings(labels.attitude),
    time: text(labels.time),
    style: strings(labels.style),
    normativity: text(labels.normativity),
    domain: text(labels.domain),
    politeness: text(labels.politeness),
    figurative: labels.figurative === true,
    rare: labels.rare === true,
  };
}

function parseLexeme(value: unknown): DiscoverLexeme | null {
  const data = record(value);
  const lemma = data && text(data.lemma);
  if (!lemma || typeof data.index !== 'number') return null;
  const structure = wordStructure(data);
  return {
    ...(text(data.id) ? {id: data.id as string} : {}),
    index: data.index,
    lemma,
    partOfSpeech: text(data.partOfSpeech),
    grammar: record(data.grammar) ?? {},
    ...(structure.length && {structure}),
    spellings: list(data.spellings).flatMap((item) => {
      const spelling = record(item);
      const written = spelling && text(spelling.text);
      return written ? [{ text: written, ...(typeof spelling.script === 'string' && {script: spelling.script}), varieties: strings(spelling.varieties), preReform: spelling.pre_reform === true, ...(spelling.reformed === true && { reformed: true as const }), ...((spelling.frequency === 'mainly' || spelling.frequency === 'often') && {frequency: spelling.frequency}) }] : [];
    }),
    forms: list(data.forms).flatMap((item) => {
      const form = record(item);
      const written = form && text(form.form);
      if (!written) return [];
      // A person may come as a number (3); every feature is read as its text.
      const features = Object.fromEntries(Object.entries(record(form.features) ?? {}).map(([name, feature]) => [name, String(feature)]));
      const ipa = Object.fromEntries(Object.entries(record(form.ipa) ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
      return [{ ...(Object.keys(ipa).length ? {ipa} : {}), form: written, ...(typeof form.notation === 'string' && {notation: form.notation}), features, varieties: strings(form.varieties), senses: numbers(form.senses), reading: text(form.reading), note: text(form.note), ...((form.frequency === 'mainly' || form.frequency === 'often' || form.frequency === 'sometimes' || form.frequency === 'rarely') && {frequency: form.frequency}) }];
    }),
    relations: list(data.relations).flatMap((item) => {
      const relation = record(item);
      const target = relation && text(relation.lemma);
      const type = relation && text(relation.type);
      const features = relation && record(relation.features);
      return target && type ? [{ ...(text(relation.targetLexemeId) ? {targetLexemeId: relation.targetLexemeId as string} : {}), type, ...(typeof relation.why === 'string' && {why: relation.why}), lemma: target, partOfSpeech: text(relation.partOfSpeech), senses: numbers(relation.senses), features: features ? Object.fromEntries(Object.entries(features).map(([name, feature]) => [name, String(feature)])) : null }] : [];
    }),
  };
}

/** Keep dictionary order separate from what the sentence actually establishes. */
export function initialSenseIndex(
  lookup: Pick<DiscoverLookup, 'entry' | 'senses' | 'resolutionStatus'>,
  context?: string,
  senseId?: string,
  resolved = false,
): number {
  const linked = senseId ? lookup.senses.findIndex(sense => sense.key === senseId) : -1;
  if (linked >= 0) return linked;
  if (!lookup.senses.length) return -1;
  if (lookup.resolutionStatus === 'matched') return 0;
  if (resolved || lookup.resolutionStatus === 'unmatched') return -1;
  if (context?.trim() && context.trim().toLowerCase() !== lookup.entry.toLowerCase() && lookup.senses.length > 1) return -1;
  return 0;
}

/**
 * What a sense means, as the lines a card keeps: its translations, or, for a lexicon sense that has none yet, its
 * definition in the word's own language. Empty when the sense says neither.
 */
export function senseMeanings(sense: DiscoverSense | null | undefined): string[] {
  if (!sense) return [];
  return sense.translations.length ? sense.translations : sense.definition ? [sense.definition] : [];
}

/**
 * Shapes a lookup response for the screen. The lexicon fields (pronunciations, definitions, CEFR,
 * examples, the words behind the senses and what a sense is said with) are additive; a response
 * without them yields empty lists and nulls.
 */
export function parseDiscoverLookup(value: unknown): DiscoverLookup {
  const data = record(value) ?? {};
  const frequency = record(data.frequency);
  const miss = parseMiss(data.miss);
  const grammar = record(data.contextGrammar);
  return {
    ...(list(data.additionalEntries).length && {additionalEntries: list(data.additionalEntries).map(parseDiscoverLookup)}),
    ...(text(data.matchedText) && {matchedText: text(data.matchedText)}),
    entry: text(data.entry) ?? '',
    ...(grammar && typeof grammar.label === 'string' && typeof grammar.explanation === 'string' && {
      contextGrammar: {
        label: grammar.label, explanation: grammar.explanation, verbForm: text(grammar.verbForm) ?? undefined,
        topics: list(grammar.topics).flatMap(item => {
          const topic = record(item);
          const id = text(topic?.id), title = text(topic?.title);
          return id && title ? [{id, title}] : [];
        }),
        ref: text(grammar.ref) ?? undefined, index: typeof grammar.index === 'number' ? grammar.index : undefined,
      },
    }),
    ...(Array.isArray(data.contextParts) && {contextParts: data.contextParts.filter((part): part is [number, number] =>
      Array.isArray(part) && part.length === 2 && part.every(Number.isInteger) && part[0] >= 0 && part[1] > part[0])}),
    ...(data.resolutionStatus === 'matched' || data.resolutionStatus === 'unmatched' ? {resolutionStatus: data.resolutionStatus} : {}),
    sourceContext: text(data.sourceContext),
    language: text(data.language) ?? '',
    translationLanguage: text(data.translationLanguage) ?? '',
    provider: text(data.provider),
    frequency:
      frequency && typeof frequency.score === 'number'
        ? { score: frequency.score, band: text(frequency.band) ?? '', provenance: text(frequency.provenance) ?? '' }
        : null,
    ...(list(data.homophones).length && {homophones: list(data.homophones).flatMap(item => {
      const other = record(item);
      return other && typeof other.word === 'string'
        ? [{word: other.word, varieties: strings(other.varieties), senses: numbers(other.senses)}] : [];
    })}),
    pronunciations: list(data.pronunciations).flatMap((item) => parsePronunciation(item) ?? []),
    senses: list(data.senses).flatMap((item) => parseSense(item) ?? []),
    lexemes: list(data.lexemes).flatMap((item) => parseLexeme(item) ?? []),
    requestedLanguage: text(data.requestedLanguage),
    availableLanguages: strings(data.availableLanguages),
    scriptMismatch: data.scriptMismatch === true,
    ...((PRONUNCIATION_GUIDES as readonly unknown[]).includes(data.pronunciationGuide)
      ? {pronunciationGuide: data.pronunciationGuide as PronunciationGuide}
      : {}),
    miss,
    wanted: miss && MAY_BE_WRITTEN.includes(miss.kind) ? parseWanted(data.wanted) : null,
  };
}

/** A kind this build has no words for reads as unknown, so a newer backend never breaks the sheet. */
function parseMiss(value: unknown): DiscoverMiss | null {
  const miss = record(value);
  if (!miss) return null;
  const kind = text(miss.kind);
  return {
    ...(miss.generation === 'APPROVED' || miss.generation === 'ON_DEMAND' ? {generation: miss.generation} : {}),
    kind: DISCOVER_MISS_KINDS.find((known) => known === kind) ?? 'UNKNOWN',
    word: text(miss.word),
    suggestions: list(miss.suggestions).flatMap((item) => text(record(item)?.headword) ?? []),
  };
}

/** A state this build has no words for reads as not wanted, so the sheet says what it said before. */
export function parseWantedStatus(value: unknown): DiscoverWantedStatus {
  const status = record(value);
  const rawDraft = status?.state === 'WRITING' ? record(status.draft) : null;
  const revision = text(rawDraft?.revision);
  const draft = revision ? {
    revision,
    senses: list(rawDraft?.senses).flatMap(item => {
      const sense = record(item);
      const definition = text(sense?.definition);
      const example = text(sense?.example);
      return definition || example ? [{ definition: definition ?? '', example: example ?? '' }] : [];
    }),
  } : undefined;
  return {
    ...(typeof status?.phase === 'string' ? { phase: status.phase } : {}),
    ...(draft ? { draft } : {}),
    word: text(status?.word),
    state: DISCOVER_WANTED_STATES.find((known) => known === status?.state) ?? 'NOT_WANTED',
  };
}

export function wantedObservation(wanted: DiscoverWantedStatus | null | undefined): string | undefined {
  return wanted?.draft ? `${wanted.phase ?? wanted.state}/${wanted.draft.revision}` : wanted?.phase;
}

function parseWanted(value: unknown): DiscoverWanted | null {
  const { state, ...status } = parseWantedStatus(value);
  return state === 'NOT_WANTED' ? null : { ...status, state };
}

/** True while the entry is on its way, so the sheet should keep waiting for it. */
export function wantedPolls(lookup: DiscoverLookup | null | undefined): boolean {
  const state = lookup?.wanted?.state;
  return state === 'QUEUED' || state === 'WRITING' || state === 'WRITTEN';
}

/**
 * How long to pause before the next request, given the answer (null when the request failed) and how long it took.
 * A held request is followed at once; a server that answered "still waiting" straight away is not hammered.
 */
export function wantedPauseMs(status: DiscoverWantedStatus | null, tookMs: number): number {
  if (!status) return WANTED_FAILED_PAUSE_MS;
  const waiting = status.state === 'QUEUED' || status.state === 'WRITING';
  return waiting && tookMs < WANTED_UNHELD_PAUSE_MS ? WANTED_UNHELD_PAUSE_MS : 0;
}

/**
 * The lookup as the sheet shows it after asking how the writing stands: still waiting, published (to be looked up
 * again), put off to a later day, or, when the writer failed or nobody is writing it, simply without an entry.
 */
export function wantedNext(lookup: DiscoverLookup, status: DiscoverWantedStatus): DiscoverLookup {
  if (!wantedPolls(lookup)) return lookup;
  if (status.state === 'FAILED' || status.state === 'NOT_WANTED') return { ...lookup, wanted: null };
  return { ...lookup, wanted: { ...status, word: status.word ?? lookup.wanted?.word ?? null, state: status.state } };
}

/** The lookup as the sheet shows it once the wait has run out: the entry will come on a later day. */
export function wantedLater(lookup: DiscoverLookup): DiscoverLookup {
  return lookup.wanted ? { ...lookup, wanted: { word: lookup.wanted.word, state: 'LATER' } } : lookup;
}

/**
 * What the sheet says of a word with no entry: a line that names what the word is and, for some kinds, a second
 * that explains. `language` is the name of the language looked in. A word not written yet, and an abbreviation
 * a member asked for, read differently while the entry is being written (`wanted`) or is put off to a
 * later day.
 */
export function entryPhase(phase: string | undefined, t: Translate): string | null {
  switch (phase) {
    case 'QUEUED': return t('In queue');
    case 'PREPARING': return t('Preparing entry');
    case 'GENERATING': return t('Generating entry');
    case 'CHECKING': return t('Checking entry');
    case 'PUBLISHING': return t('Publishing entry');
    case 'RETRYING': return t('Waiting to retry');
    default: return null;
  }
}

export function missCopy(
  miss: DiscoverMiss,
  entry: string,
  language: string,
  t: Translate,
  wanted?: DiscoverWanted | null,
): { title: string; detail: string | null } {
  if (MAY_BE_WRITTEN.includes(miss.kind) && (wanted?.state === 'QUEUED' || wanted?.state === 'WRITING' || wanted?.state === 'WRITTEN')) {
    const phase = entryPhase(wanted.phase, t);
    if (phase) return { title: phase, detail: t('The entry will appear here when it’s ready.') };
    return {
      title: t('We’re writing the entry for “{word}” now.', { word: wanted.word ?? miss.word ?? entry }),
      detail: t('It usually takes a minute or two. It will appear here by itself.'),
    };
  }
  switch (miss.kind) {
    case 'NOT_WRITTEN': {
      if (wanted?.state === 'LATER') {
        return {
          title: t('“{entry}” has no entry yet.', { entry }),
          detail: t('It is in line to be written; look it up again later.'),
        };
      }
      const base = miss.word && miss.word.toLocaleLowerCase() !== entry.toLocaleLowerCase() ? miss.word : null;
      return {
        title: t('“{entry}” has no entry yet.', { entry }),
        detail: base
          ? t('It is a form of “{word}”, a {language} word the dictionary hasn’t written yet.', { word: base, language })
          : t('It is a {language} word the dictionary hasn’t written yet.', { language }),
      };
    }
    case 'NAME':
      return {
        title: t('“{entry}” is a name.', { entry }),
        detail: t('The dictionary holds words, not the names of people, places or brands.'),
      };
    case 'SHORTENED_OR_MISSPELLED':
      return {
        title: t('“{entry}” is an abbreviation or a misspelling.', { entry }),
        detail: wanted?.state === 'LATER' ? t('It is in line to be written; look it up again later.') : null,
      };
    case 'FRAGMENT':
      return { title: t('“{entry}” is a letter, a sign or a piece of a word, not a word of its own.', { entry }), detail: null };
    default:
      return {
        title: t('No {language} word “{entry}” that we know of.', { entry, language }),
        detail:
          wanted?.state === 'LATER'
            ? t('It is in line to be written; look it up again later.')
            : miss.suggestions.length ? null : t('Check the spelling, or the language you’re looking in.'),
      };
  }
}

/** Sense numbers survive reordering when a book opens on a saved meaning.
 * Prefer the passage or inflection where it still applies. Otherwise light the
 * readings specific to this meaning, leaving shared pronunciations neutral. */
export function readingSelection(
  readings: DiscoverPronunciation[],
  senses: Pick<DiscoverSense, 'index'>[],
  selected: number | undefined,
) {
  if (selected === undefined) return {applicable: readings, highlighted: readings.filter(reading => reading.matchesContext)};
  const applicable = readings.filter(reading =>
    !reading.senses?.length || (selected !== undefined && reading.senses.includes(selected)));
  const matched = applicable.filter(reading => reading.matchesContext);
  const highlighted = matched.length ? matched : applicable.filter(reading =>
    reading.senses?.length && senses.some(sense => !reading.senses?.includes(sense.index)));
  return { applicable, highlighted };
}

/** The learner's own variety first, the rest in the order the dictionary gave them. */
export function orderedPronunciations(pronunciations: DiscoverPronunciation[], preferredVariety?: string | null) {
  const preferred = preferredVariety?.toLowerCase();
  if (!preferred) return pronunciations;
  return [
    ...pronunciations.filter((item) => item.variety?.toLowerCase() === preferred),
    ...pronunciations.filter((item) => item.variety?.toLowerCase() !== preferred),
  ];
}

/** Where a clip is fetched from: the API base plus the path the dictionary sent, or that path if it is already absolute. */
export function clipUri(apiBaseUrl: string, clipUrl: string) {
  return /^https?:\/\//.test(clipUrl) ? clipUrl : `${apiBaseUrl}${clipUrl.startsWith('/') ? '' : '/'}${clipUrl}`;
}

export function sentenceWords(value: string) {
  let position = 0;
  let last = 0;
  return Array.from(value.matchAll(/[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu), match => {
    position += Array.from(value.slice(last, match.index)).length;
    last = match.index;
    return {word: match[0], wordStart: position};
  });
}

export function tokenizeSentence(value: string) {
  return sentenceWords(value).map(token => token.word);
}

export function normalizedLookupEntry(value: string) {
  return value.replace(/^[^\p{L}\p{M}]+|[^\p{L}\p{M}'’-]+$/gu, '').trim();
}


export interface ResolvedPassage {
  status: 'pending' | 'completed' | 'failed' | 'unresolved';
  sentences?: {text: string; analysis?: ContextGrammar; units: {headword: string; status: string; grammar?: ContextGrammar; parts: [number, number][]; senseId?: string; definition?: string; meaning?: string}[]}[];
}

export function passageTokens(passage?: ResolvedPassage) {
  return (passage?.sentences ?? []).flatMap(sentence => {
    const points = Array.from(sentence.text);
    return sentence.units.map((unit, index) => ({
      analysis: index === 0 ? sentence.analysis : undefined,
      wordStart: unit.parts.length === 1 ? unit.parts[0][0] : undefined,
      word: unit.parts.length === 1 ? points.slice(...unit.parts[0]).join('') : unit.headword || unit.parts.map(([a, b]) => points.slice(a,b).join('')).join(' '), senseId: unit.senseId, context: sentence.text,
      label: unit.parts.map(([a, b], index) => {
        const gap = index ? points.slice(unit.parts[index - 1][1], a).join('') : '';
        return (gap.trim() ? ' … ' : gap) + points.slice(a, b).join('');
      }).join(''),
      unit,
    }));
  });
}
