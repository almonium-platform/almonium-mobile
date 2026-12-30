export interface AffixExample {
  base: string;
  word: string;
  gloss: string;
  baseAvailable: boolean;
  wordAvailable: boolean;
}

const levels = ['productive', 'restricted', 'recognition'] as const;

export interface AffixPattern {
  baseClass: string;
  resultClass: string;
  meaning: string;
  productivity: string;
  level?: typeof levels[number] | null;
  examples: AffixExample[];
}

export interface AffixEntry {
  language: string;
  form: string;
  kind: 'prefix' | 'suffix' | 'circumfix';
  variants: {form: string; when: string}[];
  patterns: AffixPattern[];
  caution: string;
}

function fold(text: string, language: string) {
  const normalized = text.normalize('NFC');
  return language.toLowerCase() === 'tr' ? normalized.toLocaleLowerCase('tr') : normalized.toLowerCase();
}

const spelling = /^\p{L}[\p{L}\p{M}]*(?:-\p{L}[\p{L}\p{M}]*)*$/u;

/** Reserve only explicitly marked forms. An internal hyphen alone still goes to word lookup. */
export function affixQuery(text: string, language: string): string | null {
  const form = fold(text.trim().replace(/[‐‑–−]/g, '-').replace('…', '...'), language);
  const parts = form.split('-...-');
  if (parts.length === 2 && parts.every(part => spelling.test(part))) return form;
  if (form.startsWith('-') === form.endsWith('-')) return null;
  return spelling.test(form.replace(/^-|-$/g, '')) ? form : null;
}

/** A spelling can have a guide of its own and be a variant of a different form. */
export function matchingGuides(entries: AffixEntry[], form: string | null) {
  if (!form) return [];
  const direct = entries.filter(entry => fold(entry.form, entry.language) === form);
  return direct.concat(entries.filter(entry => !direct.includes(entry) &&
    entry.variants.some(variant => fold(variant.form, entry.language) === form)));
}

function validSpelling(form: unknown, kind: unknown, language: string) {
  if (typeof form !== 'string') return false;
  const marked = affixQuery(form, language);
  if (!marked) return false;
  return kind === (marked.includes('-...-') ? 'circumfix' : marked.startsWith('-') ? 'suffix' : 'prefix');
}

/** A malformed response must not break the ordinary word sheet. */
export function parseAffixes(value: unknown, language: string): AffixEntry[] {
  const valid = (row: unknown, fields: string[]): row is Record<string, unknown> =>
    typeof row === 'object' && row !== null && fields.every(key =>
      typeof (row as Record<string, unknown>)[key] === 'string');
  if (!Array.isArray(value) || !value.every((entry: unknown): entry is AffixEntry =>
    valid(entry, ['language', 'form', 'caution']) && entry['language'] === language.toLowerCase() &&
    validSpelling(entry['form'], entry['kind'], language) &&
    Array.isArray(entry['variants']) && entry['variants'].every((v: unknown) =>
      valid(v, ['form', 'when']) && validSpelling(v['form'], entry['kind'], language)) &&
    Array.isArray(entry['patterns']) && entry['patterns'].length > 0 && entry['patterns'].every((pattern: unknown) =>
      valid(pattern, ['baseClass', 'resultClass', 'meaning', 'productivity']) &&
      (pattern['level'] == null || levels.some(level => level === pattern['level'])) &&
      Array.isArray(pattern['examples']) && pattern['examples'].length > 0 &&
      pattern['examples'].every((pair: unknown) => valid(pair, ['base', 'word', 'gloss']) &&
        typeof pair['baseAvailable'] === 'boolean' && typeof pair['wordAvailable'] === 'boolean')))) {
    throw new Error('Invalid affix catalogue');
  }
  return value;
}

export interface WordFormation {
  form: string;
  kind: AffixEntry['kind'];
  base: string;
  baseAvailable: boolean;
}

export function parseFormations(value: unknown, language: string): WordFormation[] {
  if (!Array.isArray(value) || !value.every(row =>
    row && typeof row.base === 'string' && row.base.trim() &&
    typeof row.baseAvailable === 'boolean' && validSpelling(row.form, row.kind, language))) {
    throw new Error('Invalid word formation');
  }
  return value;
}

/** Highlight the longest visible spelling in an explicit example. Never infer a formation from this match. */
export function affixIn(entry: Pick<AffixEntry, 'form' | 'kind'> & Partial<Pick<AffixEntry, 'language' | 'variants'>>, word: string) {
  const language = entry.language ?? 'en';
  const lower = fold(word, language);
  const forms = [entry.form, ...(entry.variants ?? []).map(v => v.form)].sort((a, b) => b.length - a.length);
  for (const form of forms) {
    const [left, right] = entry.kind === 'circumfix' ? form.replace('…', '...').split('-...-') :
      entry.kind === 'prefix' ? [form.slice(0, -1), ''] : ['', form.slice(1)];
    const end = word.length - right.length;
    if (end > left.length && lower.startsWith(fold(left, language)) && lower.endsWith(fold(right, language))) {
      return {prefix: word.slice(0, left.length), stem: word.slice(left.length, end), suffix: word.slice(end)};
    }
  }
  return {prefix: '', stem: word, suffix: ''};
}
