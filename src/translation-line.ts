const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFC]/;

/**
 * A sense's translations on one line. Arabic and Persian list with their own comma: a Latin comma between two
 * right-to-left words is drawn on the wrong side of the word it follows.
 */
export function translationLine(translations: readonly string[]): string {
  return translations.join(translations.some(text => ARABIC_SCRIPT.test(text)) ? '، ' : ', ');
}

/**
 * Arabic or Persian text set inside a left-to-right line, kept in its own direction: without the marks a
 * Latin word or a full stop at its end is drawn at the wrong end of it.
 */
export function isolated(text: string): string {
  return ARABIC_SCRIPT.test(text) ? '\u2068' + text + '\u2069' : text;
}
