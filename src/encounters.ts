export interface Observation {
  language: string;
  entries: string[];
  source: 'DISCOVER' | 'READER';
  kind: 'INSPECTED' | 'DISPLAYED' | 'TRANSLATED';
  context?: string;
  bookTitle?: string;
  chapter?: number;
  visit?: string;
}

export interface WordEvent {
  id: string;
  at: string;
  entry: string;
  source: Observation['source'] | 'ALMO' | 'REVIEW' | 'COLLECTION';
  kind: Observation['kind'] | 'SAVED' | 'REVIEWED';
  outcome?: string;
  intent?: string;
  confusedWith?: string;
  context?: string;
  bookTitle?: string;
  chapter?: number;
}

export interface HistoryPage { events: WordEvent[]; more: boolean }

/** Filter WebView messages on the native side. A book never gets a copy of the learner's vocabulary. */
export function newlyVisible(words: unknown, saved: Set<string>, seen: Set<string>) {
  const entries: string[] = [];
  if (!Array.isArray(words)) return entries;
  for (const value of words) {
    if (typeof value !== 'string' || value.length > 255) continue;
    const word = value.toLowerCase();
    if (saved.has(word) && !seen.has(word)) {
      seen.add(word);
      entries.push(word);
    }
  }
  return entries;
}

// Observe paragraphs once. Only measure tokens in the blocks that overlap the viewport after scrolling settles.
export const visibleWordsScript = `
(function () {
  if (window.reportVisibleWords) { window.reportVisibleWords(); return; }
  const visible = new Set();
  const tokens = new Intl.Segmenter(undefined, {granularity:'word'});
  let timer;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (document.hidden) return;
      const words = new Set();
      const range = document.createRange();
      for (const block of visible) {
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.parentElement.closest('.almonium-secondary,.almonium-companion,.almonium-companion-paragraph,.almonium-demand,.almonium-chapter-end,.almonium-chapter-head,[data-side="secondary"],[hidden]')) continue;
          for (const part of tokens.segment(node.data)) {
            if (!part.isWordLike) continue;
            range.setStart(node, part.index);
            range.setEnd(node, part.index + part.segment.length);
            const rect = range.getBoundingClientRect();
            if (rect.width && rect.height && rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth)
              words.add(part.segment);
          }
        }
      }
      if (words.size) window.ReactNativeWebView.postMessage(JSON.stringify({type:'visible-words',words:Array.from(words)}));
    }, 600);
  }
  window.reportVisibleWords = schedule;
  const observer = new IntersectionObserver(changes => {
    for (const change of changes) {
      if (change.isIntersecting) visible.add(change.target);
      else visible.delete(change.target);
    }
    schedule();
  });
  document.querySelectorAll('p,li,blockquote,h1,h2,h3,h4,pre').forEach(block => observer.observe(block));
  document.addEventListener('scroll', schedule, {passive:true});
  document.addEventListener('visibilitychange', schedule);
  window.stopVisibleWords = () => {
    observer.disconnect();
    clearTimeout(timer);
    document.removeEventListener('scroll', schedule);
    document.removeEventListener('visibilitychange', schedule);
    window.reportVisibleWords = window.stopVisibleWords = undefined;
  };
})();
true;`;
