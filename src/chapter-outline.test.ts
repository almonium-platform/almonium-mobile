import type { TFunction } from 'i18next';
import { describe, expect, it } from 'vitest';

import { chapterPlace, groupReaderChapters, placeTitle } from './chapter-outline';
import type { ChapterEnrichment, ChapterPart, ReaderChapter } from './reader-chapters';

const t = ((key: string, values?: Record<string, unknown>) => key.replace('{number}', String(values?.number))) as unknown as TFunction;
const heading = (sequence: number, title: string): ReaderChapter => ({ index: sequence, anchor: `chapter-${sequence}`, title });
const row = (sequence: number, part?: ChapterPart): ChapterEnrichment =>
  ({ sequence, title: '', analysisStatus: 'pending', cefrEstimate: null, descriptions: [], ...(part ? { part } : {}) });

describe('chapter outline', () => {
  const headings = [heading(0, 'AMOK.'), heading(1, 'Der Amokläufer'), heading(2, 'Chapter 3'), heading(3, 'Phantastische Nacht'), heading(4, 'Chapter 5')];

  it('puts parts under their chapter and names the place by both', () => {
    const groups = groupReaderChapters(headings, [
      row(0), row(1, { first: 1, number: 1, count: 2 }), row(2, { first: 1, number: 2, count: 2 }),
      row(3, { first: 3, number: 1, count: 2 }), row(4, { first: 3, number: 2, count: 2 }),
    ]);
    expect(groups.map(group => group.parts.map(part => part.index))).toEqual([[0], [1, 2], [3, 4]]);
    const title = (index: number) => placeTitle(chapterPlace(groups, chapter => chapter.index === index)!, t);
    expect([0, 1, 2, 4].map(title)).toEqual(['Amok', 'Der Amokläufer', 'Der Amokläufer · Part 2', 'Phantastische Nacht · Part 2']);
    expect(chapterPlace(groups, chapter => chapter.index === 9)).toBeUndefined();
  });

  it('keeps every heading a chapter while nothing is known of the parts', () => {
    expect(groupReaderChapters(headings).length).toBe(5);
  });
});
