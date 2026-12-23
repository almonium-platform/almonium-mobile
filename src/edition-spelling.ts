import { msg } from './i18n';

/**
 * How an English text is spelled, as the processor counted it from the words the two spell
 * differently ("colour" and "color"). The web client reads the same three in
 * `sections/read/book.model.ts`. A German text says `de-1996` or `de-1901`; German has one
 * spelling today, so there is no label for it. A Portuguese text says which Portuguese it is in,
 * Brazilian or European: what its author wrote, or what our own text reads as.
 */
const LABELS: ReadonlyMap<string, string> = new Map([
  ['en-GB', msg('British spelling')],
  ['en-US', msg('American spelling')],
  ['mixed', msg('British and American spelling')],
  ['pt-BR', msg('Brazilian Portuguese')],
  ['pt-PT', msg('European Portuguese')],
]);

/**
 * The sentence that says it, to be shown through `t`. Null for a book that says nothing: another
 * language, too few telling words, not counted yet, or a label a newer server invented.
 */
export function spellingLabel(spelling: string | null | undefined): string | null {
  return (spelling && LABELS.get(spelling)) || null;
}

const UPDATED: ReadonlyMap<string, string> = new Map([
  ['en-GB', msg('Spelling updated to modern British. No words were changed.')],
  ['en-US', msg('Spelling updated to modern American. No words were changed.')],
  ['de-1996', msg("Spelling updated to today's German. No words were changed.")],
]);

/**
 * One line for an original whose spelling we changed (a British printing of an American novel put
 * back into American, a German book printed before 1996 put into today's spelling): the reader is
 * told that the letters are not the printing's. Null for every
 * other book, and for one that does not say which spelling it now has.
 */
export function spellingNote(spelling: string | null | undefined, updated: boolean | null | undefined): string | null {
  return (updated === true && spelling && UPDATED.get(spelling)) || null;
}
