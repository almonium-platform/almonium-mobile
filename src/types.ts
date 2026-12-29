export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface Learner {
  id: string;
  language: string;
  selfReportedLevel: CefrLevel;
  variety: string;
  active: boolean;
}

export type PlanType = 'MONTHLY' | 'YEARLY' | 'LIFETIME';

export type PlanFeature =
  | 'MAX_TARGET_LANGS'
  | 'MAX_ACTIVE_LANGS'
  | 'MAX_FLUENT_LANGS'
  | 'MAX_BOOK_IMPORTS_ON_SHELF'
  | 'MAX_TRANSLATION_REQUESTS_PER_MONTH';

export interface SubscriptionInfo {
  name: string;
  limits: Partial<Record<PlanFeature, number>>;
  type: PlanType;
  autoRenewal: boolean;
  startDate: string | null;
  endDate: string | null;
  /** A founding-member place: the price is locked while the subscription runs. */
  founder?: boolean;
  /** Present only while a cadence change is pending. */
  scheduledChange?: { type: PlanType; effectiveAt: string } | null;
}

export interface UserInfo {
  id: string;
  username: string;
  email: string;
  emailVerified: boolean;
  hidden: boolean;
  avatarUrl: string | null;
  /** Stream Chat credential. In memory only - it is never written to the offline profile cache. */
  streamChatToken?: string;
  fluentLangs: string[];
  learners: Learner[];
  premium: boolean;
  setupStep: SetupStep;
  subscription: SubscriptionInfo;
  interests: Interest[];
  uiPreferences?: Record<string, unknown> | null;
  notifications?: { socialEmails: boolean } | null;
}

export type SetupStep =
  | 'WELCOME'
  | 'LANGUAGES'
  | 'LEVEL'
  | 'INTERESTS'
  | 'PROFILE'
  | 'GREETING'
  | 'COMPLETED';

export interface Interest {
  id: number;
  name: string;
}

/** A level published as its first chapter alone; the rest is written when readers ask for it. */
export interface BookSample {
  /** How many chapters are here: nearly always one. */
  chapters: number;
  of: number;
  /** The piece of the original where the story goes on. */
  next: number | null;
  /** A collection: what is here is a story complete in itself, and not always the book's first. */
  oneStory?: boolean;
}

export interface BookSummary {
  /** Only the first chapter of this level is here; absent for a whole book. */
  sample?: BookSample | null;
  levelProvisional?: boolean;
  id: string;
  /** The public edition identity; the guest lane addresses books by it. */
  editionSlug?: string;
  workSlug: string;
  subjects?: string[];
  title: string;
  otherTitles?: string[];
  author: string;
  publicationYear: number;
  coverUrl: string | null;
  wordCount: number;
  language: string;
  cefrLevel: CefrLevel;
  /** original, adaptation, machine_translation or human_translation, as the processor names it. */
  editionType?: string;
  literaryRegister?: string;
  /** The lowest level a faithful adaptation of the work reached both of its gates at, found per book; null until one has. */
  adaptsTo?: CefrLevel | null;
  progressPercentage: number | null;
  /** The piece of the text a reader stopped in, by the number a link names; null until a reader sends it. */
  currentChapter: number | null;
  /** The same place as the reader is told it, against `chapterCount`; null for a book not begun, and absent from a shelf cached before the server said it. */
  place?: ChapterPlace | null;
  /** How many chapters the author wrote; null for an edition published before the processor said. */
  chapterCount: number | null;
  hasParallelTranslation: boolean;
  hasTranslation: boolean;
  isTranslation: boolean;
  /** One line that sells the book, in the interface language; null or absent until it has one, and always for a reader's own upload. Read it through `bookHook`. */
  hook?: string | null;
}

/** The author's chapter, and the part of it when the chapter is read in parts; all from 1. */
export interface ChapterPlace {
  chapter: number;
  part: number | null;
  parts: number | null;
}

/**
 * How large a vocabulary an edition's text asks for, as the processor counted it. The word figures
 * are headwords of the edition's language from the most frequent down, so editions compare only
 * within one language. `coverage` is the share of the text known at each size, from 0 to 1.
 */
