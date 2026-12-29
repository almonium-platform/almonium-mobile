import { config } from '@/src/config';

/** A work's illustration and where the square crop looks. */
export interface CoverArt {
  workSlug: string;
  imageVersion: string;
  focusX: number;
  focusY: number;
}

export function parseCoverArt(value: unknown): CoverArt[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is CoverArt =>
    Boolean(item) && typeof item.workSlug === 'string' && typeof item.imageVersion === 'string'
    && typeof item.focusX === 'number' && typeof item.focusY === 'number');
}

export function coverImageUrl({ workSlug, imageVersion }: Pick<CoverArt, 'workSlug' | 'imageVersion'>) {
  return `${config.apiBaseUrl}/public/covers/${encodeURIComponent(workSlug)}/image?v=${encodeURIComponent(imageVersion)}`;
}

/** The eight shelf hues, dark enough for an engraving to read: the web's `oklch(0.36 0.09 hue)`, in the same order. */
const inks = ['#64262E', '#632914', '#523800', '#204817', '#004B4C', '#004267', '#39346A', '#542A57'];

/** The one ink a book is printed in, the same on every client: FNV-1a over the slug, then one of the eight. */
export function bookInk(workSlug: string): string {
  let result = 2166136261;
  for (const character of workSlug) {
    result ^= character.charCodeAt(0);
    result = Math.imul(result, 16777619);
  }
  return inks[(result >>> 0) % inks.length];
}

export type TitleFit = 'large' | 'medium' | 'small' | 'line';

/** Column and sizes of the web's 196px cover; every cover scales them with its width. */
const COLUMN = 166;
const SIZES = { large: 16, medium: 14, small: 12 };
/** Literata semibold runs a little over half its size a letter; a phone cannot measure text before drawing it. */
const LETTER = 0.54;
const ARTICLE = /^(?:(?:the|an?|le|la|les|une?|der|die|das|ein|eine|il|lo|gli|el|los|las)\s+|l['’])(?=\p{L})/iu;

/** The letter a cover without art carries: the title's first, after any article. */
export function titleInitial(title: string): string {
  const words = title.trim().replace(ARTICLE, '');
  return (/\p{L}|\p{N}/u.exec(words)?.[0] ?? '').toLocaleUpperCase();
}

/** Whole words only, three lines at most: the largest step that holds, or one clipped line. */
export function titleFit(title: string): TitleFit {
  const widthAt = (text: string, size: number) => text.length * size * LETTER;
  const words = title.trim().split(/\s+|(?<=-)/).filter(Boolean);
  const fits = (size: number) => words.every((word) => widthAt(word, size) <= COLUMN);
  let lines = 1;
  let line = '';
  for (const word of words) {
    const next = line ? `${line}${line.endsWith('-') ? '' : ' '}${word}` : word;
    if (line && widthAt(next, SIZES.large) > COLUMN) {
      lines += 1;
      line = word;
    } else line = next;
  }
  if (lines <= 2 && fits(SIZES.large)) return 'large';
  if (fits(SIZES.medium)) return 'medium';
  return fits(SIZES.small) ? 'small' : 'line';
}
