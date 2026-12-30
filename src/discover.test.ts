import { passageTokens } from './discover';
import { describe, expect, it } from 'vitest';

import {
  clipUri,
  initialSenseIndex,
  missCopy,
  normalizedLookupEntry,
  orderedPronunciations,
  readingSelection,
  parseDiscoverLookup,
  parseWantedStatus,
  senseMeanings,
  tokenizeSentence,
  wantedLater,
  wantedNext,
  wantedObservation,
  wantedPauseMs,
  wantedPolls,
  WANTED_FAILED_PAUSE_MS,
  WANTED_POLL_LIMIT_MS,
  WANTED_REQUEST_TIMEOUT_MS,
  WANTED_UNHELD_PAUSE_MS,
  WANTED_WAIT_SECONDS,
  type DiscoverPronunciation,
} from './discover';

describe('discover text handling', () => {
  it('keeps words with apostrophes and dashes intact', () => {
    expect(tokenizeSentence("L'été d'aujourd’hui — très-bien.")).toEqual([
      "L'été",
      "d'aujourd’hui",
      'très-bien',
    ]);
  });

  it('removes punctuation around a lookup entry', () => {
    expect(normalizedLookupEntry('“verließ.”')).toBe('verließ');
  });
});

describe('parseDiscoverLookup', () => {
  it('keeps both parts of a separated contextual match', () => {
    const contextParts = [[4, 10], [19, 23]];
    expect(parseDiscoverLookup({entry: 'turn down', resolutionStatus: 'matched', contextParts}).contextParts).toEqual(contextParts);
  });

  const legacy = {
    entry: 'house',
    sourceContext: null,
    language: 'EN',
    translationLanguage: 'UK',
    provider: 'free-dictionary',
    frequency: { score: 6.1, band: 'common', provenance: 'subtlex' },
    senses: [{ index: 1, headword: 'house', partOfSpeech: 'noun', transcription: 'haʊs', translations: ['будинок'] }],
  };

  it('reads the words behind the senses and what a sense is said with', () => {
    const lookup = parseDiscoverLookup({
      ...legacy,
      senses: [{
        index: 1, headword: 'Kraft', partOfSpeech: 'NOUN', translations: [], definition: 'körperliche Stärke', lexeme: 1,
        labels: { formality: 'formal', style: ['official'], figurative: true }, regions: [{ variety: 'de-AT', extent: 'mainly' }],
        grammar: { countability: 'Mass' }, frames: ['Kraft für etw. haben'], collocations: ['mit aller Kraft'], antonyms: ['Schwäche'], antonymPartsOfSpeech: ['NOUN'],
      }],
      lexemes: [{
        index: 1, lemma: 'Kraft', partOfSpeech: 'NOUN', grammar: { gender: 'Fem' },
        forms: [{ form: 'Kräfte', features: { Number: 'Plur', Person: 3 }, senses: [1] }],
        relations: [{ type: 'derived_from', lemma: 'kräftig', partOfSpeech: 'ADJ' }],
      }],
    });
    const sense = lookup.senses[0];
    expect(sense.lexeme).toBe(1);
    expect(sense.labels).toMatchObject({ formality: 'formal', style: ['official'], figurative: true, rare: false, attitude: [] });
    expect(sense.regions).toEqual([{ variety: 'de-AT', extent: 'mainly' }]);
    expect(sense.antonymPartsOfSpeech).toEqual(['NOUN']);
    expect([sense.frames, sense.collocations, sense.antonyms]).toEqual([['Kraft für etw. haben'], ['mit aller Kraft'], ['Schwäche']]);
    expect(senseMeanings(sense)).toEqual(['körperliche Stärke']);
    expect(lookup.lexemes[0].forms).toEqual([
      { form: 'Kräfte', features: { Number: 'Plur', Person: '3' }, varieties: [], senses: [1], reading: null, note: null },
    ]);
    expect(lookup.lexemes[0].relations[0]).toEqual({ type: 'derived_from', lemma: 'kräftig', partOfSpeech: 'ADJ', senses: [], features: null });
  });

  it('reads how often a word is written one way, and nothing from a mark it has no words for', () => {
    const spelling = (more: Record<string, unknown>) => ({ text: 'x', ...more });
    const { spellings } = parseDiscoverLookup({
      ...legacy,
      lexemes: [{
        index: 1, lemma: 'sphynx', partOfSpeech: 'NOUN',
        spellings: [spelling({}), spelling({ frequency: 'mainly' }), spelling({ frequency: 'often' }), spelling({ frequency: 'always' }), spelling({ frequency: null })],
      }],
    }).lexemes[0];
    expect(spellings.map((each) => each.frequency)).toEqual([undefined, 'mainly', 'often', undefined, undefined]);
    expect(spellings[0]).toEqual({ text: 'x', varieties: [], preReform: false });
  });

  it('means its translations when a sense has them, and nothing when it has neither', () => {
    const lookup = parseDiscoverLookup(legacy);
    expect(senseMeanings(lookup.senses[0])).toEqual(['будинок']);
    expect(lookup.lexemes).toEqual([]);
    expect(lookup.senses[0].lexeme).toBeNull();
    expect(senseMeanings(parseDiscoverLookup({ senses: [{ index: 1 }] }).senses[0])).toEqual([]);
  });

  it('keeps a response without the lexicon fields working, with empty lists and nulls', () => {
    const lookup = parseDiscoverLookup(legacy);
    expect(lookup.entry).toBe('house');
    expect(lookup.provider).toBe('free-dictionary');
    expect(lookup.frequency).toEqual({ score: 6.1, band: 'common', provenance: 'subtlex' });
    expect(lookup.pronunciations).toEqual([]);
    expect(lookup.senses).toEqual([
      {
        index: 1,
        key: null,
        headword: 'house',
        partOfSpeech: 'noun',
        transcription: 'haʊs',
        translations: ['будинок'],
        definition: null,
        cefr: null,
        examples: [],
        lexeme: null,
        labels: { formality: null, attitude: [], time: null, style: [], normativity: null, domain: null, politeness: null, figurative: false, rare: false },
        regions: [],
        grammar: {},
        frames: [],
        collocations: [],
        antonyms: [],
        antonymPartsOfSpeech: [],
        standardAlternative: null,
      },
    ]);
  });

  it('reads pronunciations, definitions, levels and examples when the lexicon sends them', () => {
    const lookup = parseDiscoverLookup({
      ...legacy,
      provider: 'lexicon',
      pronunciations: [
        { variety: 'en-GB', ipa: 'haʊs', matchesContext: true, context: 'in careful speech', senses: [1], clipUrl: '/public/lexicon/clips/0f1e', clipStatus: 'verified' },
        { variety: 'en-US', ipa: 'haʊs', context: null, senses: [], clipUrl: '/public/lexicon/clips/9a2b', clipStatus: 'unverified' },
      ],
      senses: [
        {
          ...legacy.senses[0],
          definition: 'A building for people to live in.',
          cefr: 'A1',
          examples: [
            { text: 'They bought a house.', translation: 'Вони купили будинок.' },
            { text: 'The house is empty.', translation: null },
          ],
        },
      ],
    });
    expect(lookup.provider).toBe('lexicon');
    expect(lookup.pronunciations).toEqual([
      { variety: 'en-GB', ipa: 'haʊs', matchesContext: true, context: 'in careful speech', senses: [1], clipUrl: '/public/lexicon/clips/0f1e', clipStatus: 'verified' },
      { variety: 'en-US', ipa: 'haʊs', context: null, senses: [], clipUrl: '/public/lexicon/clips/9a2b', clipStatus: 'unverified' },
    ]);
    expect(lookup.senses[0].definition).toBe('A building for people to live in.');
    expect(lookup.senses[0].cefr).toBe('A1');
    expect(lookup.senses[0].examples).toEqual([
      { text: 'They bought a house.', translation: 'Вони купили будинок.' },
      { text: 'The house is empty.', translation: null },
    ]);
  });

  it('keeps a pronunciation whose clip is missing and drops a status it does not know', () => {
    const lookup = parseDiscoverLookup({
      ...legacy,
      pronunciations: [
        { variety: 'en-GB', ipa: 'haʊs', context: null, senses: [], clipUrl: null, clipStatus: null },
        { variety: 'en-US', ipa: null, clipUrl: '/public/lexicon/clips/9a2b', clipStatus: 'pending' },
        'not a pronunciation',
      ],
    });
    expect(lookup.pronunciations).toEqual([
      { variety: 'en-GB', ipa: 'haʊs', context: null, senses: [], clipUrl: null, clipStatus: null },
      { variety: 'en-US', ipa: null, context: null, senses: [], clipUrl: '/public/lexicon/clips/9a2b', clipStatus: null },
    ]);
  });

  it('drops an example without text and tolerates an empty body', () => {
    const lookup = parseDiscoverLookup({
      ...legacy,
      senses: [{ ...legacy.senses[0], examples: [{ text: '', translation: 'x' }, { translation: 'y' }] }],
    });
    expect(lookup.senses[0].examples).toEqual([]);
    expect(parseDiscoverLookup(undefined)).toEqual({
      entry: '',
      sourceContext: null,
      language: '',
      translationLanguage: '',
      provider: null,
      frequency: null,
      pronunciations: [],
      senses: [],
      lexemes: [],
      requestedLanguage: null,
      availableLanguages: [],
      scriptMismatch: false,
      miss: null,
      wanted: null,
    });
  });

  it('reads why a word has no entry and says it in words', () => {
    const misspelled = parseDiscoverLookup({
      ...legacy,
      senses: [],
      miss: { kind: 'SHORTENED_OR_MISSPELLED', word: null, suggestions: [{ headword: 'receive', pos: 'VERB' }, { pos: 'NOUN' }] },
    });
    expect(misspelled.miss).toEqual({ kind: 'SHORTENED_OR_MISSPELLED', word: null, suggestions: ['receive'] });
    expect(parseDiscoverLookup({ ...legacy, miss: { kind: 'SOMETHING_NEW' } }).miss?.kind).toBe('UNKNOWN');

    const t = (key: string, values: Record<string, string | number> = {}) =>
      key.replace(/\{(\w+)\}/g, (_match, name: string) => String(values[name]));
    expect(missCopy({ kind: 'NOT_WRITTEN', word: 'flânerie', suggestions: [] }, 'flâneries', 'French', t)).toEqual({
      title: '“flâneries” has no entry yet.',
      detail: 'It is a form of “flânerie”, a French word the dictionary hasn’t written yet.',
    });
    expect(missCopy({ kind: 'NOT_WRITTEN', word: 'Haus', suggestions: [] }, 'haus', 'German', t).detail).toBe(
      'It is a German word the dictionary hasn’t written yet.',
    );
    expect(missCopy({ kind: 'NAME', word: null, suggestions: [] }, 'Hamburg', 'German', t).title).toBe('“Hamburg” is a name.');
    expect(missCopy({ kind: 'UNKNOWN', word: null, suggestions: ['antenna'] }, 'antena', 'English', t)).toEqual({
      title: 'No English word “antena” that we know of.',
      detail: null,
    });
  });

  describe('a missing entry that is being written', () => {
    const t = (key: string, values: Record<string, string | number> = {}) =>
      key.replace(/\{(\w+)\}/g, (_match, name: string) => String(values[name]));
    const missing = { ...legacy, entry: 'flâneries', senses: [], miss: { kind: 'NOT_WRITTEN', word: 'flânerie', suggestions: [] } };
    const wanting = (state: string) => parseDiscoverLookup({ ...missing, wanted: { word: 'flânerie', state } });
    const today = {
      title: '“flâneries” has no entry yet.',
      detail: 'It is a form of “flânerie”, a French word the dictionary hasn’t written yet.',
    };
    const copy = (lookup: ReturnType<typeof parseDiscoverLookup>) =>
      missCopy(lookup.miss!, lookup.entry, 'French', t, lookup.wanted);

    it('reads where the writing stands, and nothing from a state it does not know', () => {
      expect(wanting('QUEUED').wanted).toEqual({ word: 'flânerie', state: 'QUEUED' });
      expect(parseDiscoverLookup({ ...missing, wanted: { state: 'WRITING' } }).wanted).toEqual({ word: null, state: 'WRITING' });
      expect(parseDiscoverLookup(missing).wanted).toBeNull();
      expect(parseDiscoverLookup({ ...missing, wanted: null }).wanted).toBeNull();
      expect(wanting('SOMETHING_NEW').wanted).toBeNull();
      expect(parseDiscoverLookup({ ...missing, wanted: 'QUEUED' }).wanted).toBeNull();
      // Only a word not written yet is ever wanted.
      expect(parseDiscoverLookup({ ...legacy, wanted: { word: 'house', state: 'QUEUED' } }).wanted).toBeNull();
      expect(
        parseDiscoverLookup({ ...missing, miss: { kind: 'NAME' }, wanted: { word: 'flânerie', state: 'QUEUED' } }).wanted,
      ).toBeNull();
    });

    it('says the entry is on its way, in line for later, or simply not there', () => {
      const writing = {
        title: 'We’re writing the entry for “flânerie” now.',
        detail: 'It usually takes a minute or two. It will appear here by itself.',
      };
      const generating = wantedNext(wanting('QUEUED'), {word: 'flânerie', state: 'WRITING', phase: 'GENERATING'});
      expect(copy(generating).title).toBe('Generating entry');
      expect(copy(wanting('QUEUED'))).toEqual(writing);
      expect(copy(wanting('WRITING'))).toEqual(writing);
      expect(copy(wanting('WRITTEN'))).toEqual(writing);
      expect(copy(parseDiscoverLookup({ ...missing, wanted: { state: 'QUEUED' } })).title).toBe(writing.title);
      expect(copy(wanting('LATER'))).toEqual({
        title: '“flâneries” has no entry yet.',
        detail: 'It is in line to be written; look it up again later.',
      });
      expect(copy(wanting('FAILED'))).toEqual(today);
      expect(copy(parseDiscoverLookup(missing))).toEqual(today);
      expect(missCopy(wanting('FAILED').miss!, 'flâneries', 'French', t)).toEqual(today);
    });

    it('says a shortened spelling a member asked for is being written, in place of calling it a misspelling', () => {
      const shortened = { ...legacy, entry: 'thx', senses: [], miss: { kind: 'SHORTENED_OR_MISSPELLED', word: 'thx', suggestions: [], generation: 'ON_DEMAND' } };
      const asked = (state: string) => parseDiscoverLookup({ ...shortened, wanted: { word: 'thx', state } });
      const says = (lookup: ReturnType<typeof parseDiscoverLookup>) => missCopy(lookup.miss!, lookup.entry, 'English', t, lookup.wanted);
      expect(says(parseDiscoverLookup(shortened))).toEqual({ title: '“thx” is an abbreviation or a misspelling.', detail: null });
      expect(says(asked('QUEUED'))).toEqual({
        title: 'We’re writing the entry for “thx” now.',
        detail: 'It usually takes a minute or two. It will appear here by itself.',
      });
      expect(wantedPolls(asked('WRITING'))).toBe(true);
      expect(says(asked('LATER'))).toEqual({
        title: '“thx” is an abbreviation or a misspelling.',
        detail: 'It is in line to be written; look it up again later.',
      });
      expect(says(wantedNext(asked('WRITING'), { word: 'thx', state: 'FAILED' }))).toEqual({
        title: '“thx” is an abbreviation or a misspelling.',
        detail: null,
      });
      const unknown = parseDiscoverLookup({
        ...legacy, entry: 'km/h', senses: [],
        miss: { kind: 'UNKNOWN', word: 'km/h', suggestions: [], generation: 'ON_DEMAND' },
        wanted: { word: 'km/h', state: 'QUEUED' },
      });
      expect(says(unknown).title).toBe('We’re writing the entry for “km/h” now.');
      expect(says({ ...unknown, wanted: { word: 'km/h', state: 'LATER' } })).toEqual({
        title: 'No English word “km/h” that we know of.',
        detail: 'It is in line to be written; look it up again later.',
      });
    });

    it('keeps waiting only while the entry is on its way', () => {
      expect(['QUEUED', 'WRITING', 'WRITTEN', 'LATER', 'FAILED'].map((state) => wantedPolls(wanting(state)))).toEqual([
        true,
        true,
        true,
        false,
        false,
      ]);
      expect(wantedPolls(parseDiscoverLookup(missing))).toBe(false);
      expect(wantedPolls(parseDiscoverLookup(legacy))).toBe(false);
      expect(wantedPolls(null)).toBe(false);

      expect(WANTED_POLL_LIMIT_MS).toBe(300_000);
    });

    it('asks again at once after a held request, and pauses after an unheld or a failed one', () => {
      expect(WANTED_WAIT_SECONDS).toBe(20);
      expect(WANTED_REQUEST_TIMEOUT_MS).toBeGreaterThan(WANTED_WAIT_SECONDS * 1_000);
      expect(WANTED_UNHELD_PAUSE_MS).toBe(2_000);
      expect(WANTED_FAILED_PAUSE_MS).toBe(3_000);

      // Held for its twenty seconds, or until the state changed: the next request follows straight away.
      expect(wantedPauseMs({ word: 'flânerie', state: 'QUEUED' }, 20_000)).toBe(0);
      expect(wantedPauseMs({ word: 'flânerie', state: 'WRITING' }, 2_000)).toBe(0);
      // Answered "still waiting" at once: an old server, or one holding all the readers it can.
      expect(wantedPauseMs({ word: 'flânerie', state: 'QUEUED' }, 40)).toBe(WANTED_UNHELD_PAUSE_MS);
      expect(wantedPauseMs({ word: 'flânerie', state: 'WRITING' }, 1_999)).toBe(WANTED_UNHELD_PAUSE_MS);
      // Any other state is answered at once by design and nothing waits on it.
      for (const state of ['WRITTEN', 'LATER', 'FAILED', 'NOT_WANTED'] as const) {
        expect(wantedPauseMs({ word: null, state }, 40)).toBe(0);
      }
      expect(wantedPauseMs(null, 40)).toBe(WANTED_FAILED_PAUSE_MS);
      expect(wantedPauseMs(null, 30_000)).toBe(WANTED_FAILED_PAUSE_MS);
    });

    it('reads how the writing stands, and "not wanted" from anything it does not know', () => {
      expect(parseWantedStatus({ word: 'flânerie', state: 'WRITING' })).toEqual({ word: 'flânerie', state: 'WRITING' });
      expect(parseWantedStatus({ word: null, state: 'NOT_WANTED' })).toEqual({ word: null, state: 'NOT_WANTED' });
      expect(parseWantedStatus({ word: 'flânerie', state: 'SOMETHING_NEW' })).toEqual({ word: 'flânerie', state: 'NOT_WANTED' });
      expect(parseWantedStatus({})).toEqual({ word: null, state: 'NOT_WANTED' });
      expect(parseWantedStatus(undefined)).toEqual({ word: null, state: 'NOT_WANTED' });
      expect(parseWantedStatus('QUEUED')).toEqual({ word: null, state: 'NOT_WANTED' });
    });

    it('moves the sheet on by how the writing stands', () => {
      const queued = wanting('QUEUED');
      const writing = wantedNext(queued, { word: 'flânerie', state: 'WRITING' });
      expect(writing).toEqual({ ...queued, wanted: { word: 'flânerie', state: 'WRITING' } });
      expect(wantedPolls(writing)).toBe(true);
      // Published: the word is looked up again at once.
      const written = wantedNext(queued, { word: null, state: 'WRITTEN' });
      expect(written.wanted).toEqual({ word: 'flânerie', state: 'WRITTEN' });
      expect(wantedPolls(written)).toBe(true);

      const later = wantedNext(queued, { word: 'flânerie', state: 'LATER' });
      expect(wantedPolls(later)).toBe(false);
      expect(copy(later).detail).toBe('It is in line to be written; look it up again later.');

      for (const state of ['FAILED', 'NOT_WANTED'] as const) {
        const stopped = wantedNext(queued, { word: 'flânerie', state });
        expect(stopped.wanted).toBeNull();
        expect(copy(stopped)).toEqual(today);
      }
      expect(copy(wantedNext(queued, parseWantedStatus({ state: 'SOMETHING_NEW' })))).toEqual(today);

      // A sheet that is no longer waiting is left as it is.
      const found = parseDiscoverLookup(legacy);
      expect(wantedNext(found, { word: 'house', state: 'QUEUED' })).toBe(found);
      expect(wantedNext(later, { word: 'flânerie', state: 'WRITING' })).toBe(later);
    });

    it('reads as in line for later once the wait has run out', () => {
      const later = wantedLater(wanting('WRITING'));
      expect(later.wanted).toEqual({ word: 'flânerie', state: 'LATER' });
      expect(wantedPolls(later)).toBe(false);
      expect(wantedLater(parseDiscoverLookup(missing)).wanted).toBeNull();
    });

    it('uses a draft revision for the next wait and drops drafts when writing ends', () => {
      const draft = { revision: 'claim.1', senses: [{ definition: 'Une promenade.', example: 'Une flânerie en ville.' }] };
      const status = parseWantedStatus({ word: 'flânerie', state: 'WRITING', phase: 'GENERATING', draft });
      const lookup = wantedNext(wanting('QUEUED'), status);
      expect(lookup.wanted?.draft).toEqual(draft);
      expect(wantedObservation(lookup.wanted)).toBe('GENERATING/claim.1');
      expect(wantedLater(lookup).wanted?.draft).toBeUndefined();
      expect(parseWantedStatus({ state: 'WRITTEN', draft }).draft).toBeUndefined();
    });

    it('retains a definition prefix before the example is available', () => {
      const draft = { revision: 'claim.1', senses: [{ definition: 'Une pro', example: '' }] };
      expect(parseWantedStatus({ word: 'flânerie', state: 'WRITING', phase: 'GENERATING', draft }).draft).toEqual(draft);
    });
  });

  it('reads cross-language redirect and script-mismatch hints when present', () => {
    const redirected = parseDiscoverLookup({
      ...legacy,
      language: 'EN',
      requestedLanguage: 'FR',
      availableLanguages: ['DE'],
      scriptMismatch: false,
    });
    expect(redirected.requestedLanguage).toBe('FR');
    expect(redirected.availableLanguages).toEqual(['DE']);
    expect(redirected.scriptMismatch).toBe(false);

    const mismatch = parseDiscoverLookup({
      ...legacy,
      senses: [],
      scriptMismatch: true,
    });
    expect(mismatch.scriptMismatch).toBe(true);
  });
});

