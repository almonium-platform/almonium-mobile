import type { TFunction } from 'i18next';

import { displayChapterTitle, type ChapterEnrichment, type ChapterPart, type ReaderChapter } from './reader-chapters';

/** A chapter as the author wrote it, and the parts it is read in: one, unless the Studio cut it by size. */
export interface ChapterGroup<T> {
  /** 1-based, counting the author's chapters and never the parts. */
  number: number;
  parts: T[];
}

export interface ChapterPlace<T> {
  group: ChapterGroup<T>;
  /** 1-based. */
  part: number;
}

/** Puts the parts of a cut chapter back under it; `partOf` says which part a row is, if it is only one. */
export function groupChapters<T>(chapters: readonly T[], partOf: (chapter: T) => ChapterPart | undefined): ChapterGroup<T>[] {
  const groups: ChapterGroup<T>[] = [];
  for (const chapter of chapters) {
    const last = groups[groups.length - 1];
    const part = partOf(chapter);
    if (last && part && part.number > 1 && partOf(last.parts[0])?.first === part.first) last.parts.push(chapter);
    else groups.push({ number: groups.length + 1, parts: [chapter] });
  }
  return groups;
}

/** The headings found in the text, grouped by what the published chapters say of them. */
export function groupReaderChapters(chapters: readonly ReaderChapter[], data: readonly ChapterEnrichment[] = []) {
  const parts = new Map(data.map(row => [`chapter-${row.sequence}`, row.part]));
  return groupChapters(chapters, chapter => parts.get(chapter.anchor));
}

export function chapterPlace<T>(groups: readonly ChapterGroup<T>[], isIt: (chapter: T) => boolean): ChapterPlace<T> | undefined {
  for (const group of groups) {
    const index = group.parts.findIndex(isIt);
    if (index >= 0) return { group, part: index + 1 };
  }
  return undefined;
}

export function groupTitle(group: ChapterGroup<{ title: string }>, t: TFunction): string {
  return displayChapterTitle(group.parts[0].title) || t('Untitled chapter');
}

/** "Der Amokläufer" where the chapter starts, "Der Amokläufer · Part 3" further in. */
export function placeTitle(place: ChapterPlace<{ title: string }>, t: TFunction): string {
  const title = groupTitle(place.group, t);
  return place.part > 1 ? `${title} · ${t('Part {number}', { number: place.part })}` : title;
}
