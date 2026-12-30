// Android reads the entire persisted query cache through a single SQLite CursorWindow.
// Even one bilingual book can exceed it. Keep the HTML in memory and persist progress separately.
const bookTexts = new Set(['book-words', 'book-text', 'public-book-text', 'book-parallel', 'book-parallel-edition']);

export function shouldDehydrateQuery(query: { queryKey: readonly unknown[]; state: { status: string } }) {
  return query.state.status === 'success' && query.queryKey[0] !== 'daily-read' && !bookTexts.has(String(query.queryKey[0]));
}
