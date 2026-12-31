import { describe, expect, it } from 'vitest';
import {
  chapterEndScript, chapterEnrichment, chapterHeaderScript, chapterJumpScript, chapterLevelRange, chapterNumber, displayChapterTitle,
  parseChapterEnrichments, parseReaderChapters, positionScript, storyStart,
} from './reader-chapters';

describe('reader chapter navigation', () => {
  it('tolerates absent or malformed optional enrichment', () => {
    expect(parseChapterEnrichments({error: 'unavailable'})).toEqual([]);
    expect(parseChapterEnrichments([null, {sequence: 11, analysisStatus: 'complete', cefrEstimate: 'D3', descriptions: [42, 'Opening.']}]))
      .toEqual([{sequence: 11, title: '', analysisStatus: 'complete', cefrEstimate: null, descriptions: ['Opening.']}]);
    expect(parseChapterEnrichments([{sequence: 1, title: 'CHAPTER I.', analysisStatus: 'pending'}])[0].title).toBe('CHAPTER I.');
  });
  it('reads which part of a longer chapter a row is and drops a broken one', () => {
    const row = {sequence: 2, title: '', analysisStatus: 'complete', cefrEstimate: 'B2', descriptions: []};
    expect(parseChapterEnrichments([{...row, part: {first: 1, number: 2, count: 6}}])[0].part).toEqual({first: 1, number: 2, count: 6});
    expect(parseChapterEnrichments([{...row, part: null}])[0]).toEqual(row);
    expect(parseChapterEnrichments([{...row, part: {first: 1}}])[0]).toEqual(row);
  });
  it('accepts local heading metadata but ignores malformed messages', () => {
    const valid = {index: 0, anchor: 'chapter-11', title: 'Chapter V'};
    expect(parseReaderChapters([valid, null, {index: '1'}, {index: -1, anchor: '', title: ''}])).toEqual([valid]);
    expect(parseReaderChapters(null)).toEqual([]);
  });
  it('keeps only valid character briefs attached to their own chapter', () => {
    const chapter = { index: 0, anchor: 'chapter-2', title: 'Two' };
    const entry = { name: 'Victor', aliases: ['Vic'], reminder: 'A student.', mentioned: true };
    const previous = { ...entry, name: 'Henry', aliases: [], mentioned: false };
    const result = parseReaderChapters([
      { ...chapter, cast: JSON.stringify([entry, null, { ...entry, aliases: [3] }, previous]) },
      { ...chapter, index: 1, cast: 'broken' },
    ]);
    expect(result[0].cast).toEqual([entry, previous]);
    expect(result[1].cast).toBeUndefined();
  });
  it('starts a new reader at the story, behind the chapters marked as front matter', () => {
    const chapters = parseReaderChapters([0, 1, 2].map(index => ({ index, anchor: `chapter-${index}`, title: 'T', front: index < 2 })));
    expect(storyStart(chapters)?.index).toBe(2);
    expect(storyStart(chapters.slice(0, 2))?.index).toBe(0);
    expect(storyStart([])).toBeUndefined();
  });
  it('uses stable chapter sequence, not array position, and excludes stale estimates', () => {
    const chapter = {index: 0, anchor: 'chapter-11', title: 'V'};
    const enrichment = {sequence: 11, title: 'V', analysisStatus: 'complete', cefrEstimate: 'B2', descriptions: ['An experiment.']};
    expect(chapterEnrichment(chapter, [enrichment])).toEqual(enrichment);
    expect(chapterEnrichment({...chapter, anchor: 'legacy-11'}, [enrichment])).toBeUndefined();
    expect(chapterEnrichment(chapter, [{...enrichment, analysisStatus: 'stale'}])).toBeUndefined();
    expect(chapterEnrichment(chapter)).toBeUndefined();
  });
  it('never interpolates an arbitrary script or invalid index into a jump', () => {
    expect(chapterJumpScript(Number.NaN)).toBe('true;');
    expect(chapterJumpScript(-1)).toBe('true;');
    expect(chapterJumpScript(2)).toContain('[2]');
  });
  it('holds the same point in the paragraph when the reader rotates and columns reflow', () => {
    const listeners: Record<string, () => void> = {};
    let rect = { top: 100, height: 400 };
    const block = { isConnected: true, getBoundingClientRect: () => rect };
    const page = {
      scrollY: 600, innerWidth: 390, innerHeight: 900,
      elementFromPoint: () => ({ closest: () => block }),
      addEventListener: (name: string, fn: () => void) => { listeners[name] = fn; },
      scrollBy: (_x: number, y: number) => { rect.top -= y; },
      ReactNativeWebView: { postMessage: () => {} },
    };
    const run = (callback: () => void) => callback();
    new Function('window', 'document', 'setTimeout', 'requestAnimationFrame', positionScript)(page, page, run, run);
    page.innerWidth = 900;
    page.innerHeight = 390;
    rect = { top: -200, height: 100 };
    listeners.resize();
    expect(rect.top).toBe(80);
    rect = { top: 400, height: 240 };
    listeners['almonium-mode']();
    expect(rect.top).toBe(10);
  });
  it('recognizes a chapter aligned below a tall toolbar after a language switch', () => {
    const positions: number[] = [];
    const page = {
      scrollY: 800,
      elementFromPoint: () => null,
      __almoniumChapters: [-600, 165.4, 1200].map(top => ({ getBoundingClientRect: () => ({ top }) })),
      getComputedStyle: () => ({ scrollMarginTop: '165px' }),
      addEventListener: () => {},
      ReactNativeWebView: { postMessage: (message: string) => positions.push(JSON.parse(message).chapter) },
    };
    const run = (callback: () => void) => callback();
    new Function('window', 'document', 'setTimeout', 'requestAnimationFrame', positionScript)(page, page, run, run);
    expect(positions).toEqual([1]);
  });
});

