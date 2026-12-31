import { describe, expect, it } from 'vitest';
import { captureLevelScript, restoreLevelScript } from './reader-level';
import { chapterJumpScript } from './reader-chapters';

describe('changing level in a continuous reader', () => {
  const group = '19a5f380-20b8-4c3f-b5b1-a9d1f51703a6';
  function page(top: number, groupId = group) {
    const block = {
      getAttribute: () => groupId,
      getBoundingClientRect: () => ({ top, height: 200, bottom: top + 200 }),
    };
    let place = '';
    let delta = 0;
    const window = {
      innerHeight: 600,
      __almoniumChapters: [
        { getBoundingClientRect: () => ({ top: -300 }), closest: () => ({ querySelectorAll: () => [block] }) },
        { getBoundingClientRect: () => ({ top: 1700 }) },
      ],
      ReactNativeWebView: { postMessage: (message: string) => { place = JSON.parse(message).place; } },
      scrollBy: (_x: number, y: number) => { delta = y; },
    };
    return (script: string) => {
      new Function('window', script)(window);
      return { place, delta };
    };
  }

  it('follows the point halfway through a paragraph after earlier paragraphs grow', () => {
    const { place } = page(100)(captureLevelScript(0));
    expect(place).toBe(group + ':0.50000:0.25000');
    expect(page(800)(restoreLevelScript(0, place)).delta).toBe(700);
    expect(page(800, 'other')(restoreLevelScript(0, place)).delta).toBe(0);
  });

  it('discards invalid route values before building WebView code', () => {
    expect(restoreLevelScript(1, "';alert(1)")).toBe(chapterJumpScript(1));
    expect(restoreLevelScript(1, ':0.00000:1.90000')).toBe(chapterJumpScript(1));
    expect(captureLevelScript(-1)).toBe('true;');
  });
});
