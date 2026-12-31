import { InlineTranslation } from '@/components/inline-translation';
import { LoadingMark } from '@/components/loading-mark';
import { ContextPreview } from '@/components/context-preview';
import { WordHistory } from '@/components/word-history';
import { randomUUID } from 'expo-crypto';
import { newlyVisible, visibleWordsScript } from '@/src/encounters';
import { Connections } from '@/components/book-connections';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { getLocales } from 'expo-localization';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  AppState,
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { ReaderWordHeading } from '@/components/reader-word-heading';
import { BrandMark } from '@/components/brand-mark';
import { EntryDraft } from '@/components/entry-draft';
import { AuthSheet, type AuthReason } from '@/components/auth-sheet';
import { GuestHeader } from '@/components/guest-header';
import { RestAsk } from '@/components/rest-ask';
import { PaywallModal, type PaywallContext } from '@/components/paywall-modal';
import { BookGames } from '@/components/book-games';
import { readerStory } from '@/src/book-games';
import { BookPractice, useBookWords } from '@/components/book-words';
import { savedSequence } from '@/src/book-words';
import { Sheet } from '@/components/sheet';
import { UnavailableInCountry } from '@/components/unavailable-in-country';
import { Button, SectionLabel } from '@/components/ui';
import { WordContextAction } from '@/components/word-context-action';
import { api, ApiError } from '@/src/api';
import { GoogleTranslateCredit } from '@/components/google-translate-credit';
import { abbreviationsAroundScript } from '@/src/abbreviation-around';
import { analytics, trackBookProgress, trackFirst } from '@/src/analytics';
import { useOnline } from '@/src/use-online';
import { useAuth } from '@/src/auth-context';
import { restInOriginal } from '@/src/book-sample';
import { isUnavailableInCountry } from '@/src/http-errors';
import type { ReadingVisit } from '@/src/reading-visit';
import { ReadingProgressSync } from '@/src/reading-progress';
import { createCardDraft } from '@/src/card-utils';
import {
  entryPhase,
  initialSenseIndex,
  missCopy,
  normalizedLookupEntry,
  senseMeanings,
  wantedLater,
  wantedNext,
  wantedObservation,
  wantedPauseMs,
  wantedPolls,
  type DiscoverLookup,
  type DiscoverWantedStatus,
  WANTED_POLL_LIMIT_MS,
} from '@/src/discover';
import { senseMarks } from '@/src/entry-shape';
import { usePlainLetters } from '@/src/said';
import { lightImpact, successHaptic } from '@/src/haptics';
import { languageName } from '@/src/languages';
import { freeSavedItemLimit } from '@/src/limits';
import { downloadedBooks, readDownloadedBook } from '@/src/offline-books';
import { guestTranslationLanguage, readGuestProgress, writeGuestLastRead, writeGuestProgress } from '@/src/guest';
import { useNotice } from '@/src/notice-context';
import { faceStacks, readerFaceCss } from '@/src/reader-fonts';
import {
  defaultReaderSettings,
  loadReaderSettings,
  parallelModes,
  visibleParallelMode,
  readerFaces,
  saveReaderSettings,
  type ReaderSettings,
} from '@/src/reader-settings';
import { colors as lightColors, createThemedStyles, darkColors, fonts, titleLineHeight, shadows, useTheme } from '@/src/theme';
import type { BookEditionVariant, Bookshelf } from '@/src/types';
import { useLearningActivity } from '@/src/use-activity';
import { isUuid } from '@/src/uuid';
import { editionCode, editionName, editionTypeLabel, loadCompanionChoice, noCompanion, saveCompanionChoice } from '@/src/reader-companion';
import { paragraphControls, provideOriginal } from '@/src/reader-original';
import { captureLevelScript, replaceLevelScript, restoreLevelScript } from '@/src/reader-level';
import { chooseCompanion, companionEditions, readingLevels, swapReaderParams } from '@/src/reader-editions';
import { parallelModeScript, parallelScript } from '@/src/reader-parallel';
import { glossScript } from '@/src/reader-gloss';
import ChatShareSheet from '@/components/chat-share-sheet';
import { passagePath } from '@/src/chat-embed';
import { config } from '@/src/config';
import { PASSAGE_HIGHLIGHT, passageLookEndScript, passageLookRefreshScript, passageLookScript, passageOf } from '@/src/reader-passage';
import {
  chapterDiscoveryScript, chapterEndScript, chapterEnrichment, chapterHeaderScript, chapterJumpScript, chapterLevelRange,
  chapterNumber, parseReaderChapters, positionScript, storyStart, type ReaderChapter,
} from '@/src/reader-chapters';
import { chapterPlace, groupReaderChapters, groupTitle, placeTitle, type ChapterGroup } from '@/src/chapter-outline';
import {
  excerptParts, isSavedWord, passageSenseFirst, readerHighlight, readerLookupLanguage, savedLemmas, selectedWordStart, vocabularyLookup, vocabularySequence, vocabularyState,
  wordsAvailable, type ChapterVocabulary, type ReaderLookupSelection,
} from '@/src/reader-vocabulary';
import { useMeaningMode } from '@/components/meaning-mode';

const baseProgressScript = `
  (function () {
    let last = -1;
    function report() {
      const root = document.documentElement;
      const max = Math.max(1, root.scrollHeight - window.innerHeight);
      const atEnd = max > 1 && window.scrollY >= max - 1;
      const percentage = atEnd ? 100 : Math.max(0, Math.min(99.99, (window.scrollY / max) * 100));
      if (Math.abs(percentage - last) >= 0.01 || (percentage === 100 && last !== 100)) {
        last = percentage;
        window.ReactNativeWebView.postMessage(String(percentage));
      }
    }
    document.addEventListener('scroll', report, { passive: true });
    window.addEventListener('load', report);
  })();
`;

const selectionScript = `
  (function () {
    function wordAtPoint(x, y, target, language) {
      const caret = document.caretPositionFromPoint?.(x, y);
      const legacy = caret ? null : document.caretRangeFromPoint?.(x, y);
      const node = caret?.offsetNode ?? legacy?.startContainer;
      const offset = caret?.offset ?? legacy?.startOffset;
      if (!(node instanceof Text) || offset === undefined || !target.contains(node)) return;
      const words = new Intl.Segmenter(language || undefined, {granularity: 'word'}).segment(node.data);
      for (const index of [offset, offset - 1]) {
        if (index < 0) continue;
        const word = words.containing(index);
        if (!word?.isWordLike) continue;
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word.segment.length);
        if (Array.from(range.getClientRects()).some(rect => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom)) {
          return {word: word.segment, range, wider: abbreviationsAround(node.data, word.index, word.index + word.segment.length)};
        }
      }
    }
    ${abbreviationsAroundScript}
    function reportSelection(tapped, word, wider, tappedRange) {
      const selection = window.getSelection();
      const text = tapped ? (word || tapped.textContent.trim()) : (selection ? selection.toString().trim() : '');
      if (!text || (tapped ? text.length > 80 : Array.from(text).length > 2000)) {
        if (!tapped) window.ReactNativeWebView.postMessage(JSON.stringify({type: 'selection-cleared'}));
        return;
      }
      const range = tappedRange || (tapped ? document.createRange() : selection.getRangeAt(0));
      if (tapped && !tappedRange) range.selectNodeContents(tapped);
      let node = tapped || range.startContainer;
      if (node && node.nodeType === Node.TEXT_NODE) node = node.parentElement;
      // A word in companion text is looked up in the companion's language; the context is one edition's text only.
      const secondary = node?.closest?.('.almonium-secondary, .almonium-companion, .almonium-companion-paragraph, .almonium-demand');
      const companion = Boolean(secondary);
      const paragraph = secondary || node?.closest?.('p, h2, h3, li, blockquote');
      let context = text;
      let offset;
      if (paragraph && paragraph.contains(range.startContainer)) {
        function normalized(copy) {
          copy.querySelectorAll('.almonium-secondary, .almonium-companion, .almonium-demand').forEach(function (part) { part.remove(); });
          return copy.textContent.replace(/\\s+/g, ' ').trimStart();
        }
        const prefix = document.createRange();
        prefix.selectNodeContents(paragraph);
        prefix.setEnd(range.startContainer, range.startOffset);
        const full = normalized(paragraph.cloneNode(true)).trimEnd();
        const at = normalized(prefix.cloneContents()).length;
        let start = Math.max(0, Math.min(at - 200, full.length - 500));
        if (/[\\uDC00-\\uDFFF]/.test(full[start])) start++;
        context = full.slice(start, start + 500).replace(/[\\uD800-\\uDBFF]$/, '') || text;
        offset = at - start + context.slice(at - start).search(/[\\p{L}\\p{M}]/u);
      }
      const mark = node?.closest('[data-sense-id]');
      const section = node?.closest('section.chapter');
      const anchor = section?.contains(range.endContainer) ? section.querySelector('.chapter-title')?.id : undefined;
      const sameUnit = mark && (tapped || (mark.contains(selection.focusNode) && mark.textContent.trim() === text));
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'selection', manual: !tapped, text, context, offset, companion, wider, anchor,
        senseId: sameUnit ? mark.dataset.senseId : undefined }));
    }
    // A tapped piece of an expression other words come between ("turned the job down") lights every piece.
    // The page numbers such pieces within their paragraph; the sense alone cannot pair them.
    window.__almoniumLightExpression = function (mark) {
      document.querySelectorAll('.almonium-piece').forEach(function (piece) { piece.classList.remove('almonium-piece'); });
      const unit = mark && mark.dataset.senseUnit;
      const block = unit ? mark.closest('p, h2, h3, li, blockquote') : null;
      if (!block) return;
      const pieces = Array.from(block.querySelectorAll('[data-sense-unit]')).filter(function (piece) {
        return piece.dataset.senseUnit === unit && piece.dataset.senseId === mark.dataset.senseId;
      });
      if (pieces.length > 1) pieces.forEach(function (piece) { piece.classList.add('almonium-piece'); });
    };
    document.addEventListener('click', function (event) {
      const mark = event.target.closest?.('[data-sense-id]');
      const target = event.target;
      if (!target.closest?.('p, h2, h3, li, blockquote') || target.closest('.almonium-gloss, .almonium-character, .seg-pair, .aligned-sentence, [data-almonium-block]:not(.showing-original), a, button') || window.getSelection()?.toString().trim()) return;
      if (Date.now() - lastSelection < 350) return;
      window.__almoniumLightExpression(mark);
      if (mark) reportSelection(mark);
      else if (Intl.Segmenter) {
        const tapped = wordAtPoint(event.clientX, event.clientY, target, document.documentElement.lang);
        if (tapped) reportSelection(target, tapped.word, tapped.wider, tapped.range);
        else window.__almoniumOriginal?.toggle(target.closest('[data-group]'));
      }
    });
    let lastSelection = 0;
    document.addEventListener('selectionchange', function () {
      lastSelection = Date.now();
      clearTimeout(window.__almoniumSelectionTimer);
      window.__almoniumSelectionTimer = setTimeout(reportSelection, 60);
    });
  })();
`;

function appearanceScript(settings: Omit<ReaderSettings, 'parallel'>, fontCss: string, progress: number) {
  const night = settings.theme === 'night';
  const background = night ? darkColors.canvas : lightColors.canvas;
  const foreground = night ? darkColors.ink : lightColors.ink;
  const muted = night ? darkColors.muted : lightColors.muted;
  const metadata = night ? darkColors.metadata : lightColors.metadata;
  const line = night ? darkColors.border : lightColors.border;
  const surface = night ? darkColors.surface : lightColors.surface;
  const tint = night ? darkColors.highlight : lightColors.highlight;
  const accent = night ? darkColors.primary : lightColors.primary;
  const companion = night ? darkColors.companion : lightColors.companion;
  const sans = faceStacks.plex;
  return `
    (function () {
      let style = document.getElementById('almonium-reader-style');
      if (!style) {
        style = document.createElement('style');
        style.id = 'almonium-reader-style';
        document.head.appendChild(style);
      }
      style.textContent = \`
        ${fontCss}
        html, body { background: ${background} !important; color: ${foreground} !important; }
        body {
          margin: 0 auto !important;
          padding: 28px 22px 120px !important;
          max-width: 720px !important;
          font-family: ${faceStacks[settings.face]} !important;
          font-size: ${settings.fontSize}px !important;
          line-height: 1.65 !important;
        }
        p { margin: 0 0 1.1em !important; }
        img { max-width: 100% !important; height: auto !important; }
        /* A scene break: three centred marks with room around them, as on the web. */
        hr { overflow: visible !important; height: auto !important; margin: 1.6em 0 !important; border: 0 !important; background: none !important; color: ${metadata} !important; line-height: 1 !important; text-align: center !important; }
        hr::after { content: '* * *'; word-spacing: .9em; }
        /* The author's dotted line, a silence or time that passes: not a scene break. */
        hr.dots::after { content: '. . . . . . . . .'; word-spacing: .35em; }
        a { color: ${lightColors.primary} !important; }
        /* Alignment is invisible until asked for: sentence spans have no paint at rest. */
        .almonium-secondary { display: none !important; }
        body.almonium-side { max-width: 1100px !important; }
        .almonium-side [data-almonium-block] > .seg-pair {
          display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px;
          align-items: start; overflow-wrap: anywhere;
        }
        .almonium-side .seg-pair > .almonium-secondary { display: block !important; color: ${companion}; }
        .aligned-sentence, .segment, .almonium-companion { background: none; outline: none !important; -webkit-tap-highlight-color: transparent; }
        .almonium-lit, .almonium-piece { background: ${tint}; -webkit-box-decoration-break: clone; box-decoration-break: clone; border-radius: 2px; padding: 1px 0; }
        .almonium-selected { border-bottom: 2px solid ${accent}; }
        /* The sentence a visit came to look at: the lit tint, painted over a range so the markup is left alone. */
        ::highlight(${PASSAGE_HIGHLIGHT}) { background-color: ${tint}; color: inherit; }
        .paragraph-level { display: inline-grid; place-items: center; padding: 0; margin-inline-start: 4px; height: 1.65em;
          min-width: 44px; vertical-align: middle; color: ${metadata}; background: none; border: 0; font: inherit; user-select: none; }
        .paragraph-level::after { content: attr(data-code) ' ↔'; font: 500 12px ${sans}; white-space: nowrap; }
        .paragraph-level:disabled { opacity: .5; }
        .showing-original { background: ${tint}; border-radius: 4px; }
        .showing-original .paragraph-level { color: ${accent}; }
        .almonium-gloss { border-bottom: 1px dotted ${accent}; cursor: pointer; }
        .almonium-character { border-bottom: 1px solid ${accent}; cursor: pointer; }
        .almonium-gloss:focus, .almonium-character:focus { background: ${tint}; outline: none; }
        .almonium-head { margin-bottom: 0 !important; }
        .almonium-demand { margin: 0.45em 0 1.1em; }
        /* A paragraph split around the block continues under it, so the gap is a line's, not a paragraph's. */
        .almonium-demand.almonium-split { margin-bottom: 0.5em; }
        .almonium-demand-inner { font-size: 0.82em; line-height: 1.55; color: ${muted}; padding-left: 14px; border-left: 2px solid ${line}; }
        .almonium-mixed { line-height: 1.75 !important; }
        .almonium-companion { font-size: 0.84em; color: ${companion}; }
        p.almonium-companion-paragraph { font-size: 0.84em; color: ${companion}; margin-top: -0.6em !important; }
        .almonium-chapter-head { margin: -0.3em 0 1.5em; }
        .almonium-chapter-meta { font-family: ${sans}; font-size: 12px; letter-spacing: 0.3px; color: ${metadata}; margin-bottom: 8px; }
        .almonium-chapter-desc { color: ${muted} !important; font-size: 0.88em !important; line-height: 1.5 !important; margin: 0 !important; }
        .almonium-chapter-end { margin: 2.4em 0 3em; padding-top: 1.4em; border-top: 1px solid ${line}; font-family: ${sans}; }
        .almonium-words-title { font-size: 15px; font-weight: 600; color: ${foreground}; }
        .almonium-words-note { font-size: 13px; line-height: 1.45; color: ${muted}; margin: 4px 0 8px; }
        .almonium-word { display: block; width: 100%; text-align: left; background: none; border: 0; border-top: 1px solid ${line}; padding: 12px 0; margin: 0; color: ${foreground}; font: inherit; }
        .almonium-word-head { display: flex; align-items: baseline; gap: 10px; }
        .almonium-word-lemma { font-family: ${faceStacks.literata}; font-size: 18px; }
        .almonium-word-surface { font-family: ${sans}; font-size: 12px; color: ${metadata}; }
        .almonium-word-excerpt { font-size: 13.5px; line-height: 1.5; color: ${muted}; margin-top: 4px; }
        .almonium-word-excerpt mark { background: ${tint}; color: inherit; border-radius: 3px; padding: 0 2px; }
        .almonium-words-all { display: block; background: none; border: 0; padding: 12px 0; margin: 0; color: ${accent}; font: inherit; font-size: 14px; font-weight: 600; }
        .almonium-next { display: block; width: 100%; text-align: left; margin-top: 1.4em; padding: 16px 18px; border: 1px solid ${line}; border-radius: 20px; background: ${surface}; color: ${foreground}; font: inherit; }
        .almonium-next-meta { font-family: ${sans}; font-size: 12px; color: ${metadata}; }
        .almonium-next-title { font-family: ${faceStacks.literata}; font-size: 20px; margin-top: 4px; }
        .almonium-next-desc { font-size: 13.5px; line-height: 1.5; color: ${muted}; margin-top: 6px; }
      \`;
      document.documentElement.style.background = '${background}';
      setTimeout(function () {
        // A sentence being looked at stays in view; otherwise the page goes back to the kept place.
        if (window.__almoniumLook) { window.__almoniumLook.show(); return; }
        const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        window.__almoniumScrollReset = true;
        window.scrollTo(0, max * ${Math.max(0, Math.min(100, progress)) / 100});
      }, 250);
      true;
    })();
  `;
}

