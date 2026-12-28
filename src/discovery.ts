import {msg} from './i18n';
import {GENRES, PERIODS, THEMES, inGroup, placeName, placeOf} from './shelf-subjects';

interface Edition {
  workSlug: string;
  language: string;
  subjects?: readonly string[];
  cefrLevel?: string | null;
  levelProvisional?: boolean;
  editionType?: string;
}

export interface Tag {
  kind: 'genre' | 'theme' | 'period' | 'place';
  key: string;
  label: string;
  codes: string[];
}

export function tags(subjects: readonly string[] = []): Tag[] {
  const result: Tag[] = [];
  for (const [kind, groups] of [['genre', GENRES], ['theme', THEMES], ['period', PERIODS]] as const) {
    for (const group of groups) {
      const codes = subjects.filter(code => inGroup([code], group));
      if (codes.length) result.push({kind, key: group.key, label: group.label, codes});
    }
  }
  for (const key of new Set(subjects.map(placeOf))) {
    if (key) result.push({kind: 'place', key, label: placeName(key), codes: subjects.filter(code => placeOf(code) === key)});
  }
  return result;
}

// Each row requires every group, including combinations the single-genre picker cannot express.
const collections = [
  {label: msg('Gothic nights'), groups: ['genre:gothic', 'genre:horror']},
  {label: msg('British mysteries of the 19th century'), groups: ['genre:crime', 'place:GB', 'period:19th']},
  {label: msg('Love letters'), groups: ['genre:letters', 'theme:love']},
  {label: msg('Across the oceans'), groups: ['genre:sea', 'genre:adventure']},
  {label: msg('Inside the human mind'), groups: ['theme:inner-life', 'theme:identity']},
  {label: msg('Growing up'), groups: ['theme:coming-of-age']},
  {label: msg('Visions of the future'), groups: ['genre:science-fiction', 'period:future']},
  {label: msg('Lives at war'), groups: ['theme:war', 'genre:historical']},
  {label: msg('Around the world'), groups: ['genre:adventure', 'theme:journeys']},
  {label: msg('Love in France'), groups: ['theme:love', 'place:FR']},
  {label: msg('Short tales of horror'), groups: ['genre:horror', 'genre:short-stories']},
];

export function tagId(tag: Tag): string {
  return tag.kind + ':' + tag.key;
}

export interface Collection<T> {
  label: string;
  works: Map<string, T>;
  covers: T[];
}

export function collectionsOn<T extends Edition>(books: readonly T[]): Collection<T>[] {
  const rows = collections.map(rule => ({...rule, works: new Map<string, T>()}));
  for (const [slug, book] of new Map(books.map(book => [book.workSlug, book]))) {
    const ids = new Set(tags(book.subjects).map(tagId));
    for (const row of rows) {
      if (row.groups.every(id => ids.has(id))) row.works.set(slug, book);
    }
  }
  return rows.filter(row => row.works.size >= 3).map(row => ({...row, covers: [...row.works.values()].slice(0, 2)}));
}

const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

function distance(book: Edition, level: string | null | undefined): number {
  const target = levels.indexOf(level ?? '');
  const rank = levels.indexOf(book.cefrLevel ?? '');
  if (target < 0) return book.editionType === 'original' ? 0 : 1;
  if (rank < 0 || book.levelProvisional) return 10;
  return Math.abs(rank - target) + (rank > target ? 0.25 : 0);
}

export interface Match<T> {
  book: T;
  reasons: string[];
  score: number;
}

/** Work subjects travel on the shelf. Choose one edition per work before counting how common a match is. */
export function discover<T extends Edition>(source: Edition, shelf: readonly T[], level?: string | null) {
  const target = level ?? (source.levelProvisional ? null : source.cefrLevel);
  const works = new Map<string, T>();
  for (const book of shelf) {
    if (book.language !== source.language || !book.workSlug) continue;
    const previous = works.get(book.workSlug);
    if (!previous || distance(book, target) < distance(previous, target)) works.set(book.workSlug, book);
  }
  const links = tags(works.get(source.workSlug)?.subjects);
  const similar: Match<T>[] = [];
  if (!links.length) return {links, similar};
  const frequency = new Map<string, number>();
  const candidates = [...works.values()].map(book => {
    const shared = tags(book.subjects).filter(tag => links.some(link => tagId(link) === tagId(tag)));
    for (const tag of shared) frequency.set(tagId(tag), (frequency.get(tagId(tag)) ?? 0) + 1);
    return {book, shared};
  });
  for (const {book, shared} of candidates) {
    if (book.workSlug === source.workSlug || !shared.some(tag => tag.kind === 'genre' || tag.kind === 'theme')) continue;
    const weighted = shared.map(tag => {
      const exact = tag.codes.some(code => code.length > 2 && links.some(link => link.codes.includes(code)));
      const weight = {genre: exact ? 5 : 3, theme: 4, place: 2, period: 1}[tag.kind];
      return {tag, weight: weight * (1 + Math.log(works.size / frequency.get(tagId(tag))!) / 3)};
    }).sort((a, b) => b.weight - a.weight);
    // One code can appear under several names, e.g. historical crime. Count it only once.
    const used = new Set<string>();
    const reasons: string[] = [];
    let score = 0;
    for (const {tag, weight} of weighted) {
      if (tag.codes.every(code => used.has(code))) continue;
      tag.codes.forEach(code => used.add(code));
      reasons.push(tag.label);
      score += weight;
    }
    similar.push({book, reasons: reasons.slice(0, 3), score: score / (1 + 0.12 * distance(book, target))});
  }
  similar.sort((a, b) => b.score - a.score || a.book.workSlug.localeCompare(b.book.workSlug));
  return {links, similar: similar.slice(0, 4)};
}
