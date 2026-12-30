import type { ReaderChapter } from './reader-chapters';

export interface ChapterWord {
  senseId?: string;
  lemma: string;
  surface: string;
  context: string;
  blockId: string;
}

export interface ChapterVocabulary {
  chapterSequence: number;
  language: string;
  status: 'ready' | 'pending' | 'stale' | 'unavailable';
  words: ChapterWord[];
}

/** A manual selection can be a passage. A tap, including a marked expression, stays a dictionary lookup. */
export function readerPassage(text: string): string | null {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean || Array.from(clean).length > 2000) return null;
  return clean.length > 80 || clean.split(' ').length > 3 || /[.!?…。！？]["»”’)]?$/u.test(clean) ? clean : null;
}

export interface ReaderLookupSelection {
  wordStart?: number;
  surface?: string;
  senseId?: string;
  entry: string;
  context: string;
  language?: string;
  source?: { book: string; bookTitle: string; chapter: number; chapterTitle: string; block: string };
}

/** Moving native selection handles only offers actions. Even a tagged word waits for an explicit tap. */
export function readerHighlight(text: string, language: string, word?: ReaderLookupSelection) {
  if (!text || Array.from(text).length > 2000) return null;
  return {text, language, word: word?.senseId || !readerPassage(text) ? word : undefined};
}

export function vocabularySequence(chapter: ReaderChapter): number | undefined {
  const match = /^chapter-(\d+)$/.exec(chapter.anchor);
  const sequence = match ? Number(match[1]) : 0;
  return Number.isSafeInteger(sequence) && sequence > 0 ? sequence : undefined;
}

export function parseChapterVocabulary(value: unknown, sequence: number): ChapterVocabulary {
  if (!value || typeof value !== 'object') throw new Error('Invalid chapter vocabulary');
  const row = value as Record<string, unknown>;
  if (row.chapterSequence !== sequence || !Number.isSafeInteger(sequence) || sequence < 1
    || typeof row.language !== 'string' || !/^[a-z]{2,3}$/i.test(row.language)
    || !['ready', 'pending', 'stale', 'unavailable'].includes(String(row.status))
    || !Array.isArray(row.words)) throw new Error('Invalid chapter vocabulary');
  const words = row.status !== 'ready' ? [] : row.words.flatMap((value: unknown) => {
    if (!value || typeof value !== 'object') return [];
    const word = value as Record<string, unknown>;
    if (typeof word.lemma !== 'string' || !word.lemma.trim()
      || typeof word.surface !== 'string' || !word.surface.trim()
      || typeof word.context !== 'string' || !word.context.includes(word.surface)
      || typeof word.blockId !== 'string' || !word.blockId) return [];
    return [{ ...(typeof word.senseId === 'string' ? {senseId: word.senseId} : {}), lemma: word.lemma, surface: word.surface, context: word.context, blockId: word.blockId }];
  });
  return { chapterSequence: sequence, language: row.language.toUpperCase(), status: row.status as ChapterVocabulary['status'], words };
}

export function vocabularyLookup(word: ChapterWord, vocabulary: ChapterVocabulary,
  book: string, bookTitle: string, chapterTitle: string): ReaderLookupSelection {
  return { ...(word.senseId ? {senseId: word.senseId} : {}), entry: word.lemma, surface: word.surface, context: word.context, language: vocabulary.language.toUpperCase(),
    source: { book, bookTitle, chapter: vocabulary.chapterSequence, chapterTitle, block: word.blockId } };
}

export function passageSenseFirst<T extends {key?: string | null}>(senses: T[], senseId?: string): T[] {
  const matched = senseId && senses.find(sense => sense.key === senseId);
  if (!matched || matched === senses[0]) return senses;
  return [matched, ...senses.filter(sense => sense !== matched)];
}

export function readerLookupLanguage(selection: ReaderLookupSelection | null, bookLanguage: string) {
  return (selection?.language || bookLanguage).toUpperCase();
}

export function vocabularyState(data: ChapterVocabulary | undefined, paused: boolean, failed: boolean, loading: boolean) {
  if (paused) return 'offline';
  if (failed) return 'error';
  if (loading) return 'loading';
  if (!data || data.status !== 'ready') return 'unavailable';
  return data.words.length ? 'ready' : 'empty';
}

/** The excerpt around the observed form, for highlighting it: before, the surface, after. */
export function excerptParts(context: string, surface: string): [string, string, string] {
  const at = surface ? context.indexOf(surface) : -1;
  if (at < 0) return [context, '', ''];
  return [context.slice(0, at), surface, context.slice(at + surface.length)];
}

/** Lemmas already in review, matched without case: the "Saved" mark on a vocabulary row. */
export function savedLemmas(cards: { entry: string }[] | undefined) {
  return new Set((cards ?? []).map(card => card.entry.trim().toLocaleLowerCase()));
}

export function isSavedWord(word: ChapterWord, saved: Set<string>) {
  return saved.has(word.lemma.trim().toLocaleLowerCase());
}

/** The Words control is only for editions that can have a list; a private import hides it rather than disabling it. */
export function wordsAvailable(chapters: ReaderChapter[], editionSlug: string | undefined, current: ChapterVocabulary | undefined) {
  if (!editionSlug || !chapters.some(chapter => vocabularySequence(chapter))) return false;
  return current?.status !== 'unavailable';
}

/** WebView ranges use UTF-16. The API counts code points, including for an expanded abbreviation. */
export function selectedWordStart(context: string, entry: string, offset?: number): number | undefined {
  if (offset === undefined || !Number.isInteger(offset) || offset < 0 || offset >= context.length) return undefined;
  const index = context.lastIndexOf(entry, offset);
  if (index < 0 || index + entry.length <= offset) return undefined;
  return Array.from(context.slice(0, index)).length;
}
