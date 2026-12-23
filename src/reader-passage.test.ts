import { describe, expect, it } from 'vitest';

import { PASSAGE_HIGHLIGHT, passageLookEndScript, passageLookRefreshScript, passageLookScript, passageOf } from './reader-passage';

interface FakeElement {
  tag: string;
  className: string;
  side?: string;
  parent: FakeElement | null;
  scrolledIntoView: number;
  closest(selector: string): FakeElement | null;
  contains(node: FakeText): boolean;
  compareDocumentPosition(node: FakeText): number;
  scrollIntoView(): void;
}
interface FakeText { data: string; parentElement: FakeElement }

/** A page as the look script sees it: text nodes in document order, each under an element that answers `closest`. */
function page(build: (add: (parent: FakeElement, data: string) => FakeText, element: (tag: string, className?: string, parent?: FakeElement, side?: string) => FakeElement) => FakeElement[]) {
  const texts: FakeText[] = [];
  const matches = (node: FakeElement, selector: string) => selector.split(',').map((part) => part.trim()).some((part) =>
    part.startsWith('.') ? node.className.split(' ').includes(part.slice(1))
      : part.startsWith('[') ? part === `[data-side="${node.side}"]`
        : part === node.tag);
  const element = (tag: string, className = '', parent: FakeElement | null = null, side?: string): FakeElement => {
    const node: FakeElement = {
      tag, className, side, parent, scrolledIntoView: 0,
      closest: (selector) => { for (let at: FakeElement | null = node; at; at = at.parent) if (matches(at, selector)) return at; return null; },
      contains: (text) => { for (let at: FakeElement | null = text.parentElement; at; at = at.parent) if (at === node) return true; return false; },
      // 4 is DOCUMENT_POSITION_FOLLOWING: the text comes after this element's own first text.
      compareDocumentPosition: (text) => (texts.indexOf(text) > texts.findIndex((own) => node.contains(own)) ? 4 : 2),
      scrollIntoView: () => { node.scrolledIntoView++; window.scrollY = 5000; },
    };
    return node;
  };
  const add = (parent: FakeElement, data: string) => { const text = { data, parentElement: parent }; texts.push(text); return text; };
  const messages: { type: string; percentage: number }[] = [];
  const listeners = new Set<() => void>();
  const highlights = new Map<string, { range: FakeRange }>();
  interface FakeRange { start?: [FakeText, number]; end?: [FakeText, number]; top: number }
  const ranges: FakeRange[] = [];
  const window = {
    __almoniumChapters: [] as FakeElement[],
    __almoniumLook: null as { top: number } | null,
    __almoniumScrollReset: false,
    scrollY: 1000,
    innerHeight: 900,
    scrollTo: (_x: number, y: number) => { window.scrollY = y; },
    Highlight: class { constructor(readonly range: FakeRange) {} },
    CSS: { highlights },
    ReactNativeWebView: { postMessage: (message: string) => messages.push(JSON.parse(message)) },
  };
  const document = {
    body: {},
    documentElement: { scrollHeight: 10900 },
    createTreeWalker: () => {
      let cursor = 0;
      return {
        set currentNode(heading: FakeElement) { cursor = texts.findIndex((text) => heading.contains(text)); },
        nextNode: () => texts[cursor++] ?? null,
      };
    },
    createRange: () => {
      const range: FakeRange & { setStart(node: FakeText, offset: number): void; setEnd(node: FakeText, offset: number): void; getBoundingClientRect(): { top: number } } = {
        top: 500,
        setStart(node, offset) { range.start = [node, offset]; },
        setEnd(node, offset) { range.end = [node, offset]; },
        getBoundingClientRect: () => ({ top: range.top }),
      };
      ranges.push(range);
      return range;
    },
    addEventListener: (_name: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_name: string, listener: () => void) => listeners.delete(listener),
  };
  window.__almoniumChapters = build(add, element);
  const run = (script: string) => new Function('window', 'document', 'NodeFilter', 'Node', script)(window, document, { SHOW_TEXT: 4 }, { DOCUMENT_POSITION_FOLLOWING: 4 });
  const scrollTo = (y: number) => { window.scrollY = y; listeners.forEach((listener) => listener()); };
  return { window, run, scrollTo, messages, highlights, ranges, listeners };
}

/** Two chapters: the first holds the sentence across an inline mark, with a companion sentence in its flow. */
function book() {
  const texts: Record<string, FakeText> = {};
  const view = page((add, element) => {
    const three = element('h2', 'chapter-title');
    add(three, 'CHAPTER III');
    const first = element('p');
    texts.opening = add(first, 'It was\n   a ');
    add(element('em', '', first), 'kind');
    texts.closing = add(first, ' word.  She smiled.');
    add(element('span', 'almonium-companion', first), 'Це було добре слово.');
    texts.second = add(element('p'), 'Then she left.');
    const four = element('h2', 'chapter-title');
    add(four, 'CHAPTER IV');
    add(element('p'), 'Only in four.');
    return [three, four];
  });
  return { ...view, texts };
}