describe('pronunciation order and clip address', () => {
  const british: DiscoverPronunciation = { variety: 'en-GB', ipa: 'haʊs', clipUrl: '/public/lexicon/clips/1', clipStatus: 'verified' };
  const american: DiscoverPronunciation = { variety: 'en-US', ipa: 'haʊs', clipUrl: null, clipStatus: null };

  it('puts the learner’s own variety first and otherwise keeps the dictionary order', () => {
    expect(orderedPronunciations([british, american], 'en-us')).toEqual([american, british]);
    expect(orderedPronunciations([british, american], 'en-GB')).toEqual([british, american]);
    expect(orderedPronunciations([british, american], undefined)).toEqual([british, american]);
    expect(orderedPronunciations([british, american], 'en-AU')).toEqual([british, american]);
  });

  it('prepends the API base to a relative clip path and leaves an absolute one alone', () => {
    expect(clipUri('https://api.example.test/v1', '/public/lexicon/clips/1')).toBe(
      'https://api.example.test/v1/public/lexicon/clips/1',
    );
    expect(clipUri('https://api.example.test/v1', 'public/lexicon/clips/1')).toBe(
      'https://api.example.test/v1/public/lexicon/clips/1',
    );
    expect(clipUri('https://api.example.test/v1', 'https://cdn.example.test/clip.mp3')).toBe(
      'https://cdn.example.test/clip.mp3',
    );
  });
});

