import type { BookSummary as Book } from './types';

export interface Collection {
  slug: string;
  name: string;
  works: string[];
}
export interface Author extends Collection {
  wikidataId?: string;
  aliases: string[];
  description: string;
  guide: string;
  portrait?: string;
  credit?: string;
}
export interface Volume {
  workSlug?: string | null;
  catalogWorkId?: string;
  title?: string;
  requestable?: boolean;
}
export interface Series extends Collection {
  volumes?: Volume[];
  order: 'ordered' | 'independent' | 'catalog';
}
export interface Directory {
  authors: Author[];
  series: Series[];
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’.-]/g, '');

/** Search the people themselves, keeping each author once even when several aliases match. */
export function authorShelf(authors: readonly Author[], term: string, mostBooks: boolean, books?: Book[], language?: string): Author[] {
  const query = fold(term.trim());
  const works = language && books ? new Set(books.filter(book => book.language === language).map(book => book.workSlug)) : null;
  const readable = works ? authors.map(author => ({ ...author, works: author.works.filter(work => works.has(work)) }))
    .filter(author => author.works.length) : authors;
  return readable.filter(a => !query || [a.name, ...a.aliases].some(name => fold(name).includes(query)))
    .sort((a, b) => (mostBooks ? b.works.length - a.works.length : 0) ||
      a.name.localeCompare(b.name, 'en', {sensitivity: 'base'}));
}

export function matchingWorks(directory: Directory, term: string): Set<string> {
  const query = fold(term.trim());
  if (!query) return new Set();
  return new Set([...directory.authors, ...directory.series].flatMap(group =>
    [group.name, ...('aliases' in group ? group.aliases : [])].some(name => fold(name).includes(query)) ? group.works : []));
}

export function startingPoint(books: Book[]): Book | undefined {
  const source = books.filter(b => b.editionType === 'original' || b.editionType === 'adaptation');
  const choices = new Set(books.map(b => b.language)).size > 1 && source.length ? source : books;
  return choices.filter(b => !b.levelProvisional && b.cefrLevel && b.wordCount > 0)
    .sort((a, b) => a.cefrLevel.localeCompare(b.cefrLevel) || a.wordCount - b.wordCount)[0];
}

export function preferred(books: Book[], current: Book): Book | undefined {
  const score = (b: Book) => Number(b.language === current.language) * 8
    + Number(b.editionType === current.editionType) * 4 + Number(b.cefrLevel === current.cefrLevel) * 2
    + Number(b.editionType === 'original');
  return [...books].sort((a, b) => score(b) - score(a))[0];
}

export function sequence(group: Collection): Volume[] {
  return ('volumes' in group && (group as Series).volumes) || group.works.map(workSlug => ({workSlug}));
}

export function nextWork(series: Series, current: string): string | undefined {
  const order = series.order === 'ordered' ? sequence(series).map(v => v.workSlug) : series.works;
  return order[order.indexOf(current) + 1] ?? undefined;
}

/** "British writer (1859–1930)" as its two parts, so the years can stand on their own. */
export function lifeOf(description: string): {role: string; years: string} {
  const years = /\s*\((\d{4})\s*[–-]\s*(\d{4})\)/.exec(description);
  return years ? {role: description.replace(years[0], '').trim(), years: years[1] + '–' + years[2]} : {role: description, years: ''};
}

/** The languages a collection can be read in and how many of its works each one has: the fullest shelf first. */
export function shelfLanguages(books: readonly Book[]): {language: string; count: number}[] {
  const works = new Map<string, Set<string>>();
  for (const book of books) works.set(book.language, (works.get(book.language) ?? new Set()).add(book.workSlug));
  const written = new Set(books.filter(b => b.editionType === 'original').map(b => b.language));
  return [...works].map(([language, slugs]) => ({language, count: slugs.size}))
    .sort((a, b) => b.count - a.count || Number(written.has(b.language)) - Number(written.has(a.language)) || a.language.localeCompare(b.language));
}

/** The shelf a reader starts at: a language they learn, else the one most of the works were written in. */
export function openingLanguage(books: readonly Book[], asked: readonly (string | null | undefined)[]): string {
  const wish = asked.find(language => books.some(b => b.language === language));
  const written = shelfLanguages(books.filter(b => b.editionType === 'original'));
  return wish ?? (written.length ? written : shelfLanguages(books))[0]?.language ?? '';
}

/** One work of a collection in the chosen language. `editions` is empty when the work is only in others. */
export function shelfRow(work: string, books: readonly Book[], language: string): {book: Book; editions: Book[]} | null {
  const easiest = (a: Book, b: Book) => a.cefrLevel.localeCompare(b.cefrLevel);
  const originalFirst = (a: Book, b: Book) => Number(b.editionType === 'original') - Number(a.editionType === 'original');
  const all = books.filter(b => b.workSlug === work);
  if (!all.length) return null;
  const editions = all.filter(b => b.language === language).sort((a, b) => easiest(a, b) || originalFirst(b, a));
  return {book: [...(editions.length ? editions : all)].sort((a, b) => originalFirst(a, b) || easiest(a, b))[0], editions};
}
