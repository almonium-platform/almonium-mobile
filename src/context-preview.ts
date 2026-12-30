/** Marks are UTF-16 offsets. Only wordStart from the lookup uses Unicode code points. */
export interface ContextMark {
  start: number;
  length: number;
}

function occurrence(text: string, word: string, wordStart?: number): ContextMark | undefined {
  if (!word) return;
  const pattern = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
  if (wordStart !== undefined) {
    const start = Array.from(text).slice(0, wordStart).join('').length;
    pattern.lastIndex = start;
    if (pattern.exec(text)?.index === start) return {start, length: word.length};
  }
  pattern.lastIndex = 0;
  // A saved card has no tap offset. Prefer a standalone word over a match inside another word.
  let first: ContextMark | undefined;
  for (const match of text.matchAll(pattern)) {
    const start = match.index;
    first ??= {start, length: word.length};
    if (!/[\p{L}\p{M}]$/u.test(text.slice(0, start)) && !/^[\p{L}\p{M}]/u.test(text.slice(start + word.length))) {
      return {start, length: word.length};
    }
  }
  return first;
}

const limit = 150;

/** Look outward from the hit. Prefer sentence ends, then clauses with a little breathing room,
 * then the last whole word that fits. Keep unspaced text bounded too. */
function edge(text: string, from: number, bound: number, step: 1 | -1): number {
  let clause: number | undefined;
  let space: number | undefined;
  for (let distance = 0; distance <= Math.abs(bound - from); distance++) {
    const i = from + distance * step;
    if (i === 0 || i === text.length) return i;
    const before = text[i - 1];
    if (/[。！？]/u.test(before)) return i;
    if (/[，、；：—–]/u.test(before) && distance >= 18) clause ??= i;
    if (!/\s/u.test(text[i])) continue;
    if (/[.!?…]["'”’»)]?$/u.test(text.slice(Math.max(0, i - 2), i))) return i;
    if (/[,;:،؛]/u.test(before) && distance >= 18) clause ??= i;
    space = i;
  }
  if (clause !== undefined) return clause;
  if (space !== undefined) return space;
  return /[\uDC00-\uDFFF]/.test(text[bound]) ? bound - step : bound;
}

export function contextPreview(text: string, entry: string, wordStart?: number, marks?: ContextMark[]) {
  const hits = marks?.filter(m => m.start >= 0 && m.length > 0 && m.start + m.length <= text.length)
    .sort((a, b) => a.start - b.start) ?? [];
  if (!hits.length) {
    const hit = occurrence(text, entry.trim(), wordStart);
    if (hit) hits.push(hit);
  }
  const full = markedParts(text, hits);
  if (text.length <= limit) return {full, preview: full};

  const first = hits[0]?.start ?? 0;
  const last = hits.at(-1);
  const end = last ? last.start + last.length : first;
  const room = Math.max(0, limit - (end - first));
  const left = Math.min(first, Math.max(Math.floor(room / 2), room - (text.length - end)));
  const start = edge(text, first, first - left, -1);
  const stop = edge(text, end, Math.min(text.length, end + room - left), 1);
  if (!start && stop === text.length) return {full, preview: full};
  const excerpt = text.slice(start, stop).trimStart();
  const offset = stop - excerpt.length;
  const preview = markedParts(excerpt.trimEnd(), hits.map(m => ({...m, start: m.start - offset})));
  if (start) preview.unshift({text: '… ', hit: false});
  if (stop < text.length) preview.push({text: ' …', hit: false});
  return {full, preview};
}

/** The sentence cut at every mark, in order; marks that overlap an earlier one are left out. */
export function markedParts(context: string, marks: ContextMark[]): {text: string; hit: boolean}[] {
  const parts: {text: string; hit: boolean}[] = [];
  let cursor = 0;
  for (const mark of [...marks].sort((a, b) => a.start - b.start)) {
    if (mark.start < cursor || mark.length <= 0 || mark.start + mark.length > context.length) continue;
    parts.push({text: context.slice(cursor, mark.start), hit: false}, {text: context.slice(mark.start, mark.start + mark.length), hit: true});
    cursor = mark.start + mark.length;
  }
  parts.push({text: context.slice(cursor), hit: false});
  return parts.filter(part => part.text.length > 0);
}
