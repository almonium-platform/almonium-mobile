import { describe, expect, it, vi } from 'vitest';

import type { DiscoverPronunciation } from './discover';
import { parseDiscoverLookup } from './discover';
import { leadsWithTranscription, sharedPronunciation, saidOnOneLine, transcriptionShown } from './said';

// the device's storage is the phone's; the hook that reads it is not what these test
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: vi.fn(), setItem: vi.fn() } }));

const said = (more: Partial<DiscoverPronunciation>): DiscoverPronunciation =>
  ({ variety: 'xx', ipa: null, clipUrl: null, clipStatus: null, senses: [1], ...more });

describe('how a sheet shows the way a word is said', () => {
  it('keeps boundaries, stress, sense, context and alternative readings distinct', () => {
    const uk = said({variety: 'en-GB', ipa: '/fə.ˈtɒɡ.ɹə.fi/', syllables: [
      {text: 'pho'}, {text: 'tog', stress: 'primary'}, {text: 'ra'}, {text: 'phy'},
    ]});
    const us = {...uk, variety: 'en-US'};
    expect(sharedPronunciation([uk, us])?.sound).toBe(uk);
    expect(sharedPronunciation([uk, {...us, ipa: '/fə.ˈtɑː.ɡɹə.fi/', syllables: [
      {text: 'pho'}, {text: 'to', stress: 'primary'}, {text: 'gra'}, {text: 'phy'},
    ]}])).toBeNull();
    expect(sharedPronunciation([uk, {...us, syllables: us.syllables?.map(s => ({text: s.text}))}])).toBeNull();
    expect(sharedPronunciation([uk, {...us, senses: [2]}])).toBeNull();
    expect(sharedPronunciation([uk, {...us, context: 'before vowels'}])).toBeNull();
    expect(sharedPronunciation([uk, {...us, form: 'photographies'}])).toBeNull();
    expect(sharedPronunciation([uk, uk, us])).toBeNull();
    expect(sharedPronunciation([uk, {...us, respelling: 'other'}], true)?.sound).toBeNull();
  });

  it('leads with the transcription where the language needs it or nothing says what it needs', () => {
    expect(leadsWithTranscription('transcription')).toBe(true);
    expect(leadsWithTranscription(undefined)).toBe(true);
    expect(leadsWithTranscription('stress')).toBe(false);
    expect(leadsWithTranscription('spelling')).toBe(false);
    expect(leadsWithTranscription('reading')).toBe(false);
  });

  it('writes a transcription between slashes, or in plain letters when the reader chose them and there are some', () => {
    expect(transcriptionShown(said({ ipa: 'bʊk' }), false)).toBe('/bʊk/');
    expect(transcriptionShown(said({ ipa: '/bʊk/', respelling: 'бук' }), false)).toBe('/bʊk/');
    expect(transcriptionShown(said({ ipa: '/bʊk/', respelling: 'бук' }), true)).toBe('бук');
    expect(transcriptionShown(said({ ipa: '/bʊk/' }), true)).toBe('/bʊk/');
    expect(transcriptionShown(said({}), true)).toBeNull();
  });

  describe('on a card with one line', () => {
    const book = said({ ipa: '/bʊk/', respelling: 'бук' });
    const hand = said({ ipa: '/ru.ˈkɑ/', reading: 'рука́', respelling: 'roo-KAH' });
    const house = said({ ipa: '/ˈka.sa/', respelling: 'KAH-sah' });

    it('shows the transcription of a language that needs one, in plain letters when the reader chose them', () => {
      expect(saidOnOneLine({ pronunciations: [book], pronunciationGuide: 'transcription' }, 'bʊk', false)).toBe('/bʊk/');
      expect(saidOnOneLine({ pronunciations: [book], pronunciationGuide: 'transcription' }, '/bʊk/', true)).toBe('бук');
      expect(saidOnOneLine({ pronunciations: [] }, '/bʊk/', false)).toBe('/bʊk/');
      expect(saidOnOneLine(null, null, false)).toBeNull();
    });

    it('shows the stressed spelling or the kana where the language leads with it', () => {
      expect(saidOnOneLine({ pronunciations: [hand], pronunciationGuide: 'stress' }, '/ru.ˈkɑ/', false)).toBe('рука́');
      expect(saidOnOneLine({ pronunciations: [hand], pronunciationGuide: 'stress' }, '/ru.ˈkɑ/', true)).toBe('рука́');
      expect(saidOnOneLine({ pronunciations: [said({ reading: 'たべる' })], pronunciationGuide: 'reading' }, null, false)).toBe('たべる');
    });

    it('shows nothing where the spelling says it, unless the reader chose plain letters', () => {
      expect(saidOnOneLine({ pronunciations: [house], pronunciationGuide: 'spelling' }, '/ˈka.sa/', false)).toBeNull();
      expect(saidOnOneLine({ pronunciations: [house], pronunciationGuide: 'spelling' }, '/ˈka.sa/', true)).toBe('KAH-sah');
    });

    it('reads the word, not one of its forms, and the reading the sense names', () => {
      const plural = said({ ipa: '/ˈru.kɪ/', reading: 'ру́ки', form: 'руки' });
      expect(saidOnOneLine({ pronunciations: [plural, hand], pronunciationGuide: 'stress' }, '/ru.ˈkɑ/', false)).toBe('рука́');
      const american = said({ ipa: '/ˈkʌlɚ/', respelling: 'КА-лер' });
      const british = said({ ipa: '/ˈkʌlə/', respelling: 'КА-ле' });
      expect(saidOnOneLine({ pronunciations: [american, british], pronunciationGuide: 'transcription' }, '/ˈkʌlə/', true)).toBe('КА-ле');
    });
  });

  it('omits partial syllables and keeps stress on the matching pronunciation', () => {
    const sheet = {entry: 'record', sourceContext: null, language: 'EN', translationLanguage: 'UK', provider: 'lexicon', frequency: null, senses: []};
    const voice = {variety: 'en-US', ipa: '/ˈɹɛk.ɚd/', context: null, clipUrl: null, clipStatus: null, segments: null, senses: [1]};
    const syllables = [{text: 'rec', stress: 'primary'}, {text: 'ord'}];
    const result = parseDiscoverLookup({...sheet, pronunciations: [
      {...voice, syllables}, {...voice, syllables: [syllables[0], {}]}, voice,
    ]});
    expect(result.pronunciations.map(p => p.syllables)).toEqual([syllables, undefined, undefined]);
  });

  it('reads what the language leads with and each respelling from the backend, and leaves out what it does not know', () => {
    const sheet = { entry: 'рука', language: 'UK', translationLanguage: 'EN', provider: 'lexicon', senses: [] };
    const reading = { variety: 'uk-UA', ipa: '/ru.ˈkɑ/', senses: [1] };
    const lookup = parseDiscoverLookup({ ...sheet, pronunciationGuide: 'stress', pronunciations: [{ ...reading, respelling: 'roo-KAH' }, reading] });
    expect(lookup.pronunciationGuide).toBe('stress');
    expect(lookup.pronunciations.map(each => each.respelling)).toEqual(['roo-KAH', undefined]);
    expect('pronunciationGuide' in parseDiscoverLookup(sheet)).toBe(false);
    expect('pronunciationGuide' in parseDiscoverLookup({ ...sheet, pronunciationGuide: 'gesture' })).toBe(false);
  });
});
