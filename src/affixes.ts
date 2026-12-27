export interface AffixExample {
  base: string;
  word: string;
  gloss: string;
}

export interface AffixPattern {
  baseClass: string;
  resultClass: string;
  meaning: string;
  productivity: string;
  examples: AffixExample[];
}

export interface AffixEntry {
  language: string;
  form: string;
  kind: 'prefix' | 'suffix';
  patterns: AffixPattern[];
  caution: string;
}

/** Reserve the marked dictionary spelling in English. A word such as re-enter still goes to ordinary lookup. */
export function affixQuery(text: string, language: string): string | null {
  const form = text.trim().toLowerCase().replace(/[‐‑]/g, '-');
  return language.toLowerCase() === 'en' && /^(?:[a-z]+-|-[a-z]+)$/.test(form) ? form : null;
}

/** The catalogue is small and optional. A malformed response must not break the ordinary word sheet. */
export function parseAffixes(value: unknown, language: string): AffixEntry[] {
  const valid = (row: unknown, fields: string[]): row is Record<string, unknown> =>
    typeof row === 'object' && row !== null && fields.every(key =>
      typeof (row as Record<string, unknown>)[key] === 'string');
  if (!Array.isArray(value) || !value.every((entry: unknown): entry is AffixEntry =>
    valid(entry, ['language', 'form', 'caution']) && entry['language'] === language.toLowerCase() &&
    (entry['kind'] === 'prefix' || entry['kind'] === 'suffix') && Array.isArray(entry['patterns']) &&
    entry['patterns'].length > 0 && entry['patterns'].every((pattern: unknown) =>
      valid(pattern, ['baseClass', 'resultClass', 'meaning', 'productivity']) &&
      Array.isArray(pattern['examples']) && pattern['examples'].length > 0 &&
      pattern['examples'].every((pair: unknown) => valid(pair, ['base', 'word', 'gloss']))))) {
    throw new Error('Invalid affix catalogue');
  }
  return value;
}

export function formations(entries: AffixEntry[], word: string) {
  return entries.flatMap(entry => entry.patterns.flatMap(pattern => pattern.examples
    .filter(pair => pair.word === word)
    .map(pair => ({entry, pair}))));
}
