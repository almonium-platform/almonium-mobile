/**
 * The abbreviations a tapped word may be a part of, as the text writes them, the widest first: "z. B." for a tap on
 * z or on B, "EE. UU.", "p. ex.", "e.g.", "n°" or "n.º" for a tap on the n, and "и т. д." before "т. д." for a tap
 * on any of the three. A word segmenter gives one part without its point or its sign, which is not what the
 * dictionary's entry is called. Three shapes: a word of one or two letters and then parts closed by a point ("и т.
 * д.", "и др.", "в т. ч.", "та ін."); parts of up to three letters each closed by a point, up to four of them with
 * at most one space between; up to four letters and a raised sign. Two more are single: letters on both sides of
 * a slash, or before one ("c/o", "N/A", "б/у", "c/ Mayor"), and last a word of up to five letters with the point
 * after it ("No.", "Art.", "в."), which the dictionary answers with the word and the abbreviation together. An
 * answer may be no abbreviation at all ("No. Yes.", "в г. Москве", any short word that ends a sentence), so the
 * caller asks the dictionary about each before it opens one.
 *
 * The function is a script because it runs in the reader's web view, which cannot import. Each pattern begins
 * with what must stand before the abbreviation (nothing, or no letter and no digit), since a look-behind is not
 * understood by every web view; a web view that cannot read the patterns at all gets no wider word.
 */
const PATTERNS = [
  String.raw`(^|[^\p{L}\p{N}])(\p{L}{1,2}[ \u00a0\u202f](?:\p{L}{1,3}\.[ \u00a0\u202f]?){0,3}\p{L}{1,3}\.)`,
  String.raw`(^|[^\p{L}\p{N}])((?:\p{L}{1,3}\.[ \u00a0\u202f]?){1,3}\p{L}{1,3}\.[ªº]?)`,
  String.raw`(^|[^\p{L}\p{N}])(\p{L}{1,4}\.?[°ºª])`,
  String.raw`(^|[^\p{L}\p{N}/])(\p{L}{1,3}\/\p{L}{1,3}|\p{L}{1,2}\/)(?![\p{L}\p{N}/])`,
  String.raw`(^|[^\p{L}\p{N}.])(\p{L}{1,5}\.)(?![\p{L}\p{N}])`,
];

export const abbreviationsAroundScript = `function abbreviationsAround(text, start, end) {
  const found = [];
  try {
    for (const source of ${JSON.stringify(PATTERNS)}) {
      for (const match of text.matchAll(new RegExp(source, 'gu'))) {
        const from = match.index + match[1].length;
        if (from > start || end > from + match[2].length) continue;
        const written = match[2].replace(/[\\u00a0\\u202f]/g, ' ');
        if (!found.includes(written)) found.push(written);
        break;
      }
    }
  } catch (error) {}
  return found;
}`;