it('keeps the inflection on a single resolved tap', () => {
  const tokens = passageTokens({status:'completed', sentences:[{text:'des œufs', units:[
    {headword:'œuf', status:'matched', senseId:'chosen', parts:[[4,8]]},
  ]}]});
  expect(tokens[0].word).toBe('œufs');
});

it('maps separated parts to one contextual dictionary sense', () => {
  const tokens = passageTokens({status:'completed', sentences:[{text:'🙂 Turn it down.', units:[
    {headword:'turn down', status:'matched', senseId:'chosen', parts:[[2,6],[10,14]]},
  ]}]});
  expect(tokens).toMatchObject([{label:'Turn … down', word:'turn down', senseId:'chosen', context:'🙂 Turn it down.'}]);
});

it('keeps written pronunciation, relation explanations and the structure of a phrase and its slots', () => {
  const lookup = parseDiscoverLookup({
    entry: 'turn down', language: 'EN', translationLanguage: 'UK', provider: 'lexicon', sourceContext: null, frequency: null,
    pronunciations: [{variety: 'ja-JP', ipa: null, senses: [1], clipUrl: null, clipStatus: null,
      details: {reading: 'はし', notation: 'kana', accent: 0, note: 'older'}}],
    lexemes: [{index: 1, lemma: 'turn down', partOfSpeech: 'VERB', kind: 'multiword', separable: true,
      components: [{text: 'turn', inflects: 'head'}, {text: 'down', inflects: 'fixed'}],
      relations: [{lemma: 'turn off', type: 'confusable', why: 'different particle'},
        {lemma: 'turn', type: 'form_of', partOfSpeech: 'VERB', features: {Number: 'Plur', Person: 3}}]}],
    senses: [{index: 1, headword: 'turn down', partOfSpeech: 'VERB', transcription: null, translations: [],
      spellings: ['turn down'], cues: [{text: 'An invitation'}], glosses: [{text: 'refuse', exact: false}, {text: 'decline'}, {text: 'reject', when: 'an offer'}], noWord: 'said with the dative',
      patterns: [{frame: 'turn sth down', parts: [{head: 'turn'}, {slot: ['thing']}, {word: 'down'}]}]}],
  });
  expect(lookup.pronunciations[0].reading).toBe('はし');
  expect(lookup.pronunciations[0].qualifier).toContain('0 (no drop)');
  expect(lookup.lexemes[0].relations[0].why).toBe('different particle');
  expect(lookup.lexemes[0].relations.map((relation) => relation.features)).toEqual([null, {Number: 'Plur', Person: '3'}]);
  expect(lookup.lexemes[0].structure).toEqual(['multiword expression · separable', 'turn (inflects) + down (fixed)']);
  expect(lookup.senses[0].patterns?.['turn sth down']).toBe('turn [something] down');
  // a translation that says when it is the one to use says so under the sense; one with nothing to add is not repeated
  expect(lookup.senses[0].glossNotes).toEqual(['no word · said with the dative', 'refuse · approximate', 'reject · an offer']);
  expect(lookup.senses[0].hints).toEqual(['An invitation']);
});

