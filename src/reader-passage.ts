/**
 * Opening the reader at a sentence (a book example in Lookup). The reader is told the chapter and the sentence's
 * text; the book's markup has no sentence ids, so the sentence is found by its text. Mirrors `passage-search.ts`
 * and the "look" rule of the web reader.
 */

/** A visit that names a sentence carries no more of it than this. */
export const PASSAGE_MAX_LENGTH = 300;

/** The name the sentence is painted under: `::highlight(almonium-passage)` in the reader's page style. */
export const PASSAGE_HIGHLIGHT = 'almonium-passage';

/** The sentence as the reader is given it: whitespace folded, cut by code points so no letter is cut in half. */
export function passageOf(text: string): string {
  return Array.from(text.replace(/\s+/g, ' ').trim()).slice(0, PASSAGE_MAX_LENGTH).join('').trim();
}

/**
 * Opens a chapter on a sentence. The chapter's own text (never the companion's, nor what the reader adds around
 * it) is read as one run with every stretch of whitespace as one space; the first occurrence of the sentence is
 * put a third of the way down the screen and tinted. A chapter that does not hold it opens at its heading.
 *
 * Either way the visit is a look, not reading: the page says `look-ended`, with the place it is at, once the
 * reader has scrolled a whole screen away or the reader screen ends the look itself. Until then
 * `window.__almoniumLook.show()` puts the sentence back in view after a change of layout.
 */
export function passageLookScript(chapterIndex: number, passage: string) {
  const wanted = passageOf(passage);
  if (!Number.isInteger(chapterIndex) || chapterIndex < 0 || chapterIndex >= 5000 || !wanted) return 'true;';
  return `(function () {
    var chapters = window.__almoniumChapters || [];
    var heading = chapters[${chapterIndex}];
    if (!heading) return;
    var following = chapters[${chapterIndex + 1}];
    var wanted = ${JSON.stringify(wanted)};
    var NOT_THE_TEXT = '.almonium-secondary, .almonium-companion, .almonium-companion-paragraph, .almonium-demand, .almonium-chapter-head, .almonium-chapter-end, [data-side="secondary"], .sbs-column-secondary';
    var BLOCKS = 'p, div, li, blockquote, section, h1, h2, h3, h4, h5, h6, pre';
    // The chapter's text with whitespace folded, and for each character the text node and offset it came from.
    var text = [], nodes = [], offsets = [];
    function add(character, node, offset) { text.push(character); nodes.push(node); offsets.push(offset); }
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    walker.currentNode = heading;
    var block = null;
    for (var node = walker.nextNode(); node; node = walker.nextNode()) {
      if (following && (following.contains(node) || (following.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING))) break;
      var parent = node.parentElement;
      if (!parent || parent.closest(NOT_THE_TEXT)) continue;
      // Words either side of a block's edge are not one run, though no space stands between them.
      var nodeBlock = parent.closest(BLOCKS);
      if (nodeBlock !== block && text.length && text[text.length - 1] !== ' ') add(' ', node, 0);
      block = nodeBlock;
      var data = node.data;
      for (var offset = 0; offset < data.length; offset++) {
        if (!/\\s/.test(data[offset])) add(data[offset], node, offset);
        else if (text.length && text[text.length - 1] !== ' ') add(' ', node, offset);
      }
    }
    var range = null;
    var start = text.join('').indexOf(wanted);
    if (start >= 0) {
      // The sentence neither starts nor ends on a space, so both ends are real characters of a text node.
      var end = start + wanted.length - 1;
      range = document.createRange();
      range.setStart(nodes[start], offsets[start]);
      range.setEnd(nodes[end], offsets[end] + 1);
    }
    var highlights = typeof window.Highlight === 'function' && window.CSS && window.CSS.highlights;
    function onScroll() {
      if (Math.abs(window.scrollY - look.top) >= window.innerHeight) look.end();
    }
    var look = {
      top: 0,
      show: function () {
        window.__almoniumScrollReset = true;
        if (range) window.scrollTo(0, Math.max(0, window.scrollY + range.getBoundingClientRect().top - window.innerHeight / 3));
        else heading.scrollIntoView({block: 'start'});
        look.top = window.scrollY;
      },
      end: function () {
        if (window.__almoniumLook !== look) return;
        window.__almoniumLook = null;
        document.removeEventListener('scroll', onScroll);
        if (highlights) highlights.delete(${JSON.stringify(PASSAGE_HIGHLIGHT)});
        var max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        var percentage = Math.max(0, Math.min(100, Math.round((window.scrollY / max) * 100)));
        window.ReactNativeWebView.postMessage(JSON.stringify({type: 'look-ended', percentage: percentage}));
      }
    };
    if (window.__almoniumLook) window.__almoniumLook.end();
    window.__almoniumLook = look;
    // A range, so the book's markup is left as it is; a WebView without custom highlights tints nothing.
    if (range && highlights) highlights.set(${JSON.stringify(PASSAGE_HIGHLIGHT)}, new window.Highlight(range));
    look.show();
    document.addEventListener('scroll', onScroll, {passive: true});
  })(); true;`;
}

/** Puts the sentence back in view after the page's layout changed under it; nothing once the look is over. */
export const passageLookRefreshScript = `(function () { if (window.__almoniumLook) window.__almoniumLook.show(); })(); true;`;

/** The reader went somewhere else themselves: the look is over and the place is kept from where the page now is. */
export const passageLookEndScript = `(function () { if (window.__almoniumLook) window.__almoniumLook.end(); })(); true;`;
