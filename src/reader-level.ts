import { chapterJumpScript } from './reader-chapters';

// Both scripts use the same reading line and the same chapter bounds in the continuous WebView.
function chapterGeometry(index: number | 'index') {
  return `
    var chapters = window.__almoniumChapters || [], heading = chapters[${index}], next = chapters[${index} + 1];
    if (!heading) return;
    var section = heading.closest('section.chapter');
    var blocks = section ? section.querySelectorAll('[data-group]') : [];
    var top = heading.getBoundingClientRect().top;
    var bottom = next ? next.getBoundingClientRect().top : document.documentElement.scrollHeight - window.scrollY;
    var line = window.innerHeight / 3;
  `;
}

export function captureLevelScript(index: number) {
  if (!Number.isSafeInteger(index) || index < 0) return 'true;';
  return `(function () {
    ${chapterGeometry(index)}
    function clamp(n) { return Math.max(0, Math.min(1, n)); }
    var group = '', within = 0;
    for (var i = 0; i < blocks.length; i++) {
      var rect = blocks[i].getBoundingClientRect();
      if (!rect.height || rect.bottom < line) continue;
      group = blocks[i].getAttribute('data-group');
      within = clamp((line - rect.top) / rect.height);
      break;
    }
    var fraction = clamp((line - top) / Math.max(1, bottom - top));
    window.ReactNativeWebView.postMessage(JSON.stringify({type: 'level-place', chapter: ${index},
      place: [group, within.toFixed(5), fraction.toFixed(5)].join(':')}));
  })(); true;`;
}

export function restoreLevelScript(index: number, place: string) {
  if (!Number.isSafeInteger(index) || index < 0) return 'true;';
  return restoreAt(index, place);
}

function restoreAt(index: number | 'index', place: string) {
  const match = /^([a-f0-9-]{36}|):([01]\.\d{5}):([01]\.\d{5})$/.exec(place);
  if (!match || Number(match[2]) > 1 || Number(match[3]) > 1) {
    return index === 'index' ? 'true;' : chapterJumpScript(index);
  }
  return `(function () {
    ${chapterGeometry(index)}
    var target = top + (bottom - top) * ${Number(match[3])};
    for (var i = 0; i < blocks.length; i++) {
      if (blocks[i].getAttribute('data-group') !== '${match[1]}') continue;
      var rect = blocks[i].getBoundingClientRect();
      if (!rect.height) continue;
      target = rect.top + rect.height * ${Number(match[2])};
      break;
    }
    window.__almoniumScrollReset = true;
    window.scrollBy(0, Math.max(top, target - line));
  })(); true;`;
}

/** Replace the text inside the existing document. The reader chrome, fonts, layout and selection handlers stay. */
export function replaceLevelScript(html: string, prepare: string, sequence: number, place: string) {
  if (!Number.isSafeInteger(sequence) || sequence < 0) return 'true;';
  return `(function () {
    const next = new DOMParser().parseFromString(${JSON.stringify(html)}, 'text/html');
    window.__almoniumParallel?.dispose();
    window.__almoniumOriginal = undefined;
    window.stopVisibleWords?.();
    window.getSelection()?.removeAllRanges();
    document.body.replaceChildren(...Array.from(next.body.childNodes));
    ${prepare}
    const index = window.__almoniumChapters.findIndex(heading => heading.id === 'chapter-${sequence}');
    if (index >= 0) { ${restoreAt('index', place)} }
    document.dispatchEvent(new Event('scroll'));
  })(); true;`;
}
