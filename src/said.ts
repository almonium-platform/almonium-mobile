import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import type { DiscoverLookup, DiscoverPronunciation, PronunciationGuide } from './discover';

/**
 * How a sheet shows the way a word is said. Two things decide it. What the language needs, which the dictionary
 * names (`DiscoverLookup.pronunciationGuide`): English needs the transcription, Ukrainian only the stress mark,
 * Spanish nothing beyond its spelling, Japanese its kana. And whether this reader asked for transcriptions in plain
 * letters (shih-BOO-kuh), which is remembered on the device.
 */

/** Whether the transcription stands on the sheet unasked: where the language needs it, or nothing says what it needs. */
export function leadsWithTranscription(guide: PronunciationGuide | null | undefined): boolean {
  return guide == null || guide === 'transcription';
}

const bare = (transcription: string) => transcription.replace(/^[/[]|[/\]]$/g, '');

/** A transcription between its slashes, or its respelling when the reader chose plain letters and there is one. */
export function transcriptionShown(said: Pick<DiscoverPronunciation, 'ipa' | 'respelling'>, plainLetters: boolean): string | null {
  if (plainLetters && said.respelling) return said.respelling;
  return said.ipa ? `/${bare(said.ipa)}/` : null;
}

/** Use only the reading heard for this sense, including when two meanings stress different syllables. */
export function syllablesFor(
  readings: DiscoverPronunciation[] | undefined, transcription: string | null | undefined,
) {
  if (!transcription) return undefined;
  return readings?.find(r => !r.form && r.ipa && bare(r.ipa) === bare(transcription))?.syllables;
}

/**
 * The one line a compact card has for how the word is said: the stressed spelling or the kana where the language
 * leads with that, nothing where its spelling says it, and otherwise the transcription, in plain letters when the
 * reader chose them. `transcription` is the sense's own, with or without its slashes.
 */
export function saidOnOneLine(
  lookup: Pick<DiscoverLookup, 'pronunciations' | 'pronunciationGuide'> | null | undefined,
  transcription: string | null | undefined,
  plainLetters: boolean,
): string | null {
  const own = (lookup?.pronunciations ?? []).filter(each => !each.form);
  const said = (transcription ? own.find(each => each.ipa && bare(each.ipa) === bare(transcription)) : undefined) ?? own[0];
  const guide = lookup?.pronunciationGuide;
  if ((guide === 'stress' || guide === 'reading') && said?.reading) return said.reading;
  if (plainLetters && said?.respelling) return said.respelling;
  if (guide === 'spelling' || !transcription) return null;
  return `/${bare(transcription)}/`;
}

const plainLettersKey = 'almonium:plain-letters';

/** The reader's choice of plain letters over phonetic symbols, kept on the device; false until it is read. */
export function usePlainLetters(): [boolean, () => void] {
  const [chosen, setChosen] = useState(false);
  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(plainLettersKey)
      .then(stored => { if (live && stored === 'true') setChosen(true); })
      .catch(() => undefined);
    return () => { live = false; };
  }, []);
  const toggle = useCallback(() => {
    setChosen(current => {
      // Storage that refuses the write leaves the choice in force for this screen only.
      AsyncStorage.setItem(plainLettersKey, String(!current)).catch(() => undefined);
      return !current;
    });
  }, []);
  return [chosen, toggle];
}

function sameGuide(a: DiscoverPronunciation, b: DiscoverPronunciation) {
  if (!a.syllables || !b.syllables) return a.syllables === b.syllables;
  const other = b.syllables;
  return a.syllables.length === other.length && a.syllables.every((part, i) =>
    part.text === other[i].text && part.stress === other[i].stress);
}

/** Text common to all accents of one reading. Leave playback and verification on each original voice. */
export function sharedPronunciation(readings: DiscoverPronunciation[], plainLetters = false) {
  const first = readings[0];
  if (readings.length < 2 || new Set(readings.map(r => r.variety)).size !== readings.length) return null;
  const senses = first.senses ?? [];
  if (!readings.every(r => r.variety && r.form === first.form && r.context === first.context &&
    r.matchesContext === first.matchesContext && r.qualifier === first.qualifier && r.spelling === first.spelling &&
    r.reading === first.reading && (r.senses?.length ?? 0) === senses.length && senses.every(n => r.senses?.includes(n)) &&
    sameGuide(r, first))) return null;
  const sound = first.ipa && readings.every(r => r.ipa === first.ipa && (!plainLetters || r.respelling === first.respelling))
    ? first : null;
  return first.syllables || sound ? {syllables: first.syllables, sound} : null;
}

/** Keep the preferred accent first. Bring matching readings together only within the same meanings. */
export function readingGroups(readings: DiscoverPronunciation[], plainLetters: boolean) {
  const bySense = new Map<string, DiscoverPronunciation[]>();
  for (const reading of readings) {
    const key = JSON.stringify([reading.senses, reading.form, reading.context, reading.matchesContext]);
    const group = bySense.get(key) ?? [];
    group.push(reading);
    bySense.set(key, group);
  }
  const shared = new Map<DiscoverPronunciation, { accents: DiscoverPronunciation[]; common: ReturnType<typeof sharedPronunciation> }>();
  for (const accents of bySense.values()) {
    const common = sharedPronunciation(accents, plainLetters);
    if (common) for (const accent of accents) shared.set(accent, { accents, common });
  }
  return readings.flatMap(item => {
    const group = shared.get(item);
    if (!group) return [{ accents: [item], common: null }];
    return group.accents[0] === item ? [group] : [];
  });
}