/** The chrome floats over the page, so the text starts under it and a chapter jump lands below it. */
function layoutScript(top: number, bottom: number) {
  const above = Math.max(0, Math.round(top));
  const below = Math.max(0, Math.round(bottom));
  return `
    (function () {
      if (!document.head) return;
      let style = document.getElementById('almonium-reader-layout');
      if (!style) { style = document.createElement('style'); style.id = 'almonium-reader-layout'; }
      style.textContent = 'body { padding-top: ${above + 20}px !important; padding-bottom: ${below + 48}px !important; } .chapter-title, h1, h2 { scroll-margin-top: ${above + 12}px; }';
      document.head.appendChild(style);
      true;
    })();
  `;
}

function readerHtml(content: string) {
  if (/<html[\s>]/i.test(content)) return content;
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" /></head><body>${content}</body></html>`;
}

// A new source prop navigates a WebView. Keep its first document for the lifetime of this presentation.
const BookSurface = React.forwardRef<WebView, React.ComponentProps<typeof WebView> & { text: string }>(
  function BookSurface({ text, ...props }, ref) {
    const [source] = useState(() => ({ html: readerHtml(text) }));
    return <WebView ref={ref} {...props} source={source} />;
  },
);

const finishedKey = (bookId: string) => `almonium:finished:${bookId}`;

