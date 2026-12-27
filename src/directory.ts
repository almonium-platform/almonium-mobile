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
export function authorShelf(authors: readonly Author[], term: string, mostBooks: boolean): Author[] {
  const query = fold(term.trim());
  return authors.filter(a => !query || [a.name, ...a.aliases].some(name => fold(name).includes(query)))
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
