import type { QuizQuestion } from './chat-embed';
import type { BookWord, ReviewBook } from './book-words';
import { onlineManager } from '@tanstack/react-query';
import { readFeedback, type FluencyAttempt, type FluencyExercise, type FluencyPreview, type FluencyReview } from "./fluency";
import type { DailyShelf, DailyHistory, Issue } from './daily-read';
import type { HistoryPage, Observation } from './encounters';
import type { Deck, DeckPage, Library, Rules } from './decks';
import { parseAffixes, parseFormations } from './affixes';
import { parseCoverArt } from './cover-art';
import type { Directory } from './directory';
import type { ResolvedPassage } from './discover';
import { auth } from '@/src/firebase';
import type { VoiceAvailability } from './voice-availability';
import { parallelEditionPath } from './reader-editions';
import { parseChapterEnrichments } from './reader-chapters';
import { parseCatalogHits, parseWorkUnlocks } from './catalog';
import { parseWantedQueue, parseWantReceipt } from './wanted';
import { parseChapterVocabulary } from './reader-vocabulary';
import type {
  ActiveLanguagePolicy,
  AddedWordsResult,
  BookDetails,
  BookMiniDetails,
  BookSummary,
  Bookshelf,
  AppNotification,
  CardDraft,
  CefrLevel,
  FoundingMemberStatus,
  Interest,
  LearningCard,
  LearningStats,
  Learner,
  PlanOffer,
  PublicUserSummary,
  RelatedUserSummary,
  RelationshipAction,
  SetupStep,
  SharedCardView,
  SharedDeckView,
  SharedLinkViewerStatus,
  TranslationOrder,
  TranslationRequestQuota,
  UserProfile,
  UserInfo,
} from '@/src/types';
import { config } from '@/src/config';
import type { ReadingPlace } from '@/src/progress-utils';
import { decodeJsonBody, errorMessageFromBody } from '@/src/http-errors';
import { t } from './i18n';
import { parseDiscoverLookup, parseWantedStatus, WANTED_REQUEST_TIMEOUT_MS, WANTED_WAIT_SECONDS } from '@/src/discover';
import { parseBookExamples } from '@/src/book-examples';
import type { RightsReportReceipt, RightsReportRequest } from '@/src/rights-report';
import type { LearningActivity, Rhythm, WeeklyTarget } from '@/src/rhythm';
import type {
  ReviewAnswer,
  ReviewSession,
  ReviewSessionResult,
  ReviewSummary,
} from '@/src/review';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function requireConnection() {
  if (!onlineManager.isOnline()) throw new ApiError(t('You’re offline.'), 0);
}

/** Gives up after `timeoutMs`, or the moment the caller's own `init.signal` is aborted. */
async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 15_000) {
  requireConnection();
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = setTimeout(abort, timeoutMs);
  if (init.signal?.aborted) abort();
  init.signal?.addEventListener('abort', abort);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    requireConnection();
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError(t('The server took too long to respond'), 0);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    init.signal?.removeEventListener('abort', abort);
  }
}

async function responseError(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  return errorMessageFromBody(body, response.status);
}

async function bearerToken(forceRefresh: boolean) {
  const user = auth.currentUser;
  if (!user) throw new ApiError(t('Sign in required'), 401);

  requireConnection();
  return user.getIdToken(forceRefresh);
}

async function fluencyFeedback(language: string, attempt: FluencyAttempt, preview: (draft: FluencyPreview) => void) {
  // React Native's global fetch buffers the body. Expo exposes incoming bytes on both platforms.
  const {fetch: streamFetch} = await import('expo/fetch');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35_000);
  const send = async (refresh: boolean) => streamFetch(`${config.apiBaseUrl}/fluency/${language}/feedback/stream`, {
    method: 'POST', credentials: 'omit', signal: controller.signal,
    headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + await bearerToken(refresh)},
    body: JSON.stringify(attempt),
  });
  try {
    let response = await send(false);
    if (response.status === 401) response = await send(true);
    if (!response.ok) throw new ApiError(await responseError(response), response.status);
    if (!response.body) throw new Error('Missing feedback stream');
    return await readFeedback(response.body, preview);
  } finally {
    clearTimeout(timeout);
  }
}

