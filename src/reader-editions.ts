import { levelRank } from './shelf';
import type { Translate } from './i18n';
import type { BookDetails, BookEditionVariant, BookSummary } from './types';

/** The same-language editions from this source, including the one currently open. */
export function readingLevels(variants: BookEditionVariant[], primaryId: string) {
  const primary = variants.find(item => item.id === primaryId);
  const base = (item: BookEditionVariant) => item.editionType === 'adaptation' ? item.sourceEditionSlug : item.editionSlug;
  if (!primary || !base(primary)) return [];
  return variants.filter(item => item.editionSlug && item.language === primary.language
    && base(item) === base(primary) && (item.id === primaryId || item.aligned))
    .sort(byCefrLevel);
}

/** Companions use another language. Same-language adaptations belong in the level picker. */
export function companionEditions(variants: BookEditionVariant[], primaryId: string) {
  const language = variants.find(variant => variant.id === primaryId)?.language;
  return variants.filter(variant => variant.id !== primaryId && variant.aligned === true && Boolean(variant.editionSlug)
    && (!language || variant.language !== language));
}

export function chooseCompanion(variants: BookEditionVariant[], primaryId: string, requested: string | undefined, fluentLanguages: string[]) {
  const choices = companionEditions(variants, primaryId);
  return choices.find(variant => variant.editionSlug === requested)
    // Existing translation-request links specify their destination language.
    ?? choices.find(variant => variant.language === requested)
    ?? choices.find(variant => fluentLanguages.includes(variant.language));
}

/**
 * The edition in the reader's own language, for the one button under "Start reading": a language they are
 * fluent in that is not the book's, the phone's first when they are fluent in several. Undefined when the book
 * has no aligned edition in it; asking for one stays with the chips below.
 */
export function ownLanguageCompanion(variants: BookEditionVariant[], primaryId: string, bookLanguage: string, fluentLanguages: string[], phoneLanguages: string[]) {
  const fluent = fluentLanguages.filter(code => code !== bookLanguage);
  const own = phoneLanguages.find(code => fluent.includes(code)) ?? fluent[0];
  return own ? companionEditions(variants, primaryId).find(variant => variant.language === own) : undefined;
}

export function isOtherEditionTranslation(variant: BookEditionVariant, primary?: BookEditionVariant) {
  return primary?.editionType === 'adaptation'
    && ['machine_translation', 'human_translation'].includes(variant.editionType ?? '')
    && Boolean(variant.sourceEditionSlug) && variant.sourceEditionSlug !== primary.editionSlug;
}

type ShelfEdition = Pick<BookSummary, 'id' | 'workSlug' | 'editionSlug' | 'language' | 'title' | 'isTranslation' | 'levelProvisional'> & Pick<BookEditionVariant, 'cefrLevel'>;

export function translatedEditions(book: Pick<BookDetails, 'workSlug' | 'language'>, shelf: ShelfEdition[]) {
  return shelf
    .filter((edition): edition is ShelfEdition & { editionSlug: string } =>
      edition.workSlug === book.workSlug && edition.isTranslation && edition.language !== book.language && !!edition.editionSlug)
    .map(edition => ({ ...edition, cefrLevel: edition.levelProvisional ? null : edition.cefrLevel }))
    .sort(byCefrLevel);
}

export function byCefrLevel(a: BookEditionVariant, b: BookEditionVariant) {
  return levelRank(a.cefrLevel) - levelRank(b.cefrLevel);
}

export function originalEditionLink(book: Pick<BookDetails, 'isTranslation' | 'languageVariants'>, nativeEditions: BookEditionVariant[]) {
  if (!book.isTranslation) return;
  const original = book.languageVariants.find(variant => variant.editionType === 'original');
  if (!original?.editionSlug) return;
  // Signed-in native book pages need a learner in the edition's language.
  return { original, native: nativeEditions.some(variant => variant.id === original.id) };
}

export function translationCredit(t: Translate, book: Pick<BookDetails, 'editionType' | 'translator'>) {
  if (book.editionType === 'machine_translation') return t('Machine translation');
  return book.editionType === 'human_translation' && book.translator
    ? t('Translated by {translator}', { translator: book.translator }) : null;
}

export function editionLabel(variant: BookEditionVariant, primary?: BookEditionVariant) {
  const kind = variant.editionType === 'adaptation' && variant.literaryRegister === 'lightly modernised'
    ? 'lightly modernised original' : variant.editionType?.replaceAll('_', ' ');
  return [variant.language, variant.cefrLevel, kind,
    isOtherEditionTranslation(variant, primary) ? 'based on another edition, not this adaptation' : null,
  ].filter(Boolean).join(' · ');
}

export function parallelEditionPath(primarySlug: string, companionSlug: string) {
  return `/public/books/${encodeURIComponent(primarySlug)}/parallel-edition/${encodeURIComponent(companionSlug)}`;
}

/** A chapter number travels only between editions that share a source's block tree. */
export function swapReaderParams(
  primary: BookEditionVariant | undefined,
  companion: BookEditionVariant | undefined,
  anchor: string | undefined,
) {
  const chapter = /^chapter-(\d+)$/.exec(anchor ?? '')?.[1];
  if (!primary?.editionSlug || !companion?.editionSlug || !chapter || primary.language === companion.language) return;
  if ((primary.sourceEditionSlug ?? primary.editionSlug) !== (companion.sourceEditionSlug ?? companion.editionSlug)) return;
  return {
    bookId: companion.id,
    slug: companion.editionSlug,
    language: companion.language,
    parallel: primary.editionSlug,
    chapter,
  };
}

/** A request belongs to the original even when opened from another edition of the work. */
export function translationSourceId(book: Pick<BookDetails, 'id' | 'originalId' | 'languageVariants'>) {
  return book.languageVariants.find(variant => variant.editionType === 'original')?.id ?? book.originalId ?? book.id;
}