describe('readings for the selected meaning', () => {
  const senses = [{ index: 4 }, { index: 1 }];
  const fish: DiscoverPronunciation = { ipa: '/bæs/', variety: 'en-US', senses: [4], clipUrl: null, clipStatus: null };
  const music = { ...fish, ipa: '/beɪs/', senses: [1] };

  it('follows the stable number of a saved sense, even when it is listed first', () => {
    const readings = [music, fish];
    expect(readingSelection(readings, senses, 4)).toEqual({ applicable: [fish], highlighted: [fish] });
    expect(readingSelection(readings, senses, 1).highlighted).toEqual([music]);
    expect(readingSelection(readings, senses, 7).highlighted).toEqual([]);
  });

  it('keeps shared or unscoped readings neutral, including alternative accents', () => {
    const shared = [{ ...fish, senses: [1, 4] }, { ...music, senses: [] }, { ...fish, senses: undefined }];
    expect(readingSelection(shared, senses, 4)).toEqual({ applicable: shared, highlighted: [] });
    expect(readingSelection([fish], [senses[0]], 4).highlighted).toEqual([]);
  });

  it('respects context for its own meaning and clears it on another meaning', () => {
    const form = { ...fish, form: 'basses', matchesContext: true };
    const readings = [fish, music, form];
    expect(readingSelection(readings, senses, 4).highlighted).toEqual([form]);
    expect(readingSelection(readings, senses, 1).highlighted).toEqual([music]);
    expect(readingSelection([form], [senses[0]], 4).highlighted).toEqual([form]);
  });
});

it('waits for a contextual choice unless a sense is known or unique', () => {
  const entry = parseDiscoverLookup({entry: 'bank', language: 'EN', senses: [
    {index: 1, key: 'a', headword: 'bank', translations: ['lender']},
    {index: 2, key: 'b', headword: 'bank', translations: ['shore']},
  ]});
  const text = 'On the bank.';
  expect(initialSenseIndex(entry, text)).toBe(-1);
  expect(initialSenseIndex(entry, text, 'retired')).toBe(-1);
  expect(initialSenseIndex(entry, text, 'b')).toBe(1);
  expect(initialSenseIndex({...entry, resolutionStatus: 'matched'}, text)).toBe(0);
  const single = {...entry, senses: entry.senses.slice(0, 1)};
  expect(initialSenseIndex(single, text)).toBe(0);
  expect(initialSenseIndex({...single, resolutionStatus: 'unmatched'}, text)).toBe(-1);
  expect(initialSenseIndex(entry)).toBe(0);
});
