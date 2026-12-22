import type { VocabularyProfile } from './types';

/** Past this a figure stops meaning anything to a learner, and the group is told at 95% instead. */
const LARGEST_USEFUL_FIGURE = 30_000;

export interface VocabularyComparison<T> {
  /** The share of the text the figures stand for. */
  percent: 95 | 98;
  /** The edition that asks for the most words first; `share` is the row's figure against the largest of the group, from 0 to 1. */
  rows: { edition: T; words: number; share: number }[];
}

/**
 * The counted editions side by side, all at one share: 98%, where reading is comfortable, unless
 * one of them asks for more words there than anybody would set out to learn. Pass editions of one
 * language only. Null when nothing useful can be said. The web client has the same rule in
 * `sections/read/vocabulary-profile.ts`.
 */
export function compareVocabulary<T extends { vocabulary?: VocabularyProfile | null }>(editions: readonly T[]): VocabularyComparison<T> | null {
  const counted = editions.filter((edition) => edition.vocabulary);
  if (counted.length === 0) return null;
  for (const percent of [98, 95] as const) {
    const figures = counted.map((edition) => (percent === 98 ? edition.vocabulary!.wordsFor98 : edition.vocabulary!.wordsFor95));
    if (figures.some((figure) => figure === null || figure > LARGEST_USEFUL_FIGURE)) continue;
    const words = figures.map((figure) => roundWords(figure!));
    const most = Math.max(...words);
    const rows = counted.map((edition, index) => ({ edition, words: words[index], share: words[index] / most }));
    return { percent, rows: rows.sort((a, b) => b.words - a.words) };
  }
  return null;
}

/** An estimate says so: to the hundred, never to the word. */
export function roundWords(words: number): number {
  return Math.max(100, Math.round(words / 100) * 100);
}