describe('the sentence a visit names', () => {
  it('folds whitespace and cuts by code points', () => {
    expect(passageOf('  It was\n a   kind word. ')).toBe('It was a kind word.');
    expect(Array.from(passageOf(`${'𝄞'.repeat(299)} ab`))).toHaveLength(299);
    expect(passageOf('   ')).toBe('');
  });

  it('never runs a script for an invalid chapter or an empty sentence, and carries the sentence as data', () => {
    expect(passageLookScript(-1, 'kind')).toBe('true;');
    expect(passageLookScript(Number.NaN, 'kind')).toBe('true;');
    expect(passageLookScript(2, '  ')).toBe('true;');
    const hostile = '"); window.ReactNativeWebView.postMessage("x"); ("';
    expect(passageLookScript(2, hostile)).toContain(`var wanted = ${JSON.stringify(hostile)};`);
  });
});

describe('opening a chapter on a sentence', () => {
  it('finds the sentence through inline marks and folded whitespace, a third of the way down, tinted', () => {
    const { window, run, texts, ranges, highlights, messages } = book();
    run(passageLookScript(0, 'It was a kind word.'));
    expect(ranges).toHaveLength(1);
    expect(ranges[0].start).toEqual([texts.opening, 0]);
    expect(ranges[0].end).toEqual([texts.closing, 6]);
    // 500 below the top of a 900-high screen at 1000: the sentence goes to 300 from the top.
    expect(window.scrollY).toBe(1200);
    expect(window.__almoniumLook?.top).toBe(1200);
    expect(window.__almoniumScrollReset).toBe(true);
    expect(highlights.get(PASSAGE_HIGHLIGHT)?.range).toBe(ranges[0]);
    expect(messages).toEqual([]);
  });

  it('reads the edge of a paragraph as a space and never the companion’s text', () => {
    const across = book();
    across.run(passageLookScript(0, 'She smiled. Then she left.'));
    expect(across.ranges[0].start).toEqual([across.texts.closing, 8]);
    expect(across.ranges[0].end).toEqual([across.texts.second, 14]);
    const companion = book();
    companion.run(passageLookScript(0, 'Це було добре слово.'));
    expect(companion.ranges).toHaveLength(0);
  });

  it('keeps the look while the reader looks around the sentence and ends it a whole screen away', () => {
    const { window, run, scrollTo, messages, highlights, listeners } = book();
    run(passageLookScript(0, 'It was a kind word.'));
    scrollTo(1200 + 899);
    scrollTo(1200 - 899);
    expect(messages).toEqual([]);
    expect(highlights.has(PASSAGE_HIGHLIGHT)).toBe(true);
    scrollTo(2100);
    // 2100 of the 10000 the page can scroll.
    expect(messages).toEqual([{ type: 'look-ended', percentage: 21 }]);
    expect(highlights.has(PASSAGE_HIGHLIGHT)).toBe(false);
    expect(window.__almoniumLook).toBeNull();
    expect(listeners.size).toBe(0);
    scrollTo(9000);
    expect(messages).toHaveLength(1);
  });

  it('opens a chapter that does not hold the sentence at its heading, still as a look', () => {
    const { window, run, ranges, highlights, messages } = book();
    // The sentence stands in the next chapter only.
    run(passageLookScript(0, 'Only in four.'));
    expect(ranges).toHaveLength(0);
    expect(window.__almoniumChapters[0].scrolledIntoView).toBe(1);
    expect(highlights.size).toBe(0);
    expect(window.__almoniumLook?.top).toBe(5000);
    expect(messages).toEqual([]);
  });

  it('puts the sentence back in view after a change of layout, and ends when the reader goes elsewhere', () => {
    const { window, run, ranges, messages } = book();
    run(passageLookScript(0, 'It was a kind word.'));
    window.scrollY = 1500;
    ranges[0].top = 800;
    run(passageLookRefreshScript);
    expect(window.scrollY).toBe(2000);
    expect(window.__almoniumLook?.top).toBe(2000);
    window.scrollY = 4000;
    run(passageLookEndScript);
    expect(messages).toEqual([{ type: 'look-ended', percentage: 40 }]);
    // Nothing is left to refresh or end.
    run(passageLookRefreshScript);
    run(passageLookEndScript);
    expect(window.scrollY).toBe(4000);
    expect(messages).toHaveLength(1);
  });

  it('does nothing for a chapter the page does not have', () => {
    const { window, run, messages } = book();
    run(passageLookScript(7, 'It was a kind word.'));
    expect(window.__almoniumLook).toBeNull();
    expect(window.scrollY).toBe(1000);
    expect(messages).toEqual([]);
  });
});
