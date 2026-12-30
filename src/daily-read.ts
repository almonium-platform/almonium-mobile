export interface Issue {
  id: string;
  day: string;
  bookmarked: boolean;
  passage: {title: string; interest?: string; level: string; queueRequested: boolean; paragraphs: string[]; words: string[]};
}
export interface DailyShelf {
  day: string;
  level: string;
  interests: string[];
  candidates: number;
  today?: Issue;
}
export interface DailyHistory {
  items: (Pick<Issue, 'id' | 'day' | 'bookmarked'> & {title: string})[];
  more: boolean;
}

// Some native runtimes lack Intl.Segmenter. Keep punctuation and non-Latin text in place there too.
function segments(text: string, language: string) {
  if (typeof Intl.Segmenter === 'function') {
    return Array.from(new Intl.Segmenter(language, {granularity: 'word'}).segment(text),
      part => ({text: part.segment, index: part.index, word: !!part.isWordLike}));
  }
  return Array.from(text.matchAll(/\p{Script=Han}|[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}]+)*|./gu),
    match => ({text: match[0], index: match.index, word: /[\p{L}\p{N}]/u.test(match[0])}));
}

export function partsOf(text: string, language: string, words: string[]) {
  const lower = text.toLowerCase();
  const targets = [...words].sort((a, b) => b.length - a.length);
  let end = 0;
  let target: string | undefined;
  return segments(text, language).map(part => {
    if (part.index >= end) {
      target = targets.find(word => lower.startsWith(word.toLowerCase(), part.index) &&
        (/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(word) ||
          !/^[\p{L}\p{N}\p{M}]/u.test(text.slice(part.index + word.length))));
      end = target ? part.index + target.length : 0;
    }
    return {...part, start: Array.from(text.slice(0, part.index)).length, target};
  });
}

type Line = {text: string; y: number; height: number};

/** Check the lines occupied by the target itself. A paragraph can run below the fold. */
export function inView(parts: ReturnType<typeof partsOf>, lines: readonly Line[], top: number, bottom: number) {
  let index = 0;
  const visible = new Set<string>();
  for (const line of lines) {
    const end = index + line.text.length;
    if (line.y >= top && line.y + line.height <= bottom) {
      for (const part of parts) {
        if (part.target && part.word && part.index >= index && part.index + part.text.length <= end) visible.add(part.target);
      }
    }
    index = end;
  }
  return visible;
}
