/**
 * The words that sell a library book to someone who has never heard of it: `hook`, one line on
 * every book row, and `whyRead`, a short paragraph on the book's own page, both in the interface
 * language. A book with no pitch yet, a reader's own upload, a shelf cached before the server
 * sent them and a server that does not send them at all read the same way: nothing to show.
 */
export interface BookPitch {
  hook: string | null;
  whyRead: string | null;
}

/** The text to show, or null: a missing key, null, blank or anything that is not text is no line. */
function line(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** The one line under a book's title in a list, or null when the row should look as it always did. */
export function bookHook(book: unknown): string | null {
  return book && typeof book === 'object' ? line((book as Record<string, unknown>).hook) : null;
}

/** What the book page says under the title, or null when the book has neither a line nor a paragraph. */
export function bookPitch(book: unknown): BookPitch | null {
  const hook = bookHook(book);
  const whyRead = book && typeof book === 'object' ? line((book as Record<string, unknown>).whyRead) : null;
  return hook || whyRead ? { hook, whyRead } : null;
}