async function authorizedFetch(path: string, init: RequestInit = {}, forceRefresh = false, timeoutMs?: number) {
  const token = await bearerToken(forceRefresh);
  return fetchWithTimeout(`${config.apiBaseUrl}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
      Authorization: `Bearer ${token}`,
    },
  }, timeoutMs);
}

async function request<T>(path: string, init: RequestInit = {}, timeoutMs?: number): Promise<T> {
  let response = await authorizedFetch(path, init, false, timeoutMs);
  if (response.status === 401) response = await authorizedFetch(path, init, true, timeoutMs);
  if (!response.ok) {
    throw new ApiError(await responseError(response), response.status);
  }
  return decodeJsonBody<T>(await response.text());
}

async function publicRequest<T>(path: string, options: { signal?: AbortSignal; timeoutMs?: number } = {}): Promise<T> {
  const response = await fetchWithTimeout(
    `${config.apiBaseUrl}${path}`,
    { headers: { Accept: 'application/json' }, ...(options.signal ? { signal: options.signal } : {}) },
    options.timeoutMs,
  );
  if (!response.ok) throw new ApiError(await responseError(response), response.status);
  return decodeJsonBody<T>(await response.text());
}

async function publicPost<T>(path: string, body: unknown): Promise<T> {
  const response = await fetchWithTimeout(`${config.apiBaseUrl}${path}`, {
    method: 'POST',
    headers: {'Accept': 'application/json', 'Content-Type': 'application/json'},
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new ApiError(await responseError(response), response.status);
  return decodeJsonBody<T>(await response.text());
}

export type ShelfAction = 'ADD' | 'REMOVE' | 'FINISH' | 'REREAD' | 'FORGET' | 'QUALIFY';

export const api = {
  openReader: (id: string) => request<number>(`/books/${id}/opened`, { method: 'POST' }),
  changeShelf: (id: string, action: ShelfAction) => request<void>(`/books/${id}/shelf?action=${action}`, { method: 'POST' }),
  clearRecent: (language: string) => request<void>(`/books/language/${language}/recent`, { method: 'DELETE' }),
  certificate: (id: string) => request<{ title: string; username: string; wordsRead: number; wordsSaved: number; finishedAt: string; publicPage: boolean }>(
    `/books/${id}/certificate`, { method: 'POST' }),
  certificateVisibility: (id: string, publicPage: boolean) => request<void>(`/books/${id}/certificate/visibility`, {
    method: 'PUT', body: JSON.stringify({ publicPage }),
  }),
  getVoices: (language?: string) =>
    request<VoiceAvailability[]>(`/lang/voices${language ? `/${encodeURIComponent(language)}` : ''}`),
  requestEmailVerification: async () => {
    const user = auth.currentUser;
    if (!user) throw new ApiError(t('Sign in required'), 401);
    return publicPost<void>('/public/auth/email-verification', {idToken: await user.getIdToken(true)});
  },
  requestPasswordReset: (email: string) => publicPost<{message: string}>('/public/auth/password-resets', {email}),
  /** Sends the verification link to the new address. The backend requires a recent sign-in. */
  requestEmailChange: (email: string) =>
    request<void>('/auth/email-changes', { method: 'POST', body: JSON.stringify({ email }) }),
  me: () => request<UserInfo>('/users/me'),
  completeOnboardingStep: (step: SetupStep) =>
    request<void>(`/onboarding/step/${step}`, { method: 'PATCH' }),
  setupLanguages: (fluentLangs: string[], language: string, cefrLevel: CefrLevel) =>
    request<Learner[]>('/onboarding/langs', {
      method: 'PUT',
      body: JSON.stringify({
        fluentLangs,
        targetLangsData: [{ language, cefrLevel }],
      }),
    }),
  setupLevels: (levels: { language: string; cefrLevel: CefrLevel; variety?: string }[]) =>
    request<void>('/onboarding/levels', {
      method: 'PUT',
      body: JSON.stringify(levels),
    }),
  setupInterests: (ids: number[]) =>
    request<void>('/onboarding/interests', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),
  supportedLanguages: () => publicRequest<string[]>('/public/info/languages/supported'),
  interests: () => publicRequest<Interest[]>('/public/info/interests'),
  plans: () => publicRequest<PlanOffer[]>('/public/plans'),
  foundingMembers: () => publicRequest<FoundingMemberStatus>('/public/founding-members'),
  recognizesEntry: (text: string, language: string) =>
    publicRequest<boolean>(`/public/lexicon/${language.toLowerCase()}/recognized?${new URLSearchParams({text})}`),
  requestEntry: (entry: string, language: string) =>
    request<unknown>(`/lexicon/${encodeURIComponent(language)}/requests`, {method: 'POST', body: JSON.stringify({entry})}).then(parseWantedStatus),
  contextAllowance: () => request<{premium: boolean; remaining: number}>('/discover/context-allowance'),
  translatePassage: async (language: string, fluent: string, sentences: string[], mode: 'cache' | 'discover' | 'reader' = 'cache') => {
    const generate = mode !== 'cache';
    const path = `/${generate ? mode : 'discover'}/translate/${encodeURIComponent(language)}/${encodeURIComponent(fluent)}`;
    const { lines } = generate
      ? await request<{lines: string[]}>(path, {method: 'POST', body: JSON.stringify(sentences)})
      : await publicPost<{lines: string[]}>(`/public${path}`, sentences);
    if ((generate || lines.length) && lines.length !== sentences.length) throw new Error('Incomplete translation');
    return lines;
  },
  senseTranslations: (language: string, fluent: string, ids: string[]) =>
    publicPost<Record<string, string[]>>(
      `/public/discover/translations/${encodeURIComponent(language)}/${encodeURIComponent(fluent)}`, ids,
    ),
  requestResolution: async (language: string, text: string, entry?: string, wordStart?: number) => {
    const path = `/discover/resolve/${encodeURIComponent(language)}`;
    const started = Date.now();
    const payload = {text, entry, wordStart};
    let accepted = false;
    let failures = 0;
    while (Date.now() - started < 300_000) {
      // Stay inside the trial's three-minute reservation even when a poll is slow.
      const readOnly = Date.now() - started >= 120_000;
      let result: ResolvedPassage;
      try {
        result = readOnly
          ? await publicPost<ResolvedPassage>(`/public${path}`, payload)
          : await request<ResolvedPassage>(path, {method: 'POST', body: JSON.stringify(payload)});
      } catch (error) {
        // Only repeat status checks on an accepted job. Recheck the trial cutoff each time.
        const temporary = error instanceof ApiError
          ? [0, 408, 500, 502, 503, 504].includes(error.status)
          : error instanceof TypeError;
        if (!onlineManager.isOnline() || !accepted || !temporary || failures >= 3) throw error;
        await new Promise(resolve => setTimeout(resolve, 1000 * 2 ** failures));
        failures++;
        continue;
      }
      accepted = true;
      failures = 0;
      if (result.status === 'completed') return result;
      if (result.status !== 'pending' && result.status !== 'unresolved') break;
      await new Promise(resolve => setTimeout(resolve, readOnly ? 5000 : 2000));
    }
    throw new Error('Could not resolve this passage.');
  },
  resolvePassage: (language: string, text: string) => {
    const path = `/public/discover/resolve/${encodeURIComponent(language)}`;
    return auth.currentUser
      ? request<ResolvedPassage>(path, {method: 'POST', body: JSON.stringify({text})})
      : publicPost<ResolvedPassage>(path, {text});
  },
  formations: async (language: string, word: string) => {
    const path = `/public/lexicon/${encodeURIComponent(language.toLowerCase())}/formations?word=${encodeURIComponent(word)}`;
    return parseFormations(await publicRequest<unknown>(path), language);
  },
  affixes: async (language: string) => {
    const data = await publicRequest<unknown>(`/public/lexicon/${encodeURIComponent(language.toLowerCase())}/affixes?v=2`);
    return parseAffixes(data, language);
  },
  grammarTranslation: (ref: string, fluent: string) => {
    type Translation = {status: string; notes?: {label: string; explanation: string; roles?: string[]}[]};
    const path = `/discover/grammar/${encodeURIComponent(fluent)}`;
    return auth.currentUser
      ? request<Translation>(path, {method: 'POST', body: JSON.stringify({ref})})
      : publicPost<Translation>(`/public${path}`, {ref});
  },
  discover: async (entry: string, language: string, translationLanguage: string, context?: string, requestEntry = true, senseId?: string, contextResolved = false, wordStart?: number, verbForm?: string) => {
    const query = new URLSearchParams({ entry });
    if (context) query.set('context', context);
    if (senseId) query.set('senseId', senseId);
    if (wordStart !== undefined) query.set('wordStart', String(wordStart));
    if (verbForm && contextResolved && senseId) query.set('verbForm', verbForm);
    if (contextResolved) query.set('contextResolved', 'true');
    if (!requestEntry) query.set('requestEntry', 'false');
    const path = `/public/discover/lookup/${encodeURIComponent(language)}/${encodeURIComponent(translationLanguage)}?${query}`;
    const read = () => context && auth.currentUser ? request<unknown>(path) : publicRequest<unknown>(path);
    let result = await read();
    while (result && typeof result === 'object' && 'status' in result && result.status === 'pending') {
      await new Promise(resolve => setTimeout(resolve, 2000));
      result = await read();
    }
    return parseDiscoverLookup(result);
  },
  /**
   * Sentences from the library's books that use the word, under the `key` of the sense each shows. Open to
   * everyone and asked apart from the lookup, which never waits for it; empty when there are none.
   */
  bookExamples: (entry: string, language: string) =>
    publicRequest<unknown>(`/public/discover/examples/${encodeURIComponent(language)}?${new URLSearchParams({ entry })}`)
      .then(parseBookExamples),
  /**
   * How the writing of a word with no entry yet stands. While it is waiting or being written the server holds the
   * request until that changes, or for `WANTED_WAIT_SECONDS`; `signal` gives the request up.
   */
  discoverWanted: (entry: string, language: string, signal?: AbortSignal, after?: string) =>
    publicRequest<unknown>(
      `/public/discover/wanted/${encodeURIComponent(language)}?${new URLSearchParams({ entry, wait: String(WANTED_WAIT_SECONDS), ...(after ? { after } : {}) })}`,
      { signal, timeoutMs: WANTED_REQUEST_TIMEOUT_MS },
    ).then(parseWantedStatus),
  updateUsername: (username: string) =>
    request<void>('/users/me/username', {
      method: 'PATCH',
      body: JSON.stringify({ username }),
    }),
  updatePrivacy: (hidden: boolean) =>
    request<void>('/profile/hidden', {
      method: 'PATCH',
      body: JSON.stringify({ hidden }),
    }),
  updateSocialEmails: (socialEmails: boolean) =>
    request<void>('/profile/notifications', {
      method: 'PATCH',
      body: JSON.stringify({ socialEmails }),
    }),
  updateInterests: (ids: number[]) =>
    request<void>('/users/me/interests', {
      method: 'PATCH',
      body: JSON.stringify({ ids }),
    }),
  updateFluentLanguages: (langCodes: string[]) =>
    request<void>('/users/me/langs/fluent', {
      method: 'PUT',
      body: JSON.stringify({ langCodes }),
    }),
  /** One of the pictures the clients ship. Nothing is uploaded anywhere. */
  chooseAvatar: (avatarUrl: string) =>
    request<void>('/profiles/me/avatars/default', {
      method: 'PATCH',
      body: JSON.stringify({ avatarUrl }),
    }),
  resetAvatar: () => request<void>('/profiles/me/avatars/current', { method: 'PATCH' }),
  updateLearner: (language: string, updates: { active?: boolean; level?: CefrLevel; variety?: string }) =>
    request<Learner>(`/learners/${language}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }),
  addLearner: (language: string, cefrLevel: CefrLevel) =>
    request<Learner[]>('/learners', {
      method: 'POST',
      body: JSON.stringify({ data: [{ language, cefrLevel }] }),
    }),
  deleteLearner: (language: string) =>
    request<void>(`/learners/${language}`, { method: 'DELETE' }),
  activeLanguagePolicy: () => request<ActiveLanguagePolicy>('/learners/active-language-policy'),
  keepOnDowngrade: (language: string) =>
    request<ActiveLanguagePolicy>('/learners/keep-on-downgrade', {
      method: 'PUT',
      body: JSON.stringify({ language }),
    }),
  rhythm: (today: string) => request<Rhythm>(`/learning/rhythm?today=${today}`),
  setRhythmTarget: (language: string, target: WeeklyTarget) =>
    request<void>('/learning/rhythm/target', {
      method: 'PUT',
      body: JSON.stringify({ language, target }),
    }),
  recordActivity: (activity: LearningActivity) =>
    request<void>('/learning/activity', { method: 'POST', body: JSON.stringify(activity) }),
  learningStats: (language: string) => request<LearningStats>(`/learning/stats/${language}`),
  bookshelf: (language: string) =>
    request<Bookshelf>(`/books/language/${language}?includeTranslations=true`),
  following: () => request<string[]>('/books/author-follows'),
  followAuthor: (person: string, follow: boolean) =>
    request<void>(`/books/author-follows/${encodeURIComponent(person)}`, { method: follow ? 'PUT' : 'DELETE' }),
  gameBooks: () => publicRequest<{ workSlug: string; title: string; author: string; language: string; translations?: string[] }[]>('/public/summaries'),
  gameGuide: (work: string, language?: string) => publicRequest<{
    book: { title: string };
    chapters: { recap: string }[];
    characters?: { label: string; explanation: string }[];
  }>(`/public/summaries/${encodeURIComponent(work)}${language ? '/' + encodeURIComponent(language) : ''}`),
  directory: () => publicRequest<Directory>('/public/library'),
  coverArt: () => publicRequest<unknown>('/public/covers').then(parseCoverArt),
  publicBooks: () =>
    publicRequest<BookSummary[]>('/public/books'),
  book: (bookId: string, language: string) =>
    request<BookDetails>(`/books/${bookId}/language/${language}`),
  bookInfo: (bookId: string) => request<BookMiniDetails>(`/books/${bookId}`),
  // Published editions are public by slug: a guest reads them without a token, a member the same way.
  publicBook: (editionSlug: string) => publicRequest<BookDetails>(`/public/books/${encodeURIComponent(editionSlug)}`),
  publicPassage: (slug: string, chapter: number, text: string) =>
    publicRequest<{ book: BookDetails; chapter: string; text: string }>(
      `/public/books/${encodeURIComponent(slug)}/chapters/${chapter}/passage?text=${encodeURIComponent(text)}`),
  publicBookText: async (editionSlug: string) => {
    const response = await fetchWithTimeout(`${config.apiBaseUrl}/public/books/${encodeURIComponent(editionSlug)}/text`);
    if (!response.ok) throw new ApiError(t('Could not load this book'), response.status);
    return response.text();
  },
  publicParallelEditionText: async (editionSlug: string, companionSlug: string) => {
    const response = await fetchWithTimeout(`${config.apiBaseUrl}${parallelEditionPath(editionSlug, companionSlug)}`);
    if (!response.ok) throw new ApiError(await responseError(response), response.status);
    return response.text();
  },
  /**
   * The report button. Open to guests, who leave an email; a signed-in reader sends the usual
   * bearer token, which the backend honours on /public paths, so the account address is used.
   */
  reportRights: (editionSlug: string, report: RightsReportRequest) => {
    const path = `/public/books/${encodeURIComponent(editionSlug)}/rights-reports`;
    return auth.currentUser
      ? request<RightsReportReceipt>(path, { method: 'POST', body: JSON.stringify(report) })
      : publicPost<RightsReportReceipt>(path, report);
  },
  /**
   * Every notable book, metadata only; open to guests. Each hit's state depends on the reader's
   * country. With a language, a hit also says how many want it there and, for a signed-in reader
   * (bearer token, honoured on /public paths), whether they do.
   */
  catalogSearch: (query: string, language?: string, limit = 20) => {
    const path = `/public/catalog/search?q=${encodeURIComponent(query)}&limit=${limit}${language ? `&language=${encodeURIComponent(language)}` : ''}`;
    return (auth.currentUser ? request<unknown>(path) : publicRequest<unknown>(path)).then(parseCatalogHits);
  },
  /**
   * Public Domain Day: the best-known works that become free on 1 January of `year`. Open to
   * guests; like search, a language and a signed-in reader's token add the want counts.
   */
  comingFree: (year: number, language?: string, limit = 12) => {
    const path = `/public/catalog/coming-free?year=${year}&limit=${limit}${language ? `&language=${encodeURIComponent(language)}` : ''}`;
    return (auth.currentUser ? request<unknown>(path) : publicRequest<unknown>(path)).then(parseCatalogHits);
  },
  /** Where and when one work is free to read, country by country: the unlock list (W7). Open to guests. */
  workUnlocks: (catalogWorkId: string) =>
    publicRequest<unknown>(`/public/catalog/works/${encodeURIComponent(catalogWorkId)}/unlocks`).then(parseWorkUnlocks),
  /** "I want this": idempotent; 409 with a message when the work is under copyright or already on the shelf in that language. */
  wantBook: (catalogWorkId: string, language: string) =>
    request<unknown>('/books/wants', { method: 'POST', body: JSON.stringify({ catalogWorkId, language }) }).then(parseWantReceipt),
  /** Takes a want back, silently. */
  withdrawWant: (catalogWorkId: string, language: string) =>
    request<void>(`/books/wants/${encodeURIComponent(catalogWorkId)}/${encodeURIComponent(language)}`, { method: 'DELETE' }),
  /** The Wanted page: everyone's queue, or only the rows this reader wants. */
  wanted: (mine: boolean) => request<unknown>(`/books/wanted?mine=${mine}`).then(parseWantedQueue),
  bookChapters: (editionSlug: string) =>
    publicRequest<unknown>(`/public/books/${encodeURIComponent(editionSlug)}/chapters`).then(parseChapterEnrichments),
  bookChapterVocabulary: (editionSlug: string, sequence: number) =>
    publicRequest<unknown>(`/public/books/${encodeURIComponent(editionSlug)}/chapters/${sequence}/vocabulary`)
      .then(value => parseChapterVocabulary(value, sequence)),
  bookText: async (bookId: string) => {
    const response = await authorizedFetch(`/books/${bookId}/text`);
    if (!response.ok) throw new ApiError(t('Could not load this book'), response.status);
    return response.text();
  },
  parallelText: async (bookId: string, language: string) => {
    const response = await authorizedFetch(`/books/${bookId}/parallel/${language}`);
    if (!response.ok) throw new ApiError(await responseError(response), response.status);
    return response.text();
  },
  parallelEditionText: async (editionSlug: string, companionSlug: string) => {
    const response = await authorizedFetch(parallelEditionPath(editionSlug, companionSlug));
    if (!response.ok) throw new ApiError(await responseError(response), response.status);
    return response.text();
  },
  saveProgress: (bookId: string, percentage: number, place: ReadingPlace | null = null) =>
    request<void>(`/books/${bookId}/progress?percentage=${Math.round(percentage)}${place ? `&chapter=${place.chapter}` : ''}`, {
      method: 'POST',
    }),
  restAsked: (bookId: string) => request<{ asked: boolean }>(`/books/${bookId}/rest`),
  askForRest: (bookId: string) => request<{ asked: boolean }>(`/books/${bookId}/rest`, { method: 'PUT' }),
  takeBackRest: (bookId: string) => request<{ asked: boolean }>(`/books/${bookId}/rest`, { method: 'DELETE' }),
  deleteProgress: (bookId: string) =>
    request<void>(`/books/${bookId}/progress`, { method: 'DELETE' }),
  setFavorite: (bookId: string, language: string, favorite: boolean) =>
    request<void>(`/books/${bookId}/language/${language}/favorite`, {
      method: favorite ? 'POST' : 'DELETE',
    }),
  translationOrders: () => request<TranslationOrder[]>('/books/orders'),
  translationQuota: () => request<TranslationRequestQuota>('/books/orders/quota'),
  requestTranslation: (bookId: string, language: string) =>
    request<TranslationOrder>(`/books/${bookId}/language/${language}/orders`, { method: 'POST' }),
  withdrawTranslation: (bookId: string, language: string) =>
    request<void>(`/books/${bookId}/language/${language}/orders`, { method: 'DELETE' }),
  cards: (language: string) => request<LearningCard[]>(`/cards/lang/${language}`),
  recordEncounter: async (observation: Observation) => {
    const entries = observation.entries.filter(entry => entry.trim() && entry.length <= 255);
    for (let i = 0; i < entries.length; i += 50) {
      await request<void>('/encounters', { method: 'POST', body: JSON.stringify({...observation,
        entries: entries.slice(i, i + 50), context: observation.context?.slice(0, 2000), bookTitle: observation.bookTitle?.slice(0, 500)}) });
    }
  },
  wordHistory: (language: string, entry: string, offset: number) =>
    request<HistoryPage>(`/encounters/${encodeURIComponent(language)}?${new URLSearchParams({...entry && {entry}, offset: String(offset)})}`),
  reviewSummary: (language: string) => request<ReviewSummary>(`/review/summary/${language}`),
  fluencyReviews: (language: string, bridge: string) =>
    request<FluencyReview[]>(`/fluency/${language}/reviews?bridge=${bridge}`),
  forgetFluencyReview: (language: string, id: string) =>
    request<void>(`/fluency/${language}/reviews/${id}`, {method: 'DELETE'}),
  fluencyPrompts: (language: string, bridge: string) =>
    request<{exercises: FluencyExercise[]}>(`/fluency/${language}/prompts?bridge=${bridge}`, {method: "POST"}, 35_000),
  fluencyFeedback,
  dailyRead: (language: string) =>
    request<DailyShelf>(`/daily-reads/${language}?offset=${-new Date().getTimezoneOffset()}`),
  // Studio may spend up to 25 seconds trying another provider. Only creation needs the extra time.
  createDailyRead: (language: string, queue: boolean) =>
    request<Issue>(`/daily-reads/${language}?offset=${-new Date().getTimezoneOffset()}&queue=${queue}`, {method: 'POST'}, 35_000),
  dailyHistory: (language: string, saved: boolean, before?: string) =>
    request<DailyHistory>(`/daily-reads/${language}/history?saved=${saved}${before ? '&before=' + before : ''}`),
  openDailyRead: (language: string, id: string) => request<Issue>(`/daily-reads/${language}/${id}`),
  bookmarkDailyRead: (language: string, id: string, saved: boolean) =>
    request<void>(`/daily-reads/${language}/${id}/bookmark?saved=${saved}`, {method: 'PUT'}),
  decks: (language: string) => request<Library>(`/study-decks/${language}`),
  deckCount: (language: string, rules: Rules, signal?: AbortSignal) =>
    request<{ words: number; meanings: number }>(`/study-decks/${language}/count`, {
      method: 'POST', body: JSON.stringify({ rules }), signal,
    }),
  deckPage: (language: string, fluent: string, rules: Rules, offset: number) =>
    request<DeckPage>(`/study-decks/${language}/search`, {
      method: 'POST', body: JSON.stringify({ fluent, rules, offset }),
    }),
  saveDeck: (language: string, { id, title, rules }: Deck) =>
    request<Deck>(`/study-decks/${language}${id ? '/' + id : ''}`, {
      method: id ? 'PUT' : 'POST', body: JSON.stringify({ title, rules }),
    }),
  deleteDeck: (language: string, id: string) =>
    request<void>(`/study-decks/${language}/${id}`, { method: 'DELETE' }),
  reviewBooks: (language: string) => request<ReviewBook[]>(`/review/books/${language}`),
  bookWords: (language: string, bookId: string) => request<BookWord[]>(`/review/books/${language}/${bookId}`),
  startReview: (language: string, bookId?: string) =>
    request<ReviewSession>(bookId ? `/review/books/${language}/${bookId}/sessions` : `/review/sessions/${language}`, { method: 'POST' }),
  answerReview: (
    sessionId: string,
    itemId: string,
    answer: { promptId: string; answer: string; hintsOpened: string[]; revealed: boolean },
  ) =>
    request<ReviewAnswer>(`/review/sessions/${sessionId}/items/${itemId}/answer`, {
      method: 'POST',
      body: JSON.stringify(answer),
    }),
  reviewResult: (sessionId: string) =>
    request<ReviewSessionResult>(`/review/sessions/${sessionId}/result`),
  markReviewMistype: (eventId: string) =>
    request<void>(`/review/events/${eventId}/mistype`, { method: 'POST' }),
  reencounterReviewItem: (itemId: string) =>
    request<void>(`/review/leeches/${itemId}/reencounter`, { method: 'POST' }),
  card: (cardId: string) => request<LearningCard>(`/cards/${cardId}`),
  createCard: (draft: CardDraft) =>
    request<void>('/cards', {
      method: 'POST',
      body: JSON.stringify(draft),
    }),
  updateCard: (
    cardId: string,
    language: string,
    updates: Partial<Omit<CardDraft, 'language' | 'learnt'>> & {
      deletedTranslationsIds?: string[];
      deletedExamplesIds?: string[];
    },
  ) =>
    request<void>('/cards', {
      method: 'PUT',
      body: JSON.stringify({ id: cardId, language, ...updates }),
    }),
  deleteCard: (cardId: string) => request<void>(`/cards/${cardId}`, { method: 'DELETE' }),
  createCardgameRoom: (seats: number) =>
    request<{id: string}>('/cardgame/rooms', {method: 'POST', body: JSON.stringify({seats})}),
  cardgameRoom: (id: string) =>
    request<{
      status: 'LOBBY' | 'ACTIVE' | 'FINISHED'; seats: number;
      players: {seat: number; username: string}[];
      result: {winners: number[]; reason: string; levels?: number[]} | null;
    }>(`/cardgame/rooms/${encodeURIComponent(id)}`),
  publicCardQuiz: (id: string, round: number) =>
    publicRequest<QuizQuestion | undefined>(`/public/shares/cards/${encodeURIComponent(id)}/quiz?round=${round}`),
  publicSharedCard: (publicId: string) => publicRequest<SharedCardView>(`/public/shares/cards/${publicId}`),
  publicSharedDeck: (shareId: string) =>
    publicRequest<SharedDeckView>(`/public/shares/decks/${encodeURIComponent(shareId)}`),
  sharedCardViewer: (publicId: string) =>
    request<SharedLinkViewerStatus>(`/shares/cards/${publicId}/viewer`),
  sharedDeckViewer: (shareId: string) =>
    request<SharedLinkViewerStatus>(`/shares/decks/${encodeURIComponent(shareId)}/viewer`),
  addSharedCard: (publicId: string) =>
    request<AddedWordsResult>(`/shares/cards/${publicId}/words`, { method: 'POST' }),
  addFromSharedDeck: (shareId: string, wordIds: string[]) =>
    request<AddedWordsResult>(`/shares/decks/${encodeURIComponent(shareId)}/words`, {
      method: 'POST',
      body: JSON.stringify({ wordIds }),
    }),
  notifications: () => request<AppNotification[]>('/notifications'),
  markAllNotificationsRead: () =>
    request<void>('/notifications/read', { method: 'PATCH' }),
  markNotificationRead: (id: string) =>
    request<void>(`/notifications/${id}/read`, { method: 'PATCH' }),
  markNotificationUnread: (id: string) =>
    request<void>(`/notifications/${id}/unread`, { method: 'PATCH' }),
  deleteNotification: (id: string) =>
    request<void>(`/notifications/${id}`, { method: 'DELETE' }),
  friends: () => request<RelatedUserSummary[]>('/relationships'),
  blockedUsers: () => request<RelatedUserSummary[]>('/relationships/blocked'),
  sentFriendRequests: () =>
    request<RelatedUserSummary[]>('/relationships/requests/sent'),
  receivedFriendRequests: () =>
    request<RelatedUserSummary[]>('/relationships/requests/received'),
  searchUsers: (username: string) =>
    request<PublicUserSummary[]>(
      `/relationships/search/all?username=${encodeURIComponent(username)}`,
    ),
  userProfile: (id: string) => request<UserProfile>(`/profile/${id}`),
  publicUserProfile: (id: string) => publicRequest<UserProfile>(`/public/profiles/${id}`),
  requestFriendship: (recipientId: string) =>
    request<UserProfile>('/relationships', {
      method: 'POST',
      body: JSON.stringify({ recipientId }),
    }),
  manageRelationship: (relationshipId: string, action: RelationshipAction) =>
    request<UserProfile>(`/relationships/${relationshipId}`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    }),
  blockUser: (id: string) =>
    request<UserProfile>(`/relationships/block/${id}`, { method: 'POST' }),
  customerPortal: () =>
    request<{ sessionUrl: string }>('/subscriptions/portal', { method: 'POST' }),
  deleteAccount: () => request<void>('/auth/me', { method: 'DELETE' }),
};
