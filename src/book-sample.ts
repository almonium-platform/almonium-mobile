import type { Translate } from './i18n';
import type { BookEditionVariant, BookSample } from './types';

/** "first chapter", or "one story" of a collection, beside a level that holds nothing more yet; null for a whole book. */
export function sampleLabel(t: Translate, edition: { sample?: BookSample | null }): string | null {
  const sample = edition.sample;
  if (!sample) return null;
  if (sample.oneStory) return t('{count, plural, one {one story} other {# stories}}', { count: sample.chapters });
  return t('{count, plural, one {first chapter} other {first # chapters}}', { count: sample.chapters });
}

/** Where the story goes on today: the original this level was made from, at the piece after the last one here. */
export function restInOriginal(variants: BookEditionVariant[], edition: BookEditionVariant | undefined) {
  if (!edition?.sample?.next || !edition.sourceEditionSlug) return null;
  const original = variants.find((variant) => variant.editionSlug === edition.sourceEditionSlug);
  if (!original?.editionSlug) return null;
  return { bookId: original.id, slug: original.editionSlug, language: original.language, chapter: String(edition.sample.next) };
}
