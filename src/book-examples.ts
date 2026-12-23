import type { Translate } from './i18n';
import { passageOf } from './reader-passage';

/**
 * Sentences from the library's books under the dictionary senses they show
 * (`GET /public/discover/examples/{LANG}?entry=`). Mirrors `book-examples.ts` in the web client.
 */
const EDITION_TYPES = ['original', 'adaptation', 'machine_translation', 'human_translation'] as const;
export type BookEditionType = (typeof EDITION_TYPES)[number];

/** The edition a book sentence was taken from. */
export interface BookExampleSource {
  editionSlug: string;
  title: string;
  author: string | null;
  cefrLevel: string | null;
  editionType: BookEditionType;
}

/** One sentence of a book in the library that uses the looked-up word in one of its meanings. */
export interface BookExample {
  text: string;
  /** Where the word stands in `text`, counted in Unicode code points; the end is exclusive. */
  wordStart: number;
  wordEnd: number;
  /** The chapter that holds the sentence: the `chapter-N` anchor of its heading in the reader. */
  chapterSequence: number;
  book: BookExampleSource;
}

/** The book sentences of one sense, by the sense's `key` in the lookup. */
export interface SenseBookExamples {
  senseKey: string;
  examples: BookExample[];
}

const text = (value: unknown) => (typeof value === 'string' && value ? value : null);
const count = (value: unknown) => (Number.isInteger(value) && (value as number) >= 0 ? (value as number) : null);

/**
 * The answer as the sheet uses it. A sense with no sentence is left out, and so is a sentence that is malformed
 * or from a kind of edition this build has no words for: it could not say whose text the sentence is. A plain
 * list rather than a Map, because the query cache is kept on the device as JSON.
 */
export function parseBookExamples(value: unknown): SenseBookExamples[] {
  const senses = value && typeof value === 'object' ? (value as Record<string, unknown>).senses : null;
  if (!Array.isArray(senses)) return [];
  return senses.flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return [];
    const sense = item as Record<string, unknown>;
    const senseKey = text(sense.senseKey);
    const examples = Array.isArray(sense.examples) ? sense.examples.flatMap(parseBookExample) : [];
    return senseKey && examples.length ? [{ senseKey, examples }] : [];
  });
}

function parseBookExample(value: unknown): BookExample[] {
  if (!value || typeof value !== 'object') return [];
  const example = value as Record<string, unknown>;
  const book = example.book && typeof example.book === 'object' ? (example.book as Record<string, unknown>) : {};
  const sentence = text(example.text);
  const wordStart = count(example.wordStart);
  const wordEnd = count(example.wordEnd);
  const chapterSequence = count(example.chapterSequence);
  const editionSlug = text(book.editionSlug);
  const title = text(book.title);
  const editionType = EDITION_TYPES.find((type) => type === book.editionType);
  if (!sentence || wordStart === null || wordEnd === null || chapterSequence === null || !editionSlug || !title || !editionType) return [];
  return [{
    text: sentence, wordStart, wordEnd, chapterSequence,
    book: { editionSlug, title, author: text(book.author), cefrLevel: text(book.cefrLevel), editionType },
  }];
}

export function bookExamplesFor(answer: SenseBookExamples[] | undefined, senseKey: string | null | undefined): BookExample[] {
  return (senseKey && answer?.find((sense) => sense.senseKey === senseKey)?.examples) || [];
}

/**
 * The sentence split around its word. The server counts the word's place in code points and a JavaScript string
 * counts UTF-16 units, so the sentence is cut by code points: a letter outside the basic plane before the word
 * would otherwise move the emphasis one letter to the left.
 */
export function bookExampleParts(example: BookExample) {
  const points = Array.from(example.text);
  const start = Math.max(0, Math.min(points.length, example.wordStart));
  const end = Math.max(start, Math.min(points.length, example.wordEnd));
  return { before: points.slice(0, start).join(''), word: points.slice(start, end).join(''), after: points.slice(end).join('') };
}

/**
 * The line under a book sentence: the title, then whose text it is. Only an original names its author, because
 * only there are the words the author's; a level and a translation are our text and say so.
 */
export function bookSourceLine(book: BookExampleSource, t: Translate): string {
  switch (book.editionType) {
    case 'original':
      return book.author ? t('{title} · {author}', { title: book.title, author: book.author }) : book.title;
    case 'adaptation':
      return book.cefrLevel
        ? t('{title} · {level} version', { title: book.title, level: book.cefrLevel })
        : t('{title} · adapted version', { title: book.title });
    case 'machine_translation':
    case 'human_translation':
      return t('{title} · translation', { title: book.title });
  }
}

/**
 * How the reader is opened at a book sentence: the edition by its id and slug, the chapter, and the sentence to
 * put in view. `book` is the edition's public page, which gives the id the reader is addressed by.
 */
export function bookExampleReaderParams(example: BookExample, book: { id: string; language: string; title: string }) {
  return {
    bookId: String(book.id),
    language: book.language,
    title: book.title,
    slug: example.book.editionSlug,
    chapter: String(example.chapterSequence),
    passage: passageOf(example.text),
  };
}