describe('chapter page presentation', () => {
  it('shows shouting source headings as titles, keeping roman numerals', () => {
    expect(displayChapterTitle('CHAPTER V.')).toBe('Chapter V');
    expect(displayChapterTitle('LETTER I.')).toBe('Letter I');
    expect(displayChapterTitle('INTRODUCTION')).toBe('Introduction');
    expect(displayChapterTitle('Chapter 1: The Beginning.')).toBe('Chapter 1: The Beginning');
    expect(displayChapterTitle('  ')).toBe('');
  });
  it('ranges the estimated levels over body chapters only', () => {
    const chapters = [{ index: 0, anchor: 'chapter-1', title: 'Intro' }, { index: 1, anchor: 'chapter-2', title: 'I' }, { index: 2, anchor: 'chapter-3', title: 'II' }];
    const data = [
      { sequence: 1, title: '', analysisStatus: 'complete', cefrEstimate: null, descriptions: [] },
      { sequence: 2, title: '', analysisStatus: 'complete', cefrEstimate: 'C1', descriptions: [] },
      { sequence: 3, title: '', analysisStatus: 'complete', cefrEstimate: 'B1', descriptions: [] },
    ];
    expect(chapterLevelRange(chapters, data)).toBe('B1–C1');
    expect(chapterLevelRange(chapters.slice(1, 2), data)).toBe('C1');
    expect(chapterLevelRange(chapters)).toBeNull();
  });
  it('numbers by processor sequence, falling back to the heading’s place', () => {
    expect(chapterNumber({ index: 3, anchor: 'chapter-11', title: '' })).toBe(11);
    expect(chapterNumber({ index: 3, anchor: 'legacy', title: '' })).toBe(4);
  });
  it('injects header and chapter-end blocks as data, never as markup', () => {
    const header = chapterHeaderScript([{ index: 0, meta: 'Chapter 1 of 2', description: '<img src=x onerror=alert(1)>' }, { index: -1, meta: '', description: '' }]);
    expect(header).toContain('textContent');
    expect(header).not.toContain('innerHTML');
    expect(header).toContain('"index":0');
    expect(header).not.toContain('"index":-1');
    expect(header).not.toContain('"title"');
    expect(chapterHeaderScript([{ index: 2, title: 'Amok · Part 2', meta: '', description: '' }])).toContain('"title":"Amok · Part 2"');
    const end = chapterEndScript({ index: 0, title: 'Words', note: '', words: [{ lemma: 'a', surface: 'a', context: 'a b', blockId: 'c1.p1' }], shown: 3, allLabel: 'All', next: { index: 1, meta: 'Next', title: 'II', description: '' } });
    expect(end).toContain('"blockId":"c1.p1"');
    expect(end).not.toContain('innerHTML');
    expect(chapterEndScript({ index: Number.NaN, title: '', note: '', words: [], shown: 3, allLabel: '', next: null })).toBe('true;');
  });
});