export default function ReaderScreen() {
  const { t } = useTranslation();
  const { colors, isDark, ready: themeReady, reduceMotion } = useTheme();
  const styles = useStyles();
  const params = useLocalSearchParams<{ bookId: string; language?: string; title?: string; parallel?: string; slug?: string; chapter?: string; passage?: string }>();
  const [activeLevel, setActiveLevel] = useState<{ id: string; slug: string }>();
  const switching = useRef<{ chapter: number; place: string } | null>(null);
  const bookId = activeLevel?.id ?? params.bookId;
  const validBookId = isUuid(bookId);
  const { firebaseUser, profile, loading: authLoading } = useAuth();
  // Without an account the same reader opens the public edition by slug: everything reads, keeping asks.
  const guest = !authLoading && !firebaseUser;
  const slug = activeLevel?.slug ?? params.slug;
  const canOpen = validBookId && !authLoading && (guest ? Boolean(slug) : true);
  // Sign-in is a sheet over the reader; what it was opened for runs once the account exists.
  const [auth, setAuth] = useState<AuthReason | null>(null);
  const showNotice = useNotice();
  const afterAuth = useRef<(() => void) | null>(null);
  // A guest who signs in mid-book keeps the place: it goes to the account instead of the server's zero.
  const carried = useRef<number | null>(null);
  const wasGuest = useRef(false);
  // A chapter asked for by the book page: jumped to once the headings are known, instead of the kept place.
  const startChapter = useRef<number | null>(/^\d+$/.test(params.chapter ?? '') ? Number(params.chapter) : null);
  // A sentence asked for with the chapter (a book example in Lookup): the chapter opens on it, tinted. That is a
  // look, not reading: until the reader scrolls a screen away or goes to another chapter, the place is neither
  // kept on this phone nor sent to the server, and the end of the book does not finish it.
  const startPassage = useRef<string | null>(startChapter.current === null ? null : passageOf(params.passage ?? '') || null);
  const looking = useRef(startPassage.current !== null);
  const queryClient = useQueryClient();
  const webView = useRef<WebView>(null);
  const sync = useMemo(
    () => (validBookId && firebaseUser ? new ReadingProgressSync(bookId, firebaseUser.uid) : null),
    [bookId, validBookId, firebaseUser],
  );
  const [progress, setProgress] = useState<number | null>(null);
  const progressRef = useRef(0);
  const visit = sync?.visit;
  const opened = useRef<ReadingVisit | null>(null);
  function openReader() {
    if (!visit || opened.current === visit) return;
    opened.current = visit;
    visit.advance(progressRef.current);
    void api.openReader(bookId).then(seconds => {
      visit.seconds = seconds;
      void queryClient.invalidateQueries({ queryKey: ['bookshelf', firebaseUser?.uid] });
    }).catch(() => { if (opened.current === visit) opened.current = null; });
  }
  const [settings, setSettings] = useState<ReaderSettings>(defaultReaderSettings);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [fontCss, setFontCss] = useState('');
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [showingCast, setShowingCast] = useState(false);
  const [games, setGames] = useState<'contents' | 'finished'>();
  const [contentsVisible, setContentsVisible] = useState(false);
  const [wordsVisible, setWordsVisible] = useState(false);
  // The Words sheet follows the chapter being read until its arrows move it; null means follow.
  const [wordsChapterIndex, setWordsChapterIndex] = useState<number | null>(null);
  // Chapters in parts the reader opened or closed in the contents, by number; the rest open only where the reader is.
  const [toggledChapters, setToggledChapters] = useState<Record<number, boolean>>({});
  const [revealedChapter, setRevealedChapter] = useState<number | null>(null);
  const [currentChapter, setCurrentChapter] = useState(-1);
  const [endChapter, setEndChapter] = useState<number | null>(null);
  const endOnScreen = useRef<number | null>(null);
  const [chapters, setChapters] = useState<ReaderChapter[]>([]);
  const [chaptersReady, setChaptersReady] = useState(false);
  const [topHeight, setTopHeight] = useState(0);
  const [bottomHeight, setBottomHeight] = useState(0);
  const chromeShown = useRef(new Animated.Value(1)).current;
  const chromeState = useRef(true);
  const insets = useRef({ top: 0, bottom: 0 });
  const injectedEnds = useRef(new Map<number, string>());
  const [practiceSequence, setPracticeSequence] = useState<number>();
  const contentsScroll = useRef<ScrollView>(null);
  // The contents list's offset inside the sheet, and whether this opening has already scrolled to the current chapter.
  const contentsListTop = useRef(0);
  const contentsScrolled = useRef(false);
  const [paywallContext, setPaywallContext] = useState<PaywallContext | null>(null);
  const [highlight, setHighlight] = useState<ReturnType<typeof readerHighlight>>(null);
  const [selectedPassage, setSelectedPassage] = useState<string>();
  const [shareUrl, setShareUrl] = useState<string>();
  const [passage, setPassage] = useState<{ text: string; language: string } | null>(null);
  const [selection, setSelection] = useState<ReaderLookupSelection | null>(null);
  const [gloss, setGloss] = useState<{ quote: string; body: string; character: boolean } | null>(null);
  const [chosenSense, setChosenSense] = useState<number | null>(null);
  const [plainLetters] = usePlainLetters();
  const [savingWord, setSavingWord] = useState(false);
  const [wordSaved, setWordSaved] = useState(false);
  const [wordSaveError, setWordSaveError] = useState('');
  const [finished, setFinished] = useState(false);
  const finishedShown = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const night = settings.theme === 'night';

  const textQuery = useQuery({
    // A published edition's text is public by slug for guest and member alike, so signing in mid-book never reloads it.
    queryKey: slug ? ['public-book-text', slug] : ['book-text', firebaseUser?.uid, bookId],
    // Try storage before pausing a missing download until reconnect.
    networkMode: 'offlineFirst',
    queryFn: async () => (await readDownloadedBook(bookId)) ?? (slug ? api.publicBookText(slug) : api.bookText(bookId)),
    enabled: canOpen,
    staleTime: 10 * 60_000,
  });
  const infoQuery = useQuery({
    networkMode: 'offlineFirst',
    queryKey: guest ? ['public-book-info', slug] : ['book-info', firebaseUser?.uid, bookId],
    queryFn: async () => {
      if (guest) {
        const book = await api.publicBook(slug!);
        return { title: book.title, progressPercentage: await readGuestProgress(slug!), language: book.language, languageVariants: book.languageVariants };
      }
      try {
        return await api.bookInfo(bookId);
      } catch (error) {
        // A book its country may not open stays closed, downloaded copy or not.
        if (isUnavailableInCountry(error)) throw error;
        const downloaded = (await downloadedBooks()).find((book) => book.id === bookId);
        if (!downloaded) throw error;
        return {
          progressPercentage: downloaded.progressPercentage ?? 0,
          language: downloaded.language,
          languageVariants: [{ id: downloaded.id, language: downloaded.language, cefrLevel: downloaded.cefrLevel, sample: downloaded.sample }],
        };
      }
    },
    enabled: canOpen,
  });
  const sourceLanguage = infoQuery.data?.language ?? '';
  const variants = infoQuery.data?.languageVariants ?? [];
  const primaryEdition = variants.find(variant => variant.id === bookId);
  const levels = readingLevels(variants, bookId);
  const [levelVisible, setLevelVisible] = useState(false);
  const [levelBusy, setLevelBusy] = useState(false);
  const levelRequest = useRef<{ edition: BookEditionVariant; index: number } | null>(null);
  useEffect(() => () => { levelRequest.current = null; }, [bookId]);
  const primarySlug = primaryEdition?.editionSlug;
  const paragraphSource = primaryEdition?.editionType === 'adaptation'
    ? levels.find(edition => edition.editionSlug === primaryEdition.sourceEditionSlug) : undefined;
  // Only the first chapter of this level is here: its end asks for the rest, and the book is not finished by it.
  const sample = primaryEdition?.sample;
  const original = restInOriginal(variants, primaryEdition);
  // Chapters that can carry a list: processor anchors only. The arrows in the Words sheet walk these.
  const wordChapters = useMemo(() => chapters.filter(chapter => vocabularySequence(chapter)), [chapters]);
  const readingChapter = chapters[currentChapter] as ReaderChapter | undefined;
  const cast = readingChapter?.cast;
  const readingSequence = readingChapter ? vocabularySequence(readingChapter) : undefined;
  const wordsChapter = (wordsChapterIndex === null ? undefined : chapters[wordsChapterIndex])
    ?? (readingSequence ? readingChapter : wordChapters[0]);
  const wordsSequence = wordsChapter ? vocabularySequence(wordsChapter) : undefined;
  const vocabularyKey = (sequence: number | undefined) => ['book-chapter-vocabulary', firebaseUser?.uid, primarySlug, sequence];
  const vocabularyQuery = useQuery({
    queryKey: vocabularyKey(wordsSequence),
    queryFn: () => api.bookChapterVocabulary(primarySlug!, wordsSequence!),
    enabled: Boolean(wordsVisible && primarySlug && wordsSequence && !authLoading),
    staleTime: 0,
    retry: false,
  });
  const wordListState = vocabularyState(vocabularyQuery.data, vocabularyQuery.isPaused,
    vocabularyQuery.isError, vocabularyQuery.isFetching);
  // The chapter being read: its words go to the chapter end, and its status decides whether Words shows at all.
  const readingVocabularyQuery = useQuery({
    queryKey: vocabularyKey(readingSequence),
    queryFn: () => api.bookChapterVocabulary(primarySlug!, readingSequence!),
    enabled: Boolean(chaptersReady && primarySlug && readingSequence && !authLoading),
    staleTime: 10 * 60_000,
    retry: false,
  });
  const chaptersQuery = useQuery({
    queryKey: ['book-chapters', firebaseUser?.uid, primarySlug],
    queryFn: () => api.bookChapters(primarySlug!),
    enabled: Boolean(primarySlug && !authLoading),
    staleTime: 10 * 60_000,
    retry: false,
  });
  // Which companion this book opens with, remembered per book: a slug, "none", or null for the fluent-language default.
  const [companionChoice, setCompanionChoice] = useState<string | null | undefined>(undefined);
  const [companionVisible, setCompanionVisible] = useState(false);
  const companions = companionEditions(variants, bookId);
  const requestedCompanion = companionChoice ?? params.parallel;
  const companion = requestedCompanion === noCompanion ? undefined
    : chooseCompanion(variants, bookId, requestedCompanion, profile?.fluentLangs ?? []);
  const parallelLanguage = companion?.language;
  const wantsParallel = settings.parallel !== 'off' && Boolean(companion?.editionSlug && primarySlug);
  const { width, height } = useWindowDimensions();
  const safe = useSafeAreaInsets();
  const visibleMode = visibleParallelMode(settings.parallel, width, height);
  const parallelMode = parallelModes.find(mode => mode.value === visibleMode);
  const canStudyCompanion = guest || profile?.learners.some(learner => learner.active && learner.language === companion?.language);
  const parallelQuery = useQuery({
    queryKey: ['book-parallel-edition', primarySlug, companion?.editionSlug],
    queryFn: () => api.publicParallelEditionText(primarySlug!, companion!.editionSlug!),
    enabled: wantsParallel && !authLoading,
    staleTime: 10 * 60_000,
  });
  const parallelActive = wantsParallel && !(parallelQuery.isPaused && !parallelQuery.data);
  const swapParams = parallelActive && canStudyCompanion
    ? swapReaderParams(primaryEdition, companion, readingChapter?.anchor)
    : undefined;
  const lookupLanguage = readerLookupLanguage(selection, sourceLanguage);
  const translationLanguage = guest
    ? guestTranslationLanguage(getLocales().map((locale) => locale.languageTag), lookupLanguage)
    : profile?.fluentLangs.find((language) => language !== lookupLanguage) ?? (lookupLanguage === 'EN' ? 'UK' : 'EN');
  // True once the sheet has waited five minutes for an entry that is being written: it stops asking then.
  const [wordWaitOver, setWordWaitOver] = useState(false);
  const wordQueryKey = useMemo(
    () => ['discover', selection?.entry, selection?.senseId, lookupLanguage, translationLanguage, selection?.context, selection?.wordStart],
    [selection, lookupLanguage, translationLanguage],
  );
  const selectionQuery = useQuery({
    queryKey: wordQueryKey,
    queryFn: async () => {
      const result = await api.discover(selection!.entry, lookupLanguage, translationLanguage, selection!.context, true, selection!.senseId, false, selection!.wordStart);
      void trackFirst('first_lookup', profile?.id);
      return {...result, senses: passageSenseFirst(result.senses, selection?.senseId)};
    },
    enabled: Boolean(selection && lookupLanguage),
  });
  const meanings = useMeaningMode(selectionQuery.data, profile, selection);
  const wordAwaited = wantedPolls(selectionQuery.data);
  useEffect(() => {
    setWordWaitOver(false);
    if (!wordAwaited) return;
    const timer = setTimeout(() => setWordWaitOver(true), WANTED_POLL_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [selection, wordAwaited]);
  // While the entry is being written the sheet asks, quietly, how the writing stands, one held request after
  // another, and looks the word up again, once, when it is published.
  const wordWanted = selectionQuery.data?.wanted?.state;
  const wordWritten = wordWanted === 'WRITTEN';
  const wordInWriting = wordWanted === 'QUEUED' || wordWanted === 'WRITING';
  const { refetch: refetchWord } = selectionQuery;
  useEffect(() => {
    if (!selection || wordWaitOver) return;
    if (wordWritten) void refetchWord();
    if (!wordInWriting) return;
    const request = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = () => {
      const asked = Date.now();
      const after = wantedObservation(queryClient.getQueryData<DiscoverLookup>(wordQueryKey)?.wanted);
      const answered = (status: DiscoverWantedStatus | null) => {
        if (request.signal.aborted) return;
        if (status) queryClient.setQueryData<DiscoverLookup>(wordQueryKey, (word) => word && wantedNext(word, status));
        // Any other answer ends the waiting, and with it this effect.
        if (!status || status.state === 'QUEUED' || status.state === 'WRITING') {
          const next = wantedObservation(status);
          timer = setTimeout(ask, next && next !== after ? 0 : wantedPauseMs(status, Date.now() - asked));
        }
      };
      api.discoverWanted(selection.entry, lookupLanguage, request.signal, after).then(answered, () => answered(null));
    };
    ask();
    return () => {
      request.abort();
      clearTimeout(timer);
    };
  }, [selection, wordWritten, wordInWriting, wordWaitOver, lookupLanguage, wordQueryKey, queryClient, refetchWord]);
  const itemsQuery = useQuery({
    queryKey: ['cards', firebaseUser?.uid, sourceLanguage],
    queryFn: () => api.cards(sourceLanguage),
    enabled: Boolean(firebaseUser && sourceLanguage),
  });
  const activity = useLearningActivity('READ', guest ? null : sourceLanguage || null);
  const shelfBook = useMemo(() => {
    const shelf = queryClient.getQueryData<Bookshelf>(['bookshelf', firebaseUser?.uid, sourceLanguage]);
    return [...(shelf?.continueReading ?? []), ...(shelf?.available ?? []), ...(shelf?.favorites ?? [])].find(
      (book) => book.id === bookId,
    );
  }, [bookId, firebaseUser?.uid, queryClient, sourceLanguage]);

  useEffect(() => {
    setWordsChapterIndex(null);
    setWordsVisible(false);
    setContentsVisible(false);
    setHighlight(null);
    setPassage(null);
    setSelection(null);
    void AsyncStorage.getItem(finishedKey(bookId)).then((value) => {
      finishedShown.current = value === 'true';
    });
    // A companion named by the link (the book page's parallel row) becomes this book's remembered one.
    setCompanionVisible(false);
    if (activeLevel) return;
    setCompanionChoice(undefined);
    if (params.parallel) {
      setCompanionChoice(params.parallel);
      void saveCompanionChoice(bookId, params.parallel);
    } else {
      void loadCompanionChoice(bookId).then(stored => setCompanionChoice(stored));
    }
    // The link's choice is read once; the sheet owns it from here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  useEffect(() => {
    if (!themeReady) return;
    let active = true;
    void loadReaderSettings(isDark ? 'night' : 'paper').then((loaded) => {
      if (!active) return;
      setSettings(loaded);
      setSettingsLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [isDark, themeReady]);

  // A mode change is applied on the page; only a different companion reloads it.
  useEffect(() => {
    webView.current?.injectJavaScript(parallelModeScript(visibleMode));
  }, [visibleMode]);

  // The pieces of a tapped expression stay lit while its sheet is open.
  useEffect(() => {
    if (!selection) webView.current?.injectJavaScript('window.__almoniumLightExpression && window.__almoniumLightExpression(null); true;');
  }, [selection]);

  useEffect(() => {
    let active = true;
    void readerFaceCss(settings.face).then((css) => {
      if (active) setFontCss(css);
    });
    return () => {
      active = false;
    };
  }, [settings.face]);

  useEffect(() => {
    if (guest) { wasGuest.current = true; return; }
    if (!wasGuest.current || !firebaseUser) return;
    wasGuest.current = false;
    carried.current = progressRef.current;
    const pending = afterAuth.current;
    afterAuth.current = null;
    setAuth(null);
    if (pending) setTimeout(pending, 0);
  }, [firebaseUser, guest]);

  useEffect(() => {
    if (!infoQuery.data) return;
    if (activeLevel && carried.current === null) {
      if (sync) analytics.track('book_opened', { book_id: String(bookId) });
      return;
    }
    if (!sync) {
      // A guest's place is this phone's alone.
      progressRef.current = infoQuery.data.progressPercentage ?? 0;
      setProgress(progressRef.current);
      return;
    }
    let current = true;
    void sync.restorePending().then((pending) => {
      if (!current) return;
      const restored = carried.current ?? pending ?? infoQuery.data.progressPercentage ?? 0;
      analytics.track('book_opened', { book_id: String(bookId) });
      progressRef.current = restored;
      setProgress(restored);
      if (carried.current !== null) {
        carried.current = null;
        void sync.record(restored).then(() => sync.flush()).catch(() => undefined);
      } else if (pending !== null) void sync.flush().catch(() => undefined);
    });
    return () => { current = false; };
  }, [sync, infoQuery.data, bookId, activeLevel]);

  const flush = useCallback(async () => {
    if (!sync) return;
    try {
      await sync.flush();
      await queryClient.invalidateQueries({ queryKey: ['bookshelf', firebaseUser?.uid] });
    } catch {
      // Pending progress remains in AsyncStorage and is retried next time.
    }
  }, [sync, queryClient, firebaseUser?.uid]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      visit?.pause();
      if (state !== 'active') void flush();
    });
    return () => {
      subscription.remove();
      if (saveTimer.current) clearTimeout(saveTimer.current);
      void flush();
    };
  }, [flush, visit]);

  useEffect(() => {
    if (!settingsLoaded) return;
    void saveReaderSettings(settings);
  }, [settings, settingsLoaded]);

  const { face, fontSize, theme } = settings;
  useEffect(() => {
    webView.current?.injectJavaScript(appearanceScript({ face, fontSize, theme }, fontCss, progressRef.current));
  }, [face, fontCss, fontSize, theme]);

  useEffect(() => {
    // The page already clears the system bars. Only reserve the controls that overlap it.
    const top = Math.max(0, topHeight - safe.top);
    const bottom = Math.max(0, bottomHeight - safe.bottom);
    insets.current = { top, bottom };
    webView.current?.injectJavaScript(layoutScript(top, bottom));
  }, [topHeight, bottomHeight, safe.top, safe.bottom]);

  const showChrome = useCallback((shown: boolean) => {
    if (chromeState.current === shown) return;
    chromeState.current = shown;
    Animated.timing(chromeShown, { toValue: shown ? 1 : 0, duration: reduceMotion ? 0 : 200, useNativeDriver: true }).start();
  }, [chromeShown, reduceMotion]);

  // A switch from the reader bypasses the book page that usually supplies the title.
  const editionQuery = useQuery({
    queryKey: ['public-book', slug],
    queryFn: () => api.publicBook(slug!),
    enabled: Boolean(slug && !guest && !authLoading && !params.title && !shelfBook),
  });
  const guestTitle = infoQuery.data && 'title' in infoQuery.data ? infoQuery.data.title : undefined;
  const editionTitle = params.title || shelfBook?.title || guestTitle || editionQuery.data?.title;
  const bookTitle = editionTitle || t('This book');
  const enrichment = chaptersQuery.data;
  // The author's chapters; one the Studio cut by size holds several headings of the text.
  const chapterGroups = useMemo(() => groupReaderChapters(chapters, enrichment), [chapters, enrichment]);
  const displayChapter = chapterPlace(chapterGroups, item => selection?.source
    ? vocabularySequence(item) === selection.source.chapter : item.index === currentChapter)?.group.number;
  const online = useOnline();
  const targetFor = (language: string) => language === sourceLanguage ? translationLanguage : sourceLanguage;
  const translation = useMutation({
    mutationFn: ({text, language}: {text: string; language: string}) =>
      api.translatePassage(language, targetFor(language), [text], 'reader'),
    onSuccess: (lines, {text, language}) => {
      if (lines.length) void api.recordEncounter({language, source: 'READER', kind: 'TRANSLATED',
        entries: [text], bookTitle: editionTitle, chapter: displayChapter}).catch(() => {});
    },
    retry: false,
  });

  function clearHighlight() {
    setHighlight(null);
    webView.current?.injectJavaScript('window.getSelection()?.removeAllRanges(); true;');
  }

  function translateHighlight() {
    if (!highlight) return;
    const {text, language} = highlight;
    clearHighlight();
    translation.reset();
    setPassage({text, language});
    if (online && !guest) translation.mutate({text, language});
  }

  const recorded = useRef<ReaderLookupSelection | null>(null);
  useEffect(() => {
    const word = selectionQuery.data;
    if (!selection) recorded.current = null;
    if (!firebaseUser || !selection || !word || recorded.current === selection) return;
    recorded.current = selection;
    void api.recordEncounter({language: word.language, entries: [word.entry], source: 'READER', kind: 'INSPECTED',
      context: word.sourceContext || selection.context, bookTitle: editionTitle, chapter: displayChapter})
      .then(() => queryClient.invalidateQueries({queryKey: ['word-history', firebaseUser.uid, word.language, word.entry]}))
      .catch(() => {});
  }, [selection, selectionQuery.data, firebaseUser, editionTitle, displayChapter, queryClient]);
  const exposure = useMemo(() => ({id: randomUUID(), seen: new Set<string>(), bookId, uid: firebaseUser?.uid}), [bookId, firebaseUser?.uid]);
  const bookWords = useBookWords(sourceLanguage, validBookId && primarySlug ? bookId : undefined);
  const practiceWords = bookWords.data?.filter(word => word.sequence === practiceSequence) ?? [];
  const readingPiece = savedSequence(readingChapter?.anchor);
  const showLevels = levels.length > 1 && readingPiece !== undefined;
  const savedCount = bookWords.data?.filter(word => word.sequence === readingPiece).length ?? 0;
  const savedLabel = savedCount ? t('Saved here · {count} · Practise these words', { count: savedCount }) : '';
  const saved = useMemo(() => savedLemmas(itemsQuery.data), [itemsQuery.data]);
  useEffect(() => {
    if (chaptersReady && firebaseUser && saved.size) webView.current?.injectJavaScript(visibleWordsScript);
  }, [chaptersReady, firebaseUser, saved]);
  const chapterTitle = useCallback((chapter: ReaderChapter) => {
    const place = chapterPlace(chapterGroups, item => item.index === chapter.index);
    return place ? placeTitle(place, t) : t('Untitled chapter');
  }, [chapterGroups, t]);
  const chapterMeta = useCallback((chapter: ReaderChapter) => {
    const place = chapterPlace(chapterGroups, item => item.index === chapter.index);
    const detail = chapterEnrichment(chapter, enrichment);
    return [
      place && t('{number} of {total}', { number: place.group.number, total: chapterGroups.length }),
      place && place.group.parts.length > 1 && t('Part {number} of {total}', { number: place.part, total: place.group.parts.length }),
      detail?.cefrEstimate && `${t('Estimated')} ${detail.cefrEstimate}`,
    ].filter(Boolean).join(' · ');
  }, [chapterGroups, enrichment, t]);

  // The chapter header: the mono line and the description under each heading that has them.
  useEffect(() => {
    if (!chaptersReady || !enrichment?.length) return;
    const headers = chapters.flatMap(chapter => {
      const detail = chapterEnrichment(chapter, enrichment);
      const place = chapterPlace(chapterGroups, item => item.index === chapter.index);
      const inParts = Boolean(place && place.group.parts.length > 1);
      if (!detail && !inParts) return [];
      return [{
        index: chapter.index, meta: chapterMeta(chapter), description: detail?.descriptions.join(' ') ?? '',
        ...(place && place.part > 1 ? { title: placeTitle(place, t) } : {}),
      }];
    });
    // The headers push the text down, so a sentence being looked at is put back in view after them.
    const place = switching.current;
    const target = place && chapters.find(item => item.anchor === `chapter-${place.chapter}`);
    // Restore again in the same frame as the chapter descriptions, which change page height.
    const restore = place && target ? restoreLevelScript(target.index, place.place) : '';
    switching.current = null;
    webView.current?.injectJavaScript(chapterHeaderScript(headers) + passageLookRefreshScript + restore);
  }, [chapterGroups, chapterMeta, chapters, chaptersReady, enrichment, t]);

  // The chapter end for the chapter being read, once its words have answered one way or the other.
  useEffect(() => {
    if (!chaptersReady || !readingChapter || readingVocabularyQuery.isFetching || chaptersQuery.isFetching || injectedEnds.current.get(readingChapter.index) === savedLabel) return;
    if (readingSequence && !readingVocabularyQuery.data && !readingVocabularyQuery.isError && !readingVocabularyQuery.isPaused) return;
    injectedEnds.current.set(readingChapter.index, savedLabel);
    const words = readingVocabularyQuery.data?.status === 'ready' ? readingVocabularyQuery.data.words : [];
    const following = chapters[readingChapter.index + 1];
    const nextDetail = following ? chapterEnrichment(following, enrichment) : undefined;
    webView.current?.injectJavaScript(chapterEndScript({
      savedLabel,
      index: readingChapter.index,
      title: t('Words from this chapter'),
      note: t('{count, plural, one {# of the book’s useful words occurs here.} other {# of the book’s useful words occur here.}} Each example is from the text.', { count: words.length }),
      words,
      shown: 3,
      allLabel: t('All {count} words', { count: words.length }),
      next: following ? {
        index: following.index,
        meta: nextDetail?.cefrEstimate ? `${t('Next')} · ${t('Estimated')} ${nextDetail.cefrEstimate}` : t('Next'),
        title: chapterTitle(following),
        description: nextDetail?.descriptions.join(' ') ?? '',
      } : null,
    }));
  }, [savedLabel, chapterTitle, chapters, chaptersQuery.isFetching, chaptersReady, enrichment, readingChapter, readingSequence, readingVocabularyQuery.data,
    readingVocabularyQuery.isError, readingVocabularyQuery.isFetching, readingVocabularyQuery.isPaused, t]);

  function update(patch: Partial<ReaderSettings>) {
    setSettings((current) => ({ ...current, ...patch }));
  }

  async function markFinished() {
    if (finishedShown.current) return;
    finishedShown.current = true;
    await AsyncStorage.setItem(finishedKey(bookId), 'true').catch(() => undefined);
    successHaptic();
    setFinished(true);
    void activity.complete();
  }

  function onMessage(event: WebViewMessageEvent) {
    const message = event.nativeEvent.data;
    if (message.startsWith('{')) {
      try {
        const payload = JSON.parse(message) as {
          type?: string; place?: unknown; words?: unknown; manual?: boolean; anchor?: string; text?: string; context?: string; offset?: number; senseId?: string; companion?: unknown; wider?: unknown; chapters?: unknown; chapter?: unknown; chrome?: unknown; percentage?: unknown; blockId?: unknown; lemma?: unknown; visible?: unknown; quote?: unknown; name?: unknown; body?: unknown;
        };
        if (payload.type === 'original-request' && paragraphSource?.editionSlug) {
          const view = webView.current;
          const source = paragraphSource.editionSlug;
          void publicText(source).then(html => {
            if (view === webView.current) view?.injectJavaScript(provideOriginal(html));
          }, () => {
            if (view === webView.current) view?.injectJavaScript(provideOriginal(null));
          });
          return;
        }
        if (payload.type === 'original-unavailable') {
          showNotice({ title: t('Reading level'), message: t('The original paragraph isn’t available.'), tone: 'error' });
          return;
        }
        if (payload.type === 'level-place') {
          const request = levelRequest.current;
          if (!request || request.index !== payload.chapter || typeof payload.place !== 'string') return;
          const next = request.edition;
          const chapter = savedSequence(chapters[request.index]?.anchor);
          closeLevels();
          if (chapter === undefined || !next.editionSlug) return;
          if (guest && slug) void writeGuestProgress(slug, progressRef.current);
          switching.current = { chapter, place: payload.place };
          setChaptersReady(false);
          injectedEnds.current.clear();
          setEndChapter(null);
          endOnScreen.current = null;
          looking.current = false;
          setCompanionChoice(parallelActive && companion?.editionSlug ? companion.editionSlug : noCompanion);
          setActiveLevel({ id: next.id, slug: next.editionSlug });
          return;
        }
        if (payload.type === 'visible-words') {
          if (!firebaseUser || !sourceLanguage || looking.current) return;
          const entries = newlyVisible(payload.words, saved, exposure.seen);
          if (entries.length) void api.recordEncounter({language: sourceLanguage, source: 'READER', kind: 'DISPLAYED',
            entries, visit: exposure.id, bookTitle: editionTitle,
            chapter: chapterPlace(chapterGroups, item => item.index === currentChapter)?.group.number})
            .catch(() => entries.forEach(entry => exposure.seen.delete(entry)));
          return;
        }
        if (payload.type === 'chapters') {
          const found = parseReaderChapters(payload.chapters);
          setChapters(found);
          setChaptersReady(true);
          const change = switching.current;
          if (change) {
            setCurrentChapter(found.findIndex(item => item.anchor === `chapter-${change.chapter}`));
            return;
          }
          const wanted = startChapter.current;
          const passage = startPassage.current;
          startChapter.current = null;
          startPassage.current = null;
          // Nothing read yet and no chapter asked for: the book opens at the story, behind any preface.
          const opening = progressRef.current <= 0 ? storyStart(found) : undefined;
          const target = wanted === null
            ? (opening && opening.index > 0 ? opening : undefined)
            : found.find(chapter => chapter.anchor === `chapter-${wanted}`);
          // A page loaded again, or a text without the chapter, opens at the kept place and is read as on any visit.
          if (!target || passage === null) looking.current = false;
          // After the kept-place scroll the page performs on load, so the jump is the last word.
          if (target) setTimeout(() => webView.current?.injectJavaScript(
            passage !== null ? passageLookScript(target.index, passage)
              : chapterJumpScript(target.index)), 450);
          return;
        }
        if (payload.type === 'look-ended') {
          // The reader moved on from the sentence themselves: from here the place is kept as on any visit.
          looking.current = false;
          if (typeof payload.percentage === 'number') keepPlace(payload.percentage);
          return;
        }
        if (payload.type === 'position') {
          if (Number.isInteger(payload.chapter)) setCurrentChapter(payload.chapter as number);
          if (typeof payload.chrome === 'boolean') showChrome(payload.chrome || endOnScreen.current !== null);
          return;
        }
        if (payload.type === 'chapter-end' && Number.isInteger(payload.chapter)) {
          // The account ask appears with the chapter end and leaves with it; never mid-text.
          const chapter = payload.chapter as number;
          if (payload.visible === true) { endOnScreen.current = chapter; setEndChapter(chapter); showChrome(true); }
          else if (endOnScreen.current === chapter) { endOnScreen.current = null; setEndChapter(null); }
          return;
        }
        if (payload.type === 'saved-practice' && Number.isInteger(payload.chapter)) {
          setPracticeSequence(savedSequence(chapters[payload.chapter as number]?.anchor));
          return;
        }
        if (payload.type === 'chapter-word' && Number.isInteger(payload.chapter)) {
          // A row at the chapter end: open the word from the list already fetched for that chapter.
          const chapter = chapters[payload.chapter as number];
          const data = chapter && primarySlug ? queryClient.getQueryData<ChapterVocabulary>(vocabularyKey(vocabularySequence(chapter))) : undefined;
          const word = data?.words.find(row => row.blockId === payload.blockId && row.lemma === payload.lemma);
          if (!chapter || !data || !word) return;
          openWord(vocabularyLookup(word, data, primarySlug!, bookTitle, chapterTitle(chapter)));
          setWordsChapterIndex(chapter.index);
          setWordsVisible(true);
          return;
        }
        if (payload.type === 'selection-cleared') {
          setHighlight(null);
          return;
        }
        if (payload.type === 'selection' && typeof payload.text === 'string' && payload.text) {
          const language = payload.companion === true && parallelActive ? parallelLanguage : undefined;
          const text = payload.text.trim().replace(/\s+/g, ' ');
          const word = normalizedLookupEntry(text);
          const context = payload.context || text;
          const lookupFor = (entry: string): ReaderLookupSelection => ({
            entry, senseId: payload.senseId, context, wordStart: selectedWordStart(context, entry, payload.offset), language,
          });
          if (payload.manual) {
            // Keep the native selection handles and menu usable until the reader chooses an action.
            const chapter = /^chapter-(\d+)$/.exec(payload.anchor ?? '')?.[1];
            const edition = payload.companion ? companion?.editionSlug : primarySlug;
            setSelectedPassage(edition && chapter ? passagePath(edition, Number(chapter), text) : undefined);
            setHighlight(readerHighlight(text, language ?? sourceLanguage, word ? lookupFor(word) : undefined));
            return;
          }
          if (word) {
            setHighlight(null);
            const open = (entry: string) => openWord(lookupFor(entry));
            // A tap on one part of "z. B.", of "и т. д." or on the n of "n°": the whole abbreviation when the
            // dictionary knows it, the widest it knows, and the word alone when it knows none ("No. Yes." looks the
            // same) or cannot be asked.
            const wider = Array.isArray(payload.wider)
              ? payload.wider.filter((one): one is string => typeof one === 'string' && one.length <= 24).slice(0, 4)
              : [];
            const asked = language ?? sourceLanguage;
            const openWidest = (candidates: string[]): void => {
              const [first, ...rest] = candidates;
              if (!first || !asked) open(word);
              else api.recognizesEntry(first, asked).then(known => (known ? open(first) : openWidest(rest)), () => open(word));
            };
            openWidest(wider);
          }
        }
        if (payload.type === 'character' && typeof payload.name === 'string' && typeof payload.body === 'string'
          && payload.name.length > 0 && payload.name.length <= 120 && payload.body.length > 0 && payload.body.length <= 800) {
          setGloss({ quote: payload.name, body: payload.body, character: true });
          return;
        }
        if (payload.type === 'gloss' && typeof payload.quote === 'string' && typeof payload.body === 'string'
          && payload.quote.length <= 160 && payload.body.length <= 500) {
          setGloss({ quote: payload.quote, body: payload.body, character: false });
          return;
        }
      } catch {
        // Ignore messages from malformed book scripts.
      }
      return;
    }
    const percentage = Number(message);
    if (!Number.isFinite(percentage) || (!sync && !guest)) return;
    activity.tick();
    // A look at a sentence is not reading: where the page stands is not the reader's place.
    if (!looking.current) keepPlace(percentage);
  }

  /** The page's place becomes the reader's: shown, kept on the phone and, for an account, sent to the server. */
  function keepPlace(percentage: number) {
    if (!Number.isFinite(percentage) || (!sync && !guest)) return;
    if (visit && AppState.currentState === 'active' && visit.advance(percentage)) {
      void api.changeShelf(bookId, 'QUALIFY').then(() =>
        queryClient.invalidateQueries({ queryKey: ['bookshelf', firebaseUser?.uid] })).catch(() => visit.retry());
    }
    const next = Math.max(0, Math.min(percentage < 100 ? 99 : 100, Math.round(percentage)));
    if (next === progressRef.current && next !== 100 && !readingChapter) return;
    trackBookProgress(String(bookId), progressRef.current, next);
    progressRef.current = next;
    setProgress(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (sync) {
      // The place rides with the percentage, so the shelf can say "12% · chapter 3 of 24".
      void sync.record(next, readingChapter ? { chapter: chapterNumber(readingChapter) } : null);
      saveTimer.current = setTimeout(() => void flush(), 1500);
    } else if (slug) {
      saveTimer.current = setTimeout(() => {
        void writeGuestProgress(slug, next);
        void writeGuestLastRead({ slug, bookId, title: bookTitle, language: sourceLanguage, percentage: next,
          chapterTitle: readingChapter ? chapterTitle(readingChapter) : '' });
      }, 800);
    }
    if (next === 100 && !sample) void markFinished();
  }

  function openWord(next: ReaderLookupSelection) {
    setWordSaved(false);
    setWordSaveError('');
    setChosenSense(null);
    setSelection(next);
  }

  function jumpTo(chapter: ReaderChapter) {
    // Going to a chapter ends a look at a sentence; the place is kept from the chapter gone to.
    webView.current?.injectJavaScript(chapterJumpScript(chapter.index) + passageLookEndScript);
    showChrome(true);
    setContentsVisible(false);
  }

  /** A row in the companion sheet: an edition, or none. Picking an edition also wakes a device set to read alone. */
  function chooseCompanionEdition(choice: string) {
    setCompanionChoice(choice);
    void saveCompanionChoice(bookId, choice);
    if (choice !== noCompanion && settings.parallel === 'off') update({ parallel: 'on-demand' });
  }

  function publicText(editionSlug: string) {
    return queryClient.fetchQuery({
      queryKey: ['public-book-text', editionSlug],
      queryFn: () => api.publicBookText(editionSlug),
      staleTime: 10 * 60_000, retry: false, networkMode: 'offlineFirst',
    });
  }

  function closeLevels() {
    levelRequest.current = null;
    setLevelBusy(false);
    setLevelVisible(false);
  }

  async function changeLevel(edition: BookEditionVariant) {
    if (edition.id === bookId) return closeLevels();
    if (!edition.editionSlug || readingPiece === undefined || !readingChapter || levelRequest.current) return;
    const request = { edition, index: readingChapter.index };
    levelRequest.current = request;
    setLevelBusy(true);
    try {
      const next = edition.editionSlug;
      const other = parallelActive ? companion?.editionSlug : undefined;
      // Fill the exact queries used by the next render while this edition remains on screen.
      const [available, text, pair] = await Promise.all([
        queryClient.fetchQuery({
          queryKey: ['book-chapters', firebaseUser?.uid, next], queryFn: () => api.bookChapters(next),
          staleTime: 10 * 60_000, retry: false, networkMode: 'offlineFirst',
        }),
        publicText(next),
        other && queryClient.fetchQuery({
          queryKey: ['book-parallel-edition', next, other], queryFn: () => api.publicParallelEditionText(next, other),
          staleTime: 10 * 60_000, retry: false, networkMode: 'offlineFirst',
        }),
        guest ? queryClient.fetchQuery({
          queryKey: ['public-book-info', next],
          queryFn: async () => ({ ...await api.publicBook(next), progressPercentage: await readGuestProgress(next) }),
          staleTime: 60_000, retry: false, networkMode: 'offlineFirst',
        }) : queryClient.fetchQuery({
          queryKey: ['book-info', firebaseUser?.uid, edition.id], queryFn: () => api.bookInfo(edition.id),
          staleTime: 60_000, retry: false, networkMode: 'offlineFirst',
        }),
      ]);
      if (levelRequest.current !== request) return;
      if (!available.some(item => item.sequence === readingPiece) || !(pair || text).includes(`id="chapter-${readingPiece}"`)) {
        closeLevels();
        showNotice({ title: t('Reading level'), message: t('This chapter isn’t available at that level yet.'), tone: 'error' });
        return;
      }
      // A WebView reloading between the check and the capture may never answer.
      webView.current?.injectJavaScript(captureLevelScript(request.index));
      setTimeout(() => {
        if (levelRequest.current === request) levelFailed();
      }, 3000);
    } catch {
      if (levelRequest.current === request) levelFailed();
    }
  }

  function levelFailed() {
    closeLevels();
    showNotice({ title: t('Reading level'), message: t('Could not open this level. Try again.'), tone: 'error' });
  }

  function swapEditions() {
    if (!swapParams) return;
    if (guest && slug) void writeGuestProgress(slug, progressRef.current);
    setCompanionVisible(false);
    router.replace({ pathname: '/reader/[bookId]', params: swapParams });
  }

  function askAccount(reason: AuthReason, then?: () => void) {
    afterAuth.current = then ?? null;
    setAuth(reason);
  }

  /** A guest wants the rest of the book: the ask is made for them as soon as they are signed in. */
  function signUpForRest() {
    askAccount({ kind: 'rest', book: bookTitle }, () => {
      api.askForRest(bookId).then(() => {
        analytics.track('book_rest_asked', { book_id: bookId });
        void queryClient.invalidateQueries({ queryKey: ['book-rest'] });
        showNotice({ title: t('You asked for the rest'), message: t('We’ll let you know when the whole book is here.'), tone: 'success' });
      }, () => showNotice({ title: t('That did not go through'), message: t('Ask again at the end of the chapter.'), tone: 'error' }));
    });
  }

  function selectContentsTab(characters: boolean) {
    contentsScrolled.current = characters;
    contentsScroll.current?.scrollTo({ y: 0, animated: false });
    setShowingCast(characters);
  }

  function isOpenInContents(group: ChapterGroup<ReaderChapter>) {
    return toggledChapters[group.number] ?? (chapterGroups.length === 1 || group.parts.some(chapter => chapter.index === currentChapter));
  }

  function contentsRow(chapter: ReaderChapter, name: string, part: boolean) {
    const detail = chapterEnrichment(chapter, enrichment);
    const description = detail?.descriptions.join(' ') ?? '';
    const current = chapter.index === currentChapter;
    const open = current || chapter.index === revealedChapter;
    return (
      <Pressable
        key={chapter.index}
        accessibilityRole="button"
        accessibilityState={{ selected: current }}
        accessibilityHint={description && !open ? t('Tap once for the description, twice to go') : undefined}
        onLayout={current && contentsVisible ? event => {
          if (contentsScrolled.current) return;
          contentsScrolled.current = true;
          const y = contentsListTop.current + event.nativeEvent.layout.y;
          contentsScroll.current?.scrollTo({ y: Math.max(0, y - 120), animated: false });
        } : undefined}
        onPress={() => {
          if (description && !open) { setRevealedChapter(chapter.index); return; }
          jumpTo(chapter);
        }}
        style={({ pressed }) => [styles.contentsRow, part && styles.contentsRowPart, open && description ? styles.contentsRowOpen : null, current && styles.contentsRowCurrent, pressed && styles.optionSelected]}>
        <View style={styles.contentsRowHead}>
          <Text style={[styles.contentsTitle, current && styles.contentsTitleCurrent]}>{name}</Text>
          {!!detail?.cefrEstimate && <Text style={styles.levelTag}>{detail.cefrEstimate}</Text>}
        </View>
        {open && !!description && <Text style={styles.contentsDescription}>{description}</Text>}
      </Pressable>
    );
  }

  function bookGames() {
    const story = readerStory(bookTitle, cast ?? [],
      chapterGroups.filter(group => !group.parts[0].front),
      page => page.index < currentChapter || (progress === 100 && !sample),
      page => chapterEnrichment(page, enrichment)?.descriptions[0]);
    return <BookGames key={story.scenes.filter(scene => scene.text).length} story={story} onClose={() => setGames(undefined)} />;
  }

  function openContents() {
    setShowingCast(false);
    setRevealedChapter(null);
    contentsScrolled.current = false;
    setContentsVisible(true);
  }

  function openWords() {
    setWordsChapterIndex(null);
    setSelection(null);
    setWordsVisible(true);
  }

  function closeWords() {
    setWordsVisible(false);
    setSelection(null);
  }

  async function keepSelectedWord() {
    const lookup = selectionQuery.data;
    const sense = lookup?.senses[senseIndex];
    // A lexicon sense may have no translation yet: its definition is kept as the meaning then.
    const meanings = senseMeanings(sense);
    if (!lookup || !sense || !meanings.length || savingWord) return;
    if (!profile?.premium && (itemsQuery.data?.length ?? 0) >= freeSavedItemLimit) {
      closeWords();
      setPaywallContext('item-cap');
      return;
    }
    const draft = createCardDraft(sense.headword || lookup.entry, lookup.language, meanings.join('\n'), '', '');
    if (lookup.sourceContext) draft.examples = [{ example: lookup.sourceContext }];
    draft.partOfSpeech = sense.partOfSpeech || undefined;
    draft.senseKey = sense.key ?? undefined;
    draft.selectedSense = `${sense.index}: ${meanings.join(', ')}`;
    draft.sourceContext = lookup.sourceContext || selection?.context || undefined;
    if (lookup.language === sourceLanguage && primarySlug) {
      draft.sourceBookId = bookId;
      draft.sourceBookTitle = editionTitle;
      draft.sourceChapter = selection?.source?.chapter ?? readingPiece;
    }
    setSavingWord(true);
    setWordSaveError('');
    try {
      await api.createCard(draft);
      void queryClient.invalidateQueries({ queryKey: ['book-words', firebaseUser?.uid, draft.language] });
      void queryClient.invalidateQueries({ queryKey: ['review-books', firebaseUser?.uid, draft.language] });
      void queryClient.invalidateQueries({ queryKey: ['review-summary', firebaseUser?.uid, draft.language] });
      await queryClient.invalidateQueries({ queryKey: ['cards', firebaseUser?.uid] });
      lightImpact();
      void trackFirst('first_save', profile?.id);
      setWordSaved(true);
    } catch (error) {
      setWordSaveError(error instanceof Error ? error.message : t('The word could not be kept.'));
    } finally {
      setSavingWord(false);
    }
  }

  const content = parallelActive ? parallelQuery.data : textQuery.data;
  const prepare = (parallelActive && parallelLanguage ? parallelScript(parallelLanguage, visibleMode, reduceMotion) : '')
    + chapterDiscoveryScript
    + (paragraphSource ? paragraphControls(paragraphSource.cefrLevel || '↔', primaryEdition?.cefrLevel || '↔',
      t('Show original paragraph'), t('Show adapted paragraph')) : '');
  useEffect(() => {
    const target = switching.current;
    if (!target || !content || !activeLevel) return;
    webView.current?.injectJavaScript(replaceLevelScript(content, prepare, target.chapter, target.place));
    openReader();
    // Only an explicit level switch replaces the body. Appearance changes have their own scripts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLevel]);

  if (!validBookId || (guest && !slug)) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>{t('This reader link is invalid.')}</Text>
        <Button onPress={() => router.back()}>{t('Back to library')}</Button>
      </View>
    );
  }

  // The book can arrive before the saved position has been restored.
  const restoringPosition = Boolean(infoQuery.data) && progress === null;
  const loading = !settingsLoaded || companionChoice === undefined || authLoading || restoringPosition
    || textQuery.isLoading || infoQuery.isLoading || (parallelActive && parallelQuery.isLoading);
  // 451 on the book itself is a plain page of its own; on the companion it is a reason in the usual error.
  const unavailable = isUnavailableInCountry(textQuery.error) || isUnavailableInCountry(infoQuery.error);
  const offline = (textQuery.isPaused && !textQuery.data) || (infoQuery.isPaused && !infoQuery.data);
  const error = unavailable ? null : textQuery.error || infoQuery.error || (parallelActive ? parallelQuery.error : null);
  const errorMessage = isUnavailableInCountry(error)
    ? t('It isn’t available in your country.')
    : error instanceof Error ? error.message : t('Please try again.');
  const savedInLanguage = itemsQuery.data?.length ?? 0;
  const lookup = wordWaitOver && selectionQuery.data ? wantedLater(selectionQuery.data) : selectionQuery.data;
  const senseIndex = chosenSense ?? (lookup ? initialSenseIndex(lookup, selection?.context, selection?.senseId) : -1);
  const selectedSense = lookup?.senses[senseIndex];
  const learnerVariety = profile?.learners.find(learner => learner.language === lookup?.language)?.variety;

  const showWords = wordsAvailable(chapters, primarySlug, readingVocabularyQuery.data);
  const levelRange = chapterLevelRange(chapters, enrichment);
  const wordsPosition = wordsChapter ? wordChapters.findIndex(chapter => chapter.index === wordsChapter.index) : -1;
  const wordsDetail = wordsChapter ? chapterEnrichment(wordsChapter, enrichment) : undefined;
  // A word opened from a list keeps the list behind it; a word selected in the text stands alone.
  const wordFromList = Boolean(selection?.source);
  const topTravel = chromeShown.interpolate({ inputRange: [0, 1], outputRange: [-(topHeight || 120), 0] });
  const bottomTravel = chromeShown.interpolate({ inputRange: [0, 1], outputRange: [bottomHeight || 120, 0] });

  const wordCard = (
    <>
      {selectionQuery.isPaused ? <Text style={styles.status}>{t('Word lookup is unavailable offline. You can return to the book and keep reading.')}</Text> : selectionQuery.isLoading ? (
          <View style={styles.sheetLoading}><LoadingMark /><Text style={styles.status}>{t('Opening the entry…')}</Text></View>
        ) : selectionQuery.isError ? (
          <View style={styles.sheetLoading}>
            <Text style={styles.errorTitle}>{t('This word sheet would not open.')}</Text>
            <Button onPress={() => selectionQuery.refetch()}>{t('Try again')}</Button>
          </View>
        ) : lookup ? (
          <>
            <ReaderWordHeading lookup={lookup} sense={selectedSense} preferred={learnerVariety} plainLetters={plainLetters} />
            {!authLoading && selection?.context && !wordSaved &&
              selection.context.trim().toLowerCase() !== selection.entry.trim().toLowerCase() ? (
              <WordContextAction
                target={selection}
                lookup={lookup}
                senseId={selection.senseId}
                onSignIn={guest ? () => askAccount({ kind: 'signin' }) : undefined}
                premium={!!profile?.premium}
                onPremium={() => { closeWords(); setPaywallContext('word-context'); }}
                onResolve={async () => {
                  setChosenSense(null);
                  await api.requestResolution(lookupLanguage, selection.context, selection.entry, selection.wordStart);
                  await queryClient.invalidateQueries({queryKey: ['discover', selection.entry]});
                }}
              />
            ) : null}
            {!!lookup.sourceContext && <>
              <SectionLabel>{t('Where you met it')}</SectionLabel>
              <ContextPreview text={lookup.sourceContext} entry={selection?.surface || selection?.entry || lookup.entry}
                wordStart={selection?.wordStart} parts={lookup.contextParts} style={styles.sourceContext} />
              <InlineTranslation lookup={lookup} text={lookup.sourceContext} privateContext
                onSignIn={guest ? () => askAccount({kind: 'signin'}) : undefined} />
            </>}
            {meanings.toggle}
            <View style={styles.senses}>
              {lookup.senses.length ? (
                lookup.senses.map((sense, index) => {
                  const selected = index === senseIndex;
                  const muted = senseIndex >= 0 && !selected;
                  return (
                    <View key={`${sense.index}-${sense.headword}`}>
                      <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        disabled={wordSaved}
                        onPress={() => setChosenSense(index)}
                        style={[styles.sense, index > 0 && styles.senseDivider]}>
                        <Text style={[styles.senseIndex, muted && styles.senseIndexMuted]}>{sense.index}</Text>
                        <View style={styles.definitionCopy}>
                          <Text style={[styles.definitionText, muted && styles.definitionMuted]}>
                            {meanings.lead(sense) || t('Meaning not supplied')}
                          </Text>
                          {senseMarks(sense.labels, sense.regions, t).length > 0 && (
                            <Text style={styles.senseMarks}>{senseMarks(sense.labels, sense.regions, t).join(' · ')}</Text>
                          )}
                        </View>
                      </Pressable>
                      {lookup.provider === 'lexicon' && meanings.showsDefinition(sense) && (
                        <View style={styles.definitionTranslation}>
                          <InlineTranslation lookup={lookup} text={sense.definition}
                            onSignIn={guest ? () => askAccount({ kind: 'signin' }) : undefined} />
                        </View>
                      )}
                    </View>
                  );
                })
              ) : (
                <Text style={styles.status}>
                  {lookup.miss
                    ? missCopy(lookup.miss, lookup.entry, languageName(lookup.language), t, lookup.wanted).title
                    : t('No structured dictionary sense is available yet.')}
                  {wantedPolls(lookup) && !lookup.wanted?.phase && ` ${t('It usually takes a minute or two. It will appear here by itself.')}`}
                </Text>
              )}
              {!!lookup.senses.length && wantedPolls(lookup) && !!entryPhase(lookup.wanted?.phase, t) && (
                <Text accessibilityLiveRegion="polite" style={styles.status}>{entryPhase(lookup.wanted?.phase, t)}</Text>
              )}
              <EntryDraft wanted={lookup.wanted} />
            </View>
            {lookup.senses.length > 0 && !selectedSense ? (
              <Text style={styles.capLine}>{t('Choose a meaning to save.')}</Text>
            ) : guest ? (
              <>
                <Button onPress={() => askAccount({ kind: 'save', word: selectedSense?.headword || lookup.entry, book: bookTitle },
                  senseMeanings(selectedSense).length ? () => void keepSelectedWord() : undefined)}>
                  {senseMeanings(selectedSense).length ? t('Save to review — free account') : t('Write a meaning — free account')}
                </Button>
                <Text style={styles.capLine}>
                  {t('Keep 100 words, no card required.')}{' '}
                  <Text onPress={() => askAccount({ kind: 'signin' }, senseMeanings(selectedSense).length ? () => void keepSelectedWord() : undefined)} style={styles.capLink}>{t('Sign in')}</Text>
                </Text>
              </>
            ) : (
            <>
            <Button loading={savingWord} disabled={wordSaved || !senseMeanings(selectedSense).length} onPress={() => void keepSelectedWord()}>
              {wordSaved ? t('Kept') : savingWord ? t('Keeping…') : t('Keep this word')}
            </Button>
            {!!wordSaveError && <Text style={styles.sheetError}>{wordSaveError}</Text>}
            {!profile?.premium && (
              <Text style={styles.capLine}>
                {t('{saved} of {limit} words kept. Free covers a hundred at a time.', { saved: savedInLanguage, limit: freeSavedItemLimit })}{' '}
                <Text onPress={() => { closeWords(); setPaywallContext('item-cap'); }} style={styles.capLink}>{t('See what changes.')}</Text>
              </Text>
            )}
            </>
            )}
            {firebaseUser && <WordHistory key={lookup.entry} entry={lookup.entry} language={lookup.language} revision={wordSaved} />}
          </>
        ) : null}
    </>
  );

  return (
    <SafeAreaView style={[styles.container, night && styles.containerNight]}>
      <StatusBar style={night ? 'light' : 'dark'} />
      <Stack.Screen options={{ headerShown: false }} />
      {unavailable && <UnavailableInCountry guest={guest} />}
      {loading && !unavailable && !error && (
        <View style={[styles.center, night && styles.containerNight]}>
          <LoadingMark size={64} color={night ? darkColors.primary : undefined} />
          <Text style={[styles.status, night && { color: darkColors.muted }]}>{t('Opening at your last page…')}</Text>
        </View>
      )}
      {offline && !loading && !unavailable && !error && <View style={styles.center}><Text style={styles.status}>{t('You’re offline.')}</Text></View>}
      {error && (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>{t('This page would not open.')}</Text>
          <Text style={styles.status}>{errorMessage}</Text>
          <Button
            onPress={() => {
              void textQuery.refetch();
              void infoQuery.refetch();
              if (parallelActive) void parallelQuery.refetch();
            }}>
            {t('Try again')}
          </Button>
          {parallelActive && <Button variant="secondary" onPress={() => chooseCompanionEdition(noCompanion)}>{t('Read without a companion')}</Button>}
        </View>
      )}
      {content && infoQuery.data && progress !== null && !loading && !error && !unavailable && (
        <>
          <BookSurface
            key={parallelActive ? `companion-${companion?.editionSlug}` : 'single'}
            ref={webView}
            text={content}
            injectedJavaScript={`${appearanceScript(settings, fontCss, progress)}${layoutScript(insets.current.top, insets.current.bottom)}${prepare}${positionScript}${baseProgressScript}${selectionScript}${glossScript}true;`}
            onLoad={openReader}
            onLoadStart={() => { setHighlight(null); setChapters([]); setChaptersReady(false); setCurrentChapter(-1); setEndChapter(null); endOnScreen.current = null; injectedEnds.current.clear(); showChrome(true); }}
            onLoadEnd={() => webView.current?.injectJavaScript(layoutScript(insets.current.top, insets.current.bottom) + parallelModeScript(visibleMode))}
            onMessage={onMessage}
            onShouldStartLoadWithRequest={(request) => {
              if (request.url.startsWith('about:blank')) return true;
              if (/^https?:|^mailto:/i.test(request.url)) void Linking.openURL(request.url);
              return false;
            }}
            originWhitelist={['about:*']}
            style={styles.webview}
          />
          {/* The chrome floats over the page and leaves on a scroll down; the text is the surface. */}
          <Animated.View
            onLayout={event => setTopHeight(event.nativeEvent.layout.height)}
            style={[styles.topChrome, { left: safe.left, right: safe.right, transform: [{ translateY: topTravel }] }]}>
            {guest ? (
              <GuestHeader onBack={() => router.back()} night={night}
                onSignIn={() => askAccount({ kind: 'signin' })}>
                {parallelActive && companion && (
                  <View style={styles.provenanceRow}>
                    <Text numberOfLines={1} style={[styles.provenance, night && { color: darkColors.muted }]}>{editionCode(primaryEdition) || sourceLanguage} ↔ {editionCode(companion)}</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel={t('Change companion mode')} onPress={() => setCompanionVisible(true)} hitSlop={8} style={styles.modeLink}>
                      <Text style={[styles.modeLinkText, night && { color: darkColors.primary }]}>{parallelMode ? t(parallelMode.label) : ''}</Text>
                    </Pressable>
                  </View>
                )}
                <View style={styles.headerTrack}><View style={[styles.headerBar, { width: `${progress}%` }]} /></View>
              </GuestHeader>
            ) : (
            <SafeAreaView edges={['top']} style={[styles.readerHeader, night && styles.toolbarNight]}>
              <View style={styles.readerHeaderRow}>
                <Pressable accessibilityLabel={t('Back to book')} onPress={() => router.back()} style={styles.toolButton}>
                  <Ionicons name="chevron-back" size={24} color={night ? colors.white : colors.primary} />
                </Pressable>
                {parallelActive && companion ? (
                  // With a companion open the line is provenance: the codes either side of the arrow, and the mode.
                  <View style={styles.provenanceRow}>
                    <Text numberOfLines={1} style={[styles.provenance, night && { color: darkColors.muted }]}>{editionCode(primaryEdition) || sourceLanguage} ↔ {editionCode(companion)}</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel={t('Change companion mode')} onPress={() => setCompanionVisible(true)} hitSlop={8} style={styles.modeLink}>
                      <Text style={[styles.modeLinkText, night && { color: darkColors.primary }]}>{parallelMode ? t(parallelMode.label) : ''}</Text>
                    </Pressable>
                  </View>
                ) : (
                  <>
                    <View style={styles.readerTitleCopy}>
                      <Text numberOfLines={1} style={[styles.readerTitle, night && styles.nightText]}>
                        {bookTitle}
                      </Text>
                      <Text numberOfLines={1} style={styles.readerMeta}>
                        {readingChapter ? `${chapterTitle(readingChapter)} · ` : ''}
                        {sourceLanguage}
                      </Text>
                    </View>
                    <View style={styles.toolButton} />
                  </>
                )}
              </View>
              <View style={styles.headerTrack}><View style={[styles.headerBar, { width: `${progress}%` }]} /></View>
            </SafeAreaView>
            )}
          </Animated.View>
          <Animated.View
            onLayout={event => setBottomHeight(event.nativeEvent.layout.height)}
            style={[styles.bottomChrome, { left: safe.left, right: safe.right, transform: [{ translateY: highlight ? 0 : bottomTravel }] }]}>
            {highlight ? (
              <SafeAreaView edges={['bottom']} style={[styles.readerBar, night && styles.toolbarNight]}>
                {highlight.word && <ChromePill icon="book-outline" label={t('Look up')} night={night} active={false}
                  onPress={() => { if (highlight.word) openWord(highlight.word); clearHighlight(); }} />}
                <View style={styles.barSpacer} />
                {!!firebaseUser && !!selectedPassage && (
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Share to chat')} style={styles.toolButton}
                    onPress={() => { setShareUrl(config.webBaseUrl + selectedPassage); clearHighlight(); }}>
                    <Ionicons name="chatbubble-outline" size={20} color={night ? colors.white : colors.primary} />
                  </Pressable>
                )}
                <ChromePill icon="language-outline" label={highlight.word ? t('Translate') : t('Translate with Google')} night={night} active={false} onPress={translateHighlight} />
                <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={clearHighlight} style={styles.toolButton}>
                  <Ionicons name="close" size={22} color={night ? colors.white : colors.primary} />
                </Pressable>
              </SafeAreaView>
            ) : sample && endChapter !== null && endChapter === chapters.length - 1 ? (
              <SafeAreaView edges={['bottom']} style={[styles.endPanel, night && styles.toolbarNight]}>
                <RestAsk bookId={bookId} sample={sample} level={primaryEdition?.cefrLevel} night={night} onSignUp={signUpForRest}
                  onOriginal={original ? () => router.push({ pathname: '/reader/[bookId]', params: original }) : undefined} />
              </SafeAreaView>
            ) : guest && endChapter !== null ? (
              <SafeAreaView edges={['bottom']} style={[styles.endPanel, night && styles.toolbarNight]}>
                <Text style={[styles.endPanelText, night && styles.nightText]}>{t('Your place is kept on this phone. A free account keeps it everywhere and lets you save words.')}</Text>
                <Button onPress={() => askAccount({ kind: 'place', book: bookTitle })}>{t('Read free')}</Button>
                {chapters[endChapter + 1] && (
                  <Pressable accessibilityRole="button" onPress={() => jumpTo(chapters[endChapter + 1])} style={styles.endContinue}>
                    <Text style={styles.done}>{t('Continue to {chapter}', { chapter: chapterTitle(chapters[endChapter + 1]) })}</Text>
                  </Pressable>
                )}
              </SafeAreaView>
            ) : (
            <SafeAreaView edges={['bottom']} style={[styles.readerBar, night && styles.toolbarNight]}>
              <ChromePill compact={showLevels} icon="list-outline" label={t('Contents')} active={contentsVisible} night={night} onPress={openContents} />
              {showWords && (
                <ChromePill compact={showLevels} icon="bookmarks-outline" label={t('Words')} active={wordsVisible} night={night} onPress={openWords} />
              )}
              <View style={styles.barSpacer} />
              {showLevels && (
                <Pressable accessibilityRole="button" accessibilityLabel={t('Reading level')} accessibilityValue={{ text: primaryEdition?.cefrLevel ?? editionCode(primaryEdition) }}
                  accessibilityState={{ expanded: levelVisible }} onPress={() => setLevelVisible(true)}
                  style={({ pressed }) => [styles.circle, night && styles.circleNight, pressed && styles.pillPressed]}>
                  <Text style={[styles.levelCode, night && styles.nightText]}>{primaryEdition?.cefrLevel ?? '↕'}</Text>
                </Pressable>
              )}
              {companions.length > 0 && primarySlug && (
                // Filled with the companion's code while one is open; outlined when the book is read alone.
                <Pressable accessibilityRole="button" accessibilityLabel={t('Companion edition')} accessibilityState={{ expanded: companionVisible }}
                  onPress={() => setCompanionVisible(true)}
                  style={({ pressed }) => [styles.circle, night && styles.circleNight, parallelActive && companion && styles.circleFilled, pressed && styles.pillPressed]}>
                  {parallelActive && companion
                    ? <Text style={styles.circleCode}>{companion.language.toUpperCase()}</Text>
                    : <Ionicons name="swap-horizontal" size={19} color={night ? colors.white : colors.ink} />}
                </Pressable>
              )}
              <Pressable accessibilityLabel={t('Open reader settings')} onPress={() => setSettingsVisible(true)}
                style={({ pressed }) => [styles.circle, night && styles.circleNight, pressed && styles.pillPressed]}>
                <Text style={[styles.largeA, night && styles.nightText]}>Aa</Text>
              </Pressable>
            </SafeAreaView>
            )}
          </Animated.View>
        </>
      )}

      {/* Contents: title and level per row; the description on the chapter being read, or on a row tapped once. */}
      <Sheet visible={contentsVisible} onClose={() => { setGames(undefined); setContentsVisible(false); }}
        scroll={games === 'contents'} contentStyle={games === 'contents' ? undefined : styles.contentsFrame}>
        {games === 'contents' ? bookGames() : <>
        <View style={styles.settingsHeading}>
          <View style={styles.sheetHeadingCopy}>
            <Text style={styles.sheetTitle}>{t('Contents')}</Text>
            {chaptersReady && chapters.length > 0 && !(showingCast && cast) && (
              <Text style={styles.sheetSubtitle}>
                {t('{count, plural, one {# section} other {# sections}}', { count: chapterGroups.length })}
                {levelRange ? ` · ${levelRange}` : ''}
              </Text>
            )}
          </View>
          <Pressable accessibilityLabel={t('Close contents')} onPress={() => setContentsVisible(false)} hitSlop={8} style={styles.sheetClose}>
            <Ionicons name="close" size={20} color={colors.muted} />
          </Pressable>
        </View>
        <Button variant="text" onPress={() => setGames('contents')}>{t('Book games')}</Button>
        {cast && (
          <View style={styles.contentsTabs}>
            <Pressable accessibilityRole="tab" accessibilityState={{ selected: !showingCast }}
              onPress={() => selectContentsTab(false)} style={({ pressed }) => [styles.contentsTab, !showingCast && styles.optionSelected, pressed && styles.tabPressed]}>
              <Text style={showingCast ? styles.rowNote : styles.done}>{t('Chapters')}</Text>
            </Pressable>
            <Pressable accessibilityRole="tab" accessibilityState={{ selected: showingCast }}
              onPress={() => selectContentsTab(true)} style={({ pressed }) => [styles.contentsTab, showingCast && styles.optionSelected, pressed && styles.tabPressed]}>
              <Text style={showingCast ? styles.done : styles.rowNote}>{t('Characters')}</Text>
            </Pressable>
          </View>
        )}
        <ScrollView ref={contentsScroll} keyboardShouldPersistTaps="handled">
          {showingCast && cast ? (
            <View>
              {[true, false].map(mentioned => {
                const people = cast.filter(person => person.mentioned === mentioned);
                if (!people.length) return null;
                return (
                  <View key={String(mentioned)}>
                    <View style={styles.castHeading}>
                      <Text accessibilityRole="header" style={styles.rowNote}>{mentioned ? t('In this chapter') : t('Met earlier')}</Text>
                      <View style={styles.castRule} />
                    </View>
                    {people.map((person, index) => (
                      <View key={index} style={[styles.castPerson, index > 0 && styles.castDivider]}>
                        <Text style={styles.wordLemma}>{person.name}
                          {person.aliases.length > 0 && <Text style={styles.castAlias}>  {t('also {names}', { names: person.aliases.join(', ') })}</Text>}
                        </Text>
                        <Text style={styles.contentsDescription}>{person.reminder}</Text>
                      </View>
                    ))}
                  </View>
                );
              })}
            </View>
          ) : (
            <>
              {!chaptersReady && <LoadingMark accessibilityLabel={t('Loading chapter navigation…')} />}
              {chaptersReady && chapters.length === 0 && <Text style={styles.status}>{t('This edition has no chapter headings. You can keep reading normally.')}</Text>}
              {chaptersQuery.isError && <Text style={styles.optionNote}>{t('Chapter estimates are unavailable. Navigation still works.')}</Text>}
              <View style={styles.contentsList} onLayout={event => { contentsListTop.current = event.nativeEvent.layout.y; }}>
                {chapterGroups.map(group => {
                  if (group.parts.length === 1) return contentsRow(group.parts[0], groupTitle(group, t), false);
                  const open = isOpenInContents(group);
                  return (
                    <Fragment key={`chapter-${group.number}`}>
                      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
                        onPress={() => setToggledChapters(toggled => ({ ...toggled, [group.number]: !open }))}
                        style={({ pressed }) => [styles.contentsRow, pressed && styles.optionSelected]}>
                        <View style={styles.contentsRowHead}>
                          <Text style={styles.contentsTitle}>{groupTitle(group, t)}</Text>
                          <View style={styles.contentsCount}>
                            <Text style={styles.levelTag}>{t('{count, plural, one {# part} other {# parts}}', { count: group.parts.length })}</Text>
                            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={colors.muted} />
                          </View>
                        </View>
                      </Pressable>
                      {open && group.parts.map((chapter, index) => contentsRow(chapter, t('Part {number}', { number: index + 1 }), true))}
                    </Fragment>
                  );
                })}
              </View>
            </>
          )}
        </ScrollView>
        </>}
      </Sheet>

      {/* Words: the chapter's list, which swaps to the word itself when a row is tapped. */}
      <Sheet visible={practiceSequence !== undefined && practiceWords.length > 0} onClose={() => setPracticeSequence(undefined)}>
        <BookPractice key={practiceSequence} words={practiceWords} onDone={() => setPracticeSequence(undefined)} />
      </Sheet>

      <Sheet visible={wordsVisible && !auth} onClose={closeWords}>
        {wordFromList && selection ? (
          <>
            <Pressable accessibilityRole="button" onPress={() => setSelection(null)} style={styles.backRow} hitSlop={8}>
              <Ionicons name="arrow-back" size={18} color={colors.primary} />
              <Text style={styles.done}>{t('Words')}</Text>
            </Pressable>
            <Text style={styles.optionNote}>{selection.source!.bookTitle} · {selection.source!.chapterTitle} · {lookupLanguage}</Text>
            {wordCard}
          </>
        ) : (
          <>
            <View style={styles.settingsHeading}>
              <Text style={styles.settingsTitle}>{t('Words from this chapter')}</Text>
              <Pressable accessibilityLabel={t('Close words')} onPress={closeWords} hitSlop={8} style={styles.sheetClose}>
                <Ionicons name="close" size={20} color={colors.muted} />
              </Pressable>
            </View>
            {wordsChapter ? (
              <View style={styles.wordsHead}>
                <View style={styles.sheetHeadingCopy}>
                  <Text style={styles.wordsChapter}>{chapterTitle(wordsChapter)}</Text>
                  <Text style={styles.sheetSubtitle}>
                    {wordListState === 'ready' ? t('{count, plural, one {# word} other {# words}}', { count: vocabularyQuery.data?.words.length ?? 0 }) : ''}
                    {wordListState === 'ready' && wordsDetail?.cefrEstimate ? ' · ' : ''}
                    {wordsDetail?.cefrEstimate ? `${t('Estimated')} ${wordsDetail.cefrEstimate}` : ''}
                  </Text>
                </View>
                <Pressable accessibilityLabel={t('Previous chapter’s words')} disabled={wordsPosition <= 0}
                  onPress={() => setWordsChapterIndex(wordChapters[wordsPosition - 1].index)}
                  style={[styles.arrowButton, wordsPosition <= 0 && styles.arrowDisabled]}>
                  <Ionicons name="chevron-back" size={20} color={colors.ink} />
                </Pressable>
                <Pressable accessibilityLabel={t('Next chapter’s words')} disabled={wordsPosition < 0 || wordsPosition >= wordChapters.length - 1}
                  onPress={() => setWordsChapterIndex(wordChapters[wordsPosition + 1].index)}
                  style={[styles.arrowButton, (wordsPosition < 0 || wordsPosition >= wordChapters.length - 1) && styles.arrowDisabled]}>
                  <Ionicons name="chevron-forward" size={20} color={colors.ink} />
                </Pressable>
              </View>
            ) : (
              <Text style={styles.status}>{t('This edition has no chapter word lists yet.')}</Text>
            )}
            {wordListState === 'loading' && <LoadingMark accessibilityLabel={t('Loading vocabulary')} />}
            {wordListState === 'offline' && <Text style={styles.status}>{t('Words are unavailable offline. You can keep reading and try again when connected.')}</Text>}
            {wordListState === 'error' && <>
              <Text style={styles.status}>{t('Words could not be loaded. Reading still works.')}</Text>
              <Button variant="secondary" onPress={() => vocabularyQuery.refetch()}>{t('Try again')}</Button>
            </>}
            {wordsChapter && wordListState === 'unavailable' && <Text style={styles.status}>{t('Words for this chapter aren’t ready yet.')}</Text>}
            {wordListState === 'empty' && <Text style={styles.status}>{t('No selected useful words occur in this chapter.')}</Text>}
            {wordListState === 'ready' && (
              <View style={styles.wordsList}>
                {vocabularyQuery.data?.words.map(word => {
                  const [before, match, after] = excerptParts(word.context, word.surface);
                  const first = word === vocabularyQuery.data?.words[0];
                  return (
                    <Pressable
                      key={`${word.blockId}:${word.lemma}`}
                      accessibilityRole="button"
                      accessibilityLabel={word.lemma}
                      onPress={() => openWord(vocabularyLookup(word, vocabularyQuery.data!, primarySlug!, bookTitle, chapterTitle(wordsChapter!)))}
                      style={({ pressed }) => [styles.wordRow, first && styles.wordRowFirst, pressed && styles.optionSelected]}>
                      <View style={styles.wordHead}>
                        <Text style={styles.wordLemma}>{word.lemma}</Text>
                        {word.surface !== word.lemma && <Text style={styles.wordSurface}>{word.surface}</Text>}
                        <View style={styles.barSpacer} />
                        {isSavedWord(word, saved) && <Text style={styles.savedMark}>{t('Saved')}</Text>}
                      </View>
                      <Text style={styles.wordExcerpt}>
                        {before}{!!match && <Text style={styles.wordMatch}>{match}</Text>}{after}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </>
        )}
      </Sheet>

      {!!shareUrl && <ChatShareSheet url={shareUrl} onClose={() => setShareUrl(undefined)} />}
      <Sheet visible={Boolean(passage) && !auth} onClose={() => setPassage(null)}>
        {passage && !authLoading && <>
          <Text style={styles.sheetTitle}>{passage.text}</Text>
          {translation.data ? <>
            <Text selectable style={styles.sheetTitle}>{translation.data[0]}</Text>
            <GoogleTranslateCredit />
          </> : !online ? <Text style={styles.status}>{t('You’re offline.')}</Text>
            : translation.isPending ? <LoadingMark accessibilityLabel={t('Translating…')} /> : <>
              {translation.isError && <Text style={styles.status}>{translation.error instanceof ApiError && translation.error.status === 429
                ? t('Translation limit reached. Try again later.') : t('Translation unavailable. Try again.')}</Text>}
              <Button onPress={() => guest ? askAccount({kind: 'signin'}) : translation.mutate(passage)}>
                {guest ? t('Sign in to translate with Google') : t('Translate into {language} with Google', {
                  language: languageName(targetFor(passage.language)),
                })}
              </Button>
            </>}
        </>}
      </Sheet>

      {/* The word sheet: Discover's plate, with the reader dimmed behind it and never dismissed. */}
      <Sheet visible={Boolean(selection) && !wordFromList && !auth} onClose={() => setSelection(null)}>
        {wordCard}
      </Sheet>

      <Sheet visible={Boolean(gloss)} onClose={() => setGloss(null)}>
        <View style={styles.settingsHeading}>
          <Text style={styles.settingsTitle}>{gloss?.character ? t('Character') : t('Context')}</Text>
          <Pressable accessibilityLabel={t('Close note')} onPress={() => setGloss(null)} hitSlop={8}><Text style={styles.done}>{t('Done')}</Text></Pressable>
        </View>
        <Text style={gloss?.character ? styles.sheetTitle : styles.settingsTitle}>{gloss?.quote}</Text>
        <Text style={gloss?.character ? styles.definitionText : styles.optionNote}>{gloss?.body}</Text>
        {gloss?.character && cast && (
          <Pressable accessibilityRole="button" style={styles.backRow} onPress={() => {
            setGloss(null);
            selectContentsTab(true);
            setContentsVisible(true);
          }}>
            <Text style={styles.done}>{t('All characters')}</Text>
            <Ionicons name="arrow-forward" size={16} color={colors.primary} />
          </Pressable>
        )}
      </Sheet>

      {/* Reader type: three presets, size, translation mode, page. */}
      <Sheet visible={settingsVisible} onClose={() => setSettingsVisible(false)}>
        <View style={styles.settingsHeading}>
          <Text style={styles.settingsTitle}>{t('Type')}</Text>
          <Pressable accessibilityLabel={t('Close reader settings')} onPress={() => setSettingsVisible(false)} hitSlop={8}>
            <Text style={styles.done}>{t('Done')}</Text>
          </Pressable>
        </View>
        <View style={styles.settingGroup}>
          {readerFaces.map((face) => {
            const selected = settings.face === face.value;
            return (
              <Pressable key={face.value} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => update({ face: face.value })} style={[styles.option, selected && styles.optionSelected]}>
                <View style={[styles.dot, selected && styles.dotSelected]} />
                <View style={styles.optionCopy}>
                  <Text style={[styles.sample, face.value === 'literata' ? styles.sampleSerif : styles.sampleSans]}>
                    {t('The fact was Piglet was wishing he had thought of it first.')}
                  </Text>
                  <Text style={styles.optionNote}>{face.label}{face.note ? ` · ${t(face.note)}` : ''}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.sizeRow}>
          <Text style={styles.sizeLabel}>{t('Size')}</Text>
          <Pressable accessibilityLabel={t('Decrease text size')} onPress={() => update({ fontSize: Math.max(16, settings.fontSize - 1) })} style={styles.sizeButton}>
            <Text style={styles.sizeSmall}>A</Text>
          </Pressable>
          <View style={styles.sizeTrack}>
            <View style={[styles.sizeFill, { width: `${((settings.fontSize - 16) / 12) * 100}%` }]} />
          </View>
          <Pressable accessibilityLabel={t('Increase text size')} onPress={() => update({ fontSize: Math.min(28, settings.fontSize + 1) })} style={styles.sizeButton}>
            <Text style={styles.sizeLarge}>A</Text>
          </Pressable>
        </View>
        <View style={styles.settingGroup}>
          <Text style={styles.settingLabel}>{t('Page')}</Text>
          <View style={styles.optionRow}>
            <ReaderOption label={t('Paper')} selected={!night} onPress={() => update({ theme: 'paper' })} />
            <ReaderOption label={t('Night')} selected={night} onPress={() => update({ theme: 'night' })} />
          </View>
        </View>
      </Sheet>

      {/* Companion: mode and edition in one sheet, since on a phone two sheets for one decision is one too many. */}
      <Sheet visible={levelVisible} onClose={closeLevels}>
        <Text style={styles.settingsTitle}>{t('Reading level')}</Text>
        <View style={styles.rows}>
          {levels.map(edition => {
            const selected = edition.id === bookId;
            return (
              <Pressable key={edition.id} accessibilityRole="radio" accessibilityState={{ selected, disabled: levelBusy }}
                disabled={levelBusy} onPress={() => void changeLevel(edition)}
                style={({ pressed }) => [styles.editionRow, selected && styles.rowRaised, pressed && styles.optionSelected]}>
                <View style={styles.optionCopy}>
                  <Text style={styles.rowTitle}>{editionTypeLabel(edition)}</Text>
                  {edition.sample && <Text style={styles.rowNote}>{t('Sample')}</Text>}
                </View>
                <Text style={[styles.rowCode, selected && styles.rowCodeSelected]}>{edition.cefrLevel}</Text>
                {selected && <Ionicons name="checkmark" size={18} color={colors.primary} />}
              </Pressable>
            );
          })}
          {levelBusy && <Text style={styles.rowNote}>{t('Opening this level…')}</Text>}
        </View>
      </Sheet>

      <Sheet visible={companionVisible} onClose={() => setCompanionVisible(false)}>
        <Text style={styles.settingsTitle}>{t('Companion')}</Text>
        <View style={styles.rows}>
          {parallelModes.filter(mode => mode.value !== 'off').map(mode => {
            const selected = settings.parallel === mode.value;
            return (
              <Pressable key={mode.value} accessibilityRole="radio" accessibilityState={{ selected }}
                onPress={() => update({ parallel: mode.value })}
                style={({ pressed }) => [styles.modeRow, selected && styles.rowRaised, pressed && styles.optionSelected]}>
                <ModeDiagram mode={mode.value} />
                <View style={styles.optionCopy}>
                  <Text style={[styles.rowTitle, selected && styles.rowTitleSelected]}>{t(mode.label)}</Text>
                  <Text style={styles.rowNote}>{t(mode.note)}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.hairline} />
        <View style={styles.rows}>
          {swapParams && !parallelQuery.isError && parallelQuery.data ? (
            <Button variant="secondary" onPress={swapEditions}>
              {t('Read in {language}', { language: languageName(swapParams.language) })}
            </Button>
          ) : null}
          {companions.map(edition => {
            const selected = parallelActive && companion?.id === edition.id;
            return (
              <Pressable key={edition.id} accessibilityRole="radio" accessibilityState={{ selected }}
                onPress={() => chooseCompanionEdition(edition.editionSlug!)}
                style={({ pressed }) => [styles.editionRow, selected && styles.rowRaised, pressed && styles.optionSelected]}>
                <View style={styles.optionCopy}>
                  <Text style={styles.rowTitle}>{editionName(edition)}</Text>
                  <Text style={styles.rowNote}>{editionTypeLabel(edition, primaryEdition)}</Text>
                </View>
                <Text style={[styles.rowCode, selected && styles.rowCodeSelected]}>{edition.language.toUpperCase()}</Text>
              </Pressable>
            );
          })}
          <Pressable accessibilityRole="radio" accessibilityState={{ selected: !parallelActive }}
            onPress={() => { chooseCompanionEdition(noCompanion); setCompanionVisible(false); }}
            style={({ pressed }) => [styles.editionRow, !parallelActive && styles.rowRaised, pressed && styles.optionSelected]}>
            <Text style={styles.rowPlain}>{t('Read without a companion')}</Text>
          </Pressable>
        </View>
      </Sheet>

      {/* Book finished: one of the two earned events on the phone. The words are the trophy. */}
      <Sheet visible={finished} onClose={() => { setGames(undefined); setFinished(false); }}>
        {games === 'finished' ? bookGames() : <>
        <Button variant="text" onPress={() => setGames('finished')}>{t('Play book games')}</Button>
        {finished && <Connections id={bookId} onContinue={() => setFinished(false)} />}
        <View style={styles.certificate}>
          <View style={styles.certificateInner}>
            <BrandMark size={44} />
            <Text style={styles.certificateEyebrow}>{t('Read to the end')}</Text>
            <Text style={styles.certificateTitle}>{bookTitle}</Text>
            <Text style={styles.certificateMeta}>
              {shelfBook?.author ? `${shelfBook.author} · ` : ''}
              {profile?.username ? t('{language} · read by @{username}', { language: languageName(sourceLanguage), username: profile.username }) : languageName(sourceLanguage)}
            </Text>
            <View style={styles.certificateRule} />
            <View style={styles.certificateNumbers}>
              {!!shelfBook?.wordCount && (
                <Text style={styles.certificateNumber}>
                  <Text style={styles.certificateStrong}>{shelfBook.wordCount.toLocaleString()}</Text>{' '}
                  {t('{count, plural, one {word read} other {words read}}', { count: shelfBook.wordCount })}
                </Text>
              )}
              <Text style={styles.certificateNumber}>
                <Text style={styles.certificateStrong}>{savedInLanguage}</Text> {t('saved')}
              </Text>
              <Text style={styles.certificateNumber}>{new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Text>
            </View>
          </View>
        </View>
        {guest
          ? <Button onPress={() => { setFinished(false); askAccount({ kind: 'place', book: bookTitle }); }}>{t('Keep your books: read free')}</Button>
          : <Button onPress={() => { setFinished(false); router.replace('/(tabs)/books'); }}>{t('Back to your shelf')}</Button>}
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            void Share.share({
              message: t('I read {title} to the end in {language} on Almonium.', {
                title: bookTitle,
                language: languageName(sourceLanguage),
              }),
            }).catch(() => undefined)
          }
          style={styles.shareAction}>
          <Text style={styles.capLink}>{t('Share')}</Text>
        </Pressable>
        </>}
      </Sheet>

      <PaywallModal context={paywallContext ?? 'general'} visible={Boolean(paywallContext)} onClose={() => setPaywallContext(null)} />
      <AuthSheet reason={auth} onClose={() => { afterAuth.current = null; setAuth(null); }} onSignedIn={() => undefined} />
    </SafeAreaView>
  );
}

/** A bottom-bar toggle: icon and label in a pill, tinted while its sheet is open. */
function ChromePill({ icon, label, active, night, onPress, compact }: {
  compact?: boolean;
  icon: React.ComponentProps<typeof Ionicons>['name']; label: string; active: boolean; night: boolean; onPress(): void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const ink = active ? (night ? darkColors.primary : colors.primary) : night ? colors.white : colors.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: active }} onPress={onPress}
      style={({ pressed }) => [compact ? styles.circle : styles.pill, night && styles.pillNight, active && (night ? styles.pillActiveNight : styles.pillActive), pressed && styles.pillPressed]}>
      <Ionicons name={icon} size={17} color={ink} />
      {!compact && <Text style={[styles.pillText, { color: ink }]}>{label}</Text>}
    </Pressable>
  );
}

/** A miniature of the selected reading layout. */
function ModeDiagram({ mode }: { mode: ReaderSettings['parallel'] }) {
  const styles = useStyles();
  if (mode === 'side') {
    return (
      <View style={[styles.diagram, { flexDirection: 'row' }]}>
        {[styles.barInk, styles.bar].map((color, index) => (
          <View key={index} style={{ flex: 1, gap: 4 }}>
            <View style={[styles.bar, color]} />
            <View style={[styles.bar, color]} />
            <View style={[styles.bar, color, { width: '70%' }]} />
          </View>
        ))}
      </View>
    );
  }
  if (mode === 'inline') {
    return (
      <View style={styles.diagram}>
        <View style={[styles.bar, styles.barInk]} />
        <View style={[styles.barThin, { width: '85%' }]} />
        <View style={[styles.bar, styles.barInk]} />
        <View style={[styles.barThin, { width: '70%' }]} />
      </View>
    );
  }
  return (
    <View style={styles.diagram}>
      <View style={styles.bar} />
      <View style={[styles.bar, styles.barAccent]} />
      <View style={[styles.bar, { width: '60%', marginLeft: 8 }]} />
      <View style={styles.bar} />
    </View>
  );
}

function ReaderOption({ label, selected, onPress }: { label: string; selected: boolean; onPress(): void }) {
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onPress} style={[styles.readerOption, selected && styles.readerOptionActive]}>
      <Text style={[styles.readerOptionText, selected && styles.readerOptionTextActive]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = createThemedStyles((colors, isDark) => ({
  container: { flex: 1, backgroundColor: colors.canvas },
  containerNight: { backgroundColor: darkColors.canvas },
  webview: { flex: 1, backgroundColor: 'transparent' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32, backgroundColor: colors.canvas },
  status: { color: colors.muted, fontSize: 15, textAlign: 'center' },
  errorTitle: { color: colors.ink, fontSize: 20, fontWeight: '600', textAlign: 'center' },
  topChrome: { position: 'absolute', top: 0 },
  bottomChrome: { position: 'absolute', bottom: 0 },
  readerHeader: { backgroundColor: colors.canvas },
  readerBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6, backgroundColor: colors.canvas, borderTopWidth: 1, borderTopColor: colors.line },
  barSpacer: { flex: 1 },
  endPanel: { gap: 10, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6, backgroundColor: colors.canvas, borderTopWidth: 1, borderTopColor: colors.line },
  endPanelText: { color: colors.muted, fontSize: 14, lineHeight: 19 },
  endContinue: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pill: { flexShrink: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 15, borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  pillNight: { backgroundColor: darkColors.surface, borderColor: darkColors.border },
  pillActive: { borderColor: colors.primary, backgroundColor: colors.accentSoft },
  pillActiveNight: { borderColor: darkColors.primary, backgroundColor: darkColors.accentSoft },
  pillPressed: { opacity: 0.75 },
  pillText: { flexShrink: 1, fontFamily: fonts.sansMedium, fontSize: 14 },
  sheetTitle: { color: colors.ink, fontFamily: fonts.serif, fontSize: 20, lineHeight: titleLineHeight(20) },
  sheetSubtitle: { color: colors.metadata, fontFamily: fonts.sans, fontSize: 12, marginTop: 2 },
  sheetClose: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  contentsList: { gap: 2 },
  contentsRow: { minHeight: 44, justifyContent: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16 },
  contentsRowOpen: { backgroundColor: colors.accentSoft },
  contentsRowCurrent: { backgroundColor: colors.surface, ...(isDark ? { borderWidth: 1, borderColor: colors.line } : shadows.card) },
  contentsRowPart: { paddingLeft: 30 },
  contentsCount: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  contentsRowHead: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  contentsFrame: { flexShrink: 1 },
  contentsTabs: { alignSelf: 'flex-start', flexDirection: 'row', borderRadius: 16, backgroundColor: colors.track, padding: 3 },
  contentsTab: { borderRadius: 24, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  tabPressed: { opacity: 0.65 },
  castHeading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  castRule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  castPerson: { gap: 4, paddingVertical: 12 },
  castDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  castAlias: { fontFamily: fonts.serifRegular, fontSize: 14, color: colors.muted, fontStyle: 'italic' },
  contentsTitle: { flex: 1, color: colors.ink, fontSize: 15.5 },
  contentsTitleCurrent: { fontFamily: fonts.sansSemibold, color: colors.primary },
  levelTag: { color: colors.metadata, fontFamily: fonts.sans, fontSize: 12 },
  contentsDescription: { color: colors.muted, fontSize: 14, lineHeight: 19 },
  backRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  wordsHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wordsChapter: { color: colors.ink, fontFamily: fonts.serif, fontSize: 20, lineHeight: titleLineHeight(20) },
  arrowButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: colors.border },
  arrowDisabled: { opacity: 0.35 },
  wordsList: { borderRadius: 16, paddingHorizontal: 4, backgroundColor: colors.surface, ...(isDark ? { borderWidth: 1, borderColor: colors.line } : shadows.card) },
  wordRow: { gap: 5, paddingHorizontal: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.line, borderRadius: 14 },
  wordRowFirst: { borderTopWidth: 0 },
  wordHead: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  wordLemma: { color: colors.ink, fontFamily: fonts.serif, fontSize: 18, lineHeight: titleLineHeight(18) },
  wordSurface: { color: colors.metadata, fontFamily: fonts.sans, fontSize: 12 },
  savedMark: { color: colors.metadata, fontSize: 12, fontFamily: fonts.sansMedium },
  wordExcerpt: { color: colors.muted, fontSize: 14, lineHeight: 19 },
  wordMatch: { backgroundColor: colors.highlight, color: colors.ink },
  readerHeaderRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  provenanceRow: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12, paddingHorizontal: 8 },
  provenance: { flexShrink: 1, color: colors.muted, fontFamily: fonts.sans, fontSize: 11 },
  modeLink: { minHeight: 44, justifyContent: 'center' },
  modeLinkText: { color: colors.primary, fontFamily: fonts.sansMedium, fontSize: 13 },
  circle: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  circleNight: { backgroundColor: darkColors.surface, borderColor: darkColors.border },
  circleFilled: { borderColor: colors.primary, backgroundColor: colors.primary },
  circleCode: { color: colors.onPrimary, fontFamily: fonts.sans, fontSize: 11, fontWeight: '500' },
  rows: { gap: 2 },
  modeRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 16 },
  editionRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 16 },
  rowRaised: { backgroundColor: colors.surface, ...(isDark ? { borderWidth: 1, borderColor: colors.line } : shadows.card) },
  rowTitle: { color: colors.ink, fontFamily: fonts.sansSemibold, fontSize: 15 },
  rowTitleSelected: { color: colors.primary },
  rowNote: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  rowCode: { color: colors.metadata, fontFamily: fonts.sans, fontSize: 11 },
  rowCodeSelected: { color: colors.primary },
  rowPlain: { color: colors.muted, fontSize: 14.5 },
  hairline: { height: 1, backgroundColor: colors.line },
  diagram: { width: 56, gap: 4 },
  bar: { height: 3, borderRadius: 2, backgroundColor: colors.border },
  barThin: { height: 2, borderRadius: 2, backgroundColor: colors.border },
  barInk: { backgroundColor: colors.ink },
  barAccent: { backgroundColor: colors.primary },
  readerTitleCopy: { flex: 1, alignItems: 'center', gap: 1 },
  readerTitle: { color: colors.ink, fontFamily: fonts.sansMedium, fontSize: 13 },
  readerMeta: { color: colors.metadata, fontSize: 11 },
  headerTrack: { height: 3, backgroundColor: colors.line },
  headerBar: { height: 3, backgroundColor: colors.primary },
  toolbarNight: { backgroundColor: darkColors.surface },
  toolButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  levelCode: { color: colors.ink, fontFamily: fonts.sans, fontSize: 14, fontWeight: '600' },
  largeA: { color: colors.ink, fontFamily: fonts.serif, fontSize: 17 },
  nightText: { color: colors.white },
  sheetLoading: { minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 12 },
  sheetHeadingCopy: { flex: 1, gap: 4 },
  senses: { borderRadius: 16, paddingHorizontal: 16, backgroundColor: colors.surface, ...(isDark ? { borderWidth: 1, borderColor: colors.line } : shadows.card) },
  sense: { flexDirection: 'row', gap: 12, paddingVertical: 14 },
  senseDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  senseIndex: { width: 16, color: colors.primary, fontSize: 12, paddingTop: 3 },
  senseIndexMuted: { color: colors.metadata },
  definitionTranslation: { marginLeft: 28 },
  definitionCopy: { flex: 1, gap: 7 },
  definitionText: { color: colors.ink, fontFamily: fonts.sansMedium, fontSize: 15, lineHeight: 22, textAlign: 'left' },
  definitionMuted: { color: colors.muted, fontFamily: fonts.sans },
  senseMarks: { color: colors.primary, fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, fontStyle: 'italic' },
  sourceContext: { color: colors.muted, fontFamily: fonts.serifRegular, fontSize: 14, lineHeight: 21, fontStyle: 'italic' },
  sheetError: { color: colors.danger, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  capLine: { color: colors.muted, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  capLink: { color: colors.primary, fontWeight: '600' },
  settingsHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  settingsTitle: { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13 },
  done: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  settingGroup: { gap: 4 },
  settingLabel: { color: colors.metadata, fontFamily: fonts.sansMedium, fontSize: 13, paddingBottom: 4 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 11 },
  optionSelected: { backgroundColor: colors.accentSoft },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: colors.border },
  dotSelected: { borderWidth: 6, borderColor: colors.primary },
  optionCopy: { flex: 1, gap: 3 },
  optionLabel: { color: colors.ink, fontSize: 15 },
  optionNote: { color: colors.metadata, fontSize: 12, lineHeight: 16 },
  sample: { color: colors.reader, fontSize: 16, lineHeight: 21 },
  sampleSerif: { fontFamily: fonts.serifRegular },
  sampleSans: { fontFamily: fonts.sans },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
  sizeLabel: { width: 44, color: colors.muted, fontSize: 12 },
  sizeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  sizeSmall: { color: colors.metadata, fontFamily: fonts.serif, fontSize: 13 },
  sizeLarge: { color: colors.ink, fontFamily: fonts.serif, fontSize: 20 },
  sizeTrack: { flex: 1, height: 2, backgroundColor: colors.line },
  sizeFill: { height: 2, backgroundColor: colors.primary },
  optionRow: { flexDirection: 'row', gap: 7 },
  readerOption: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 22 },
  readerOptionActive: { borderColor: colors.primary, backgroundColor: colors.accentSoft },
  readerOptionText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  readerOptionTextActive: { color: colors.primary },
  certificate: { padding: 10, backgroundColor: lightColors.canvas },
  certificateInner: { alignItems: 'center', gap: 10, padding: 22, borderWidth: 1, borderColor: '#612B5E' },
  certificateEyebrow: { color: '#872657', fontFamily: fonts.serifRegular, fontSize: 11, letterSpacing: 2.5 },
  certificateTitle: { color: lightColors.ink, fontFamily: fonts.serif, fontSize: 24, lineHeight: titleLineHeight(24), textAlign: 'center' },
  certificateMeta: { color: lightColors.muted, fontFamily: fonts.serifRegular, fontSize: 13, fontStyle: 'italic', textAlign: 'center' },
  certificateRule: { width: 100, height: 1, backgroundColor: '#612B5E', opacity: 0.5, marginVertical: 4 },
  certificateNumbers: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16 },
  certificateNumber: { color: lightColors.muted, fontFamily: fonts.serifRegular, fontSize: 13 },
  certificateStrong: { color: lightColors.ink, fontFamily: fonts.serif },
  shareAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
}));
