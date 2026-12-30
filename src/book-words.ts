export interface ReviewBook {
  bookId: string;
  title: string | null;
  author: string | null;
  workSlug: string | null;
  editionSlug: string | null;
  saved: number;
  due: number;
}

export interface BookWord {
  itemId: string;
  entry: string;
  meaning: string | null;
  context: string | null;
  chapter: number | null;
  sequence: number | null;
}

/** Several reader pieces can belong to one printed chapter. Keep the piece on each passage link. */
export function savedChapters(words: BookWord[]) {
  const groups = new Map<number | null, BookWord[]>();
  for (const word of words) {
    const group = groups.get(word.chapter);
    if (group) group.push(word);
    else groups.set(word.chapter, [word]);
  }
  return Array.from(groups, ([chapter, items]) => ({ chapter, items }));
}

/** The reader's vocabulary index skips the opening piece (0), but a save there is valid. */
export function savedSequence(anchor?: string) {
  const match = /^chapter-(\d+)$/.exec(anchor ?? '');
  return match ? Number(match[1]) : undefined;
}