export interface VocabularyProfile {
  words: number;
  names: number;
  headwords: number;
  sentenceWords: number | null;
  wordsFor95: number | null;
  wordsFor98: number | null;
  coverage: { words: number; share: number }[];
}

export interface BookEditionVariant {
  /** Relative to the primary edition returned with these variants. */
  aligned?: boolean;
  id: string;
  language: string;
  editionSlug?: string;
  editionType?: string;
  literaryRegister?: string;
  cefrLevel?: CefrLevel | null;
  sourceEditionSlug?: string | null;
  sample?: BookSample | null;
  /** Null until the processor has counted the edition's words. */
  vocabulary?: VocabularyProfile | null;
  /** `en-GB`, `en-US` or `mixed` for an English text that can say, `de-1996` or `de-1901` for a German one, `pt-BR` or `pt-PT` for a Portuguese one; read it through `spellingLabel`. */
  spelling?: string | null;
}

export interface BookDetails extends BookSummary {
  onShelf?: boolean;
  vocabulary?: VocabularyProfile | null;
  /** `en-GB`, `en-US` or `mixed` for an English text that can say, `de-1996` or `de-1901` for a German one, `pt-BR` or `pt-PT` for a Portuguese one; read it through `spellingLabel`. */
  spelling?: string | null;
  /** True for an original whose spelling we brought to today's, without changing a word; read it through `spellingNote`. */
  spellingUpdated?: boolean | null;
  favorite: boolean;
  languageVariants: BookEditionVariant[];
  originalLanguage?: string;
  originalId?: string;
  originalTitle?: string;
  translator?: string;
  /** Two or three sentences on what the book is and why to read it, in the interface language; null or absent like `hook`. Read both through `bookPitch`. */
  whyRead?: string | null;
}

export interface BookMiniDetails {
  progressPercentage: number;
  language: string;
  languageVariants: BookEditionVariant[];
}

export interface Bookshelf {
  continueReading: BookSummary[];
  available: BookSummary[];
  favorites: BookSummary[];
  recent?: string[];
  finished?: { bookId: string; finishedAt: string }[];
}

/** One request for a missing alignment. `fulfilledBookId` is set only once it is READY. */
export interface TranslationOrder {
  id: string;
  userId: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  language: string;
  status: 'ASKED' | 'READY' | 'DECLINED';
  fulfilledBookId: string | null;
  createdAt: string;
  /** The reader paid on the web to have this edition made: it is being made now and cannot be withdrawn. */
  paid?: boolean;
}

export interface TranslationRequestQuota {
  limit: number;
  used: number;
  periodStartsAt: string;
  periodEndsAt: string;
}

export interface CardTranslation {
  id?: string;
  translation: string;
}

export interface CardExample {
  id?: string;
  example: string;
  translation?: string;
}

export interface LearningItem {
  id: string;
  publicId?: string;
  userId?: string;
  entry: string;
  language: string;
  translations: CardTranslation[];
  notes?: string;
  tags?: { text: string }[];
  examples?: CardExample[];
  createdAt?: string;
  updatedAt?: string;
  iteration?: number;
  priority?: number;
  activeLearning?: boolean;
  irregularPlural?: boolean;
  irregularSpelling?: boolean;
  falseFriend?: boolean;
  partOfSpeech?: string;
  selectedSense?: string;
  senseKey?: string;
  sourceContext?: string;
  learningIntents?: LearningIntent[];
}

/** @deprecated API paths still use /cards during the backend migration. */
export type LearningCard = LearningItem;

export type LearningIntent = 'UNDERSTAND' | 'PRODUCE' | 'DISAMBIGUATE' | 'PRONOUNCE' | 'CHUNK';

export interface CardDraft {
  entry: string;
  language: string;
  translations: CardTranslation[];
  notes?: string;
  tags: { text: string }[];
  examples?: CardExample[];
  activeLearning: boolean;
  irregularPlural: boolean;
  falseFriend: boolean;
  irregularSpelling: boolean;
  learnt: boolean;
  priority: number;
  partOfSpeech?: string;
  selectedSense?: string;
  senseKey?: string;
  sourceBookId?: string;
  sourceBookTitle?: string;
  sourceChapter?: number;
  sourceContext?: string;
  learningIntents?: LearningIntent[];
}

