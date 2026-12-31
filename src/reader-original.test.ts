import { describe, expect, it } from 'vitest';
import { paragraphControls, provideOriginal } from './reader-original';
import { replaceLevelScript } from './reader-level';

function page() {
  const messages: string[] = [];
  const word = { text: 'A marked word' };
  const button = {
    dataset: { code: '' }, disabled: false, setAttribute() {},
    onclick: (_event: { stopPropagation(): void }) => {},
  };
  const block = {
    isConnected: true, dataset: { group: 'wanted' },
    childNodes: [word] as unknown[],
    classList: { toggle() {} },
    getBoundingClientRect: () => ({ top: 300, height: 100 }),
    append: (node: unknown) => block.childNodes.push(node),
    querySelector: () => button,
    replaceChildren: (...nodes: unknown[]) => { block.childNodes = nodes; },
  };
  const document = {
    createElement: () => button, createTextNode: (text: string) => ({ text }),
    querySelectorAll: () => [block],
  };
  const window = {
    innerHeight: 600, getSelection: () => null,
    ReactNativeWebView: { postMessage: (json: string) => messages.push(JSON.parse(json).type) },
  };
  class Parser {
    parseFromString(group: string) {
      return { querySelectorAll: () => [{ dataset: { group }, textContent: 'The original' }] };
    }
  }
  const run = (script: string) => new Function('window', 'document', 'DOMParser', script)(window, document, Parser);
  run(paragraphControls('C1', 'B1', 'Show original', 'Show adaptation'));
  return { messages, word, button, block, tap: () => button.onclick({ stopPropagation() {} }), load: (group: string | null) => run(provideOriginal(group)) };
}

describe('original paragraph', () => {
  it('loads once on demand, then restores the actual marked nodes', () => {
    const { tap, load, button, block, word, messages } = page();
    expect(messages).toEqual([]);
    tap();
    expect(button.disabled).toBe(true);
    load('wanted');
    expect(block.childNodes[0]).toEqual({ text: 'The original' });
    expect(button.dataset.code).toBe('B1');
    tap();
    expect(block.childNodes[0]).toBe(word);
    expect(button.dataset.code).toBe('C1');
    tap();
    expect(messages).toEqual(['original-request']);
  });

  it('keeps the adaptation for missing matches and permits retry after a network failure', () => {
    const { tap, load, button, block, word, messages } = page();
    tap();
    load(null);
    expect(button.disabled).toBe(false);
    tap();
    load('unrelated');
    expect(messages).toEqual(['original-request', 'original-unavailable', 'original-request', 'original-unavailable']);
    expect(block.childNodes[0]).toBe(word);
  });

  it('keeps book text and route values out of executable code', () => {
    const script = replaceLevelScript('"; throw 1; //', '', 0, ':0.10000:0.10000');
    expect(() => new Function(script)).not.toThrow();
    expect(replaceLevelScript('x', '', -1, '')).toBe('true;');
    expect(replaceLevelScript('x', '', 1, 'alert(1)')).not.toContain('alert(1)');
  });
});
