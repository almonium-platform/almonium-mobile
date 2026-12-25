/**
 * The abbreviation a tapped word is a part of, as the text writes it: "z. B." for a tap on z or on B, "EE. UU.",
 * "p. ex.", "e.g.", and "n°" or "n.º" for a tap on the n. A word segmenter gives one part without its point or its
 * sign, which is not what the dictionary's entry is called. Parts of up to three letters each closed by a point, up
 * to four of them with at most one space between; or up to four letters and a raised sign. The answer may be no
 * abbreviation at all ("No. Yes."), so the caller asks the dictionary before it opens it.
 *
 * The function is a script because it runs in the reader's web view, which cannot import. Each pattern begins
 * with what must stand before the abbreviation (nothing, or no letter and no digit), since a look-behind is not
 * understood by every web view; a web view that cannot read the patterns at all gets no wider word.
 */
const PATTERNS = [
  String.raw`(^|[^\p{L}\p{N}])((?:\p{L}{1,3}\.[ \u00a0\u202f]?){1,3}\p{L}{1,3}\.[ªº]?)`,
  String.raw`(^|[^\p{L}\p{N}])(\p{L}{1,4}\.?[°ºª])`,
];

export const abbreviationAroundScript = `function abbreviationAround(text, start, end) {
  try {
    for (const source of ${JSON.stringify(PATTERNS)}) {
      for (const match of text.matchAll(new RegExp(source, 'gu'))) {
        const from = match.index + match[1].length;
        if (from <= start && end <= from + match[2].length) return match[2].replace(/[\\u00a0\\u202f]/g, ' ');
      }
    }
  } catch (error) {}
  return undefined;
}`;