export type NotificationType =
  | 'AUTHOR_BOOK_PUBLISHED'
  | 'FRIENDSHIP_REQUESTED'
  | 'FRIENDSHIP_ACCEPTED'
  | 'TRANSLATION_ORDER_COMPLETED'
  | 'BOOK_IMPORT_READY'
  | 'BOOK_IMPORT_FAILED';

export interface AppNotification {
  id: string;
  title: string;
  type: NotificationType;
  message: string | null;
  pictureUrl: string | null;
  referenceId: string | null;
  senderId: string | null;
  createdAt: string;
  readAt: string | null;
}

export type RelationshipStatus =
  | 'FRIENDS'
  | 'BLOCKED'
  | 'PENDING_OUTGOING'
  | 'PENDING_INCOMING'
  | 'STRANGER';

export type RelationshipAction = 'ACCEPT' | 'REJECT' | 'CANCEL' | 'UNFRIEND' | 'UNBLOCK';

export interface PublicUserSummary {
  id: string;
  username: string;
  avatarUrl: string | null;
  premium: boolean;
}

export interface RelatedUserSummary extends PublicUserSummary {
  relationshipId: string;
  relationshipStatus: RelationshipStatus;
}

export interface UserProfile extends PublicUserSummary {
  registeredAt: string;
  hidden: boolean;
  interests?: string[];
  fluentLangs?: string[];
  targetLangs?: { language: string; cefrLevel: CefrLevel }[];
  relationshipId: string | null;
  relationshipStatus: RelationshipStatus;
  acceptsRequests: boolean | null;
}

/** The numbers on a profile that only move by reading. */
export interface LearningStats {
  wordsKept: number;
  booksFinished: number;
}

/**
 * What the account may do with its languages: how many may be active, when the once-a-month
 * switch comes back, and what there is to choose between.
 */
export interface ActiveLanguagePolicy {
  /** How many languages may be active now, or -1 for unlimited. */
  allowance: number;
  allowanceWithoutPlan: number;
  nextSwitchAllowedAt: string | null;
  /** Every language on the account, most recently read first. */
  languages: LanguageChoice[];
}

export interface LanguageChoice {
  language: string;
  cefrLevel: CefrLevel;
  wordsKept: number;
  lastReadOn: string | null;
  active: boolean;
  recommended: boolean;
}

/** A purchasable plan as the pricing card states it, limits included. */
export interface PlanOffer {
  id: number;
  name: string;
  type: PlanType;
  description: string | null;
  price: number;
  founderPrice: number | null;
  limits: Partial<Record<PlanFeature, number>>;
}

export interface FoundingMemberStatus {
  capacity: number;
  claimed: number;
}

export type SharedLinkStatus = 'ACTIVE' | 'REVOKED' | 'DELETED';

/** A word as a stranger sees it: entry and senses, none of the owner's progress. */
export interface SharedWord {
  id: string;
  entry: string;
  partOfSpeech: string | null;
  selectedSense: string | null;
  translations: string[];
  examples: { example: string; translation: string | null }[];
  sourceContext: string | null;
}

export interface Sharer {
  username: string;
  avatarUrl: string | null;
  premium: boolean;
}

export interface SharedCardView {
  language: string;
  word: SharedWord;
  sharer: Sharer;
}

export interface SharedDeckView {
  status: SharedLinkStatus;
  shareId: string | null;
  title: string | null;
  language: string | null;
  words: SharedWord[];
  sharer: Sharer | null;
}

/** What a signed-in viewer already holds of a shared object. */
export interface SharedLinkViewerStatus {
  owner: boolean;
  hasLearner: boolean;
  heldWordIds: string[];
  dueAmongHeld: number;
}

export interface AddedWordsResult {
  added: number;
  alreadyHeld: number;
  firstDueAt: string | null;
}
