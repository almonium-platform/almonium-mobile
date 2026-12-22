import type { VocabularyProfile } from './types';

/**
 * The share of the text every figure stands for: enough to follow a story and tap the words that
 * are left. One share for every book, so two figures can always be compared.
 */
export const KNOWN_PERCENT = 95;

/**
 * Past this the word lists are too thin to tell one figure from another (an old spelling is enough
 * to double it), so a text that asks for more is told as "30,000+".
 */
const LARGEST_FIGURE = 30_000;

/** The languages people learn here. A text in any other one is read as a translation, and nobody needs its words. */
const LEARNED_LANGUAGES: ReadonlySet<string> = new Set(['DE', 'EN', 'ES', 'FR', 'IT', 'PT']);

export interface VocabularyRow<T> {
  edition: T;
  words: number;
  /** The text asks for more words than `words`, which is then the most the comparison says. */
  beyond: boolean;
  /** The row's figure against the largest of the group, from 0 to 1. */
  share: number;
}

/**
 * The counted editions of one language side by side, the one that asks for the most words first.
 * Null when none is counted. The web client has the same rule in
 * `sections/read/vocabulary-profile.ts`.
 */
export function compareVocabulary<T extends { language: string; vocabulary?: VocabularyProfile | null }>(editions: readonly T[]): VocabularyRow<T>[] | null {
  const counted = editions
    .filter((edition) => edition.vocabulary && LEARNED_LANGUAGES.has(edition.language))
    // no figure at all means too many of its words are on no list, which is more than any figure
    .map((edition) => ({ edition, figure: edition.vocabulary!.wordsFor95 ?? Number.MAX_SAFE_INTEGER }))
    .sort((a, b) => b.figure - a.figure);
  if (counted.length === 0) return null;
  const told = (figure: number) => roundWords(Math.min(figure, LARGEST_FIGURE));
  return counted.map(({ edition, figure }) => ({
    edition,
    words: told(figure),
    beyond: figure > LARGEST_FIGURE,
    share: told(figure) / told(counted[0].figure),
  }));
}

/** An estimate says so: to the hundred, never to the word. */
export function roundWords(words: number): number {
  return Math.max(100, Math.round(words / 100) * 100);
}
