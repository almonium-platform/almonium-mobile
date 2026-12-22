import { msg } from './i18n';

/**
 * How an English text is spelled, as the processor counted it from the words the two spell
 * differently ("colour" and "color"). The web client reads the same three in
 * `sections/read/book.model.ts`.
 */
const LABELS: ReadonlyMap<string, string> = new Map([
  ['en-GB', msg('British spelling')],
  ['en-US', msg('American spelling')],
  ['mixed', msg('British and American spelling')],
]);

/**
 * The sentence that says it, to be shown through `t`. Null for a book that says nothing: another
 * language, too few telling words, not counted yet, or a label a newer server invented.
 */
export function spellingLabel(spelling: string | null | undefined): string | null {
  return (spelling && LABELS.get(spelling)) || null;
}
