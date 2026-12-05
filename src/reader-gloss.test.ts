import { describe, expect, it } from 'vitest';

import { glossScript } from './reader-gloss';

describe('reader gloss runtime', () => {
  it('sends only a bounded reviewed note when its anchor is tapped', () => {
    expect(() => new Function(glossScript)).not.toThrow();
    expect(glossScript).toContain(".almonium-gloss[data-gloss-note]");
    expect(glossScript).toContain("type: 'gloss'");
    expect(glossScript).toContain('body.length > 500');
  });
});

describe('reader character runtime', () => {
  it('opens one bounded character card and preserves a text selection', () => {
    type Handler = (event: Record<string, unknown>) => void;
    const captured = new Map<string, Handler>();
    const posted: string[] = [];
    const attributes = new Map([
      ['data-character-name', 'Victor Frankenstein'],
      ['data-character-reminder', 'The stranger telling Walton his story.'],
    ]);
    let selection = '';
    let stopped = false;
    const target = { closest: () => ({ getAttribute: (key: string) => attributes.get(key) }) };
    const document = {
      addEventListener(type: string, handler: Handler, capture?: boolean) {
        if (capture) captured.set(type, handler);
      },
    };
    const window = {
      getSelection: () => ({ toString: () => selection }),
      ReactNativeWebView: { postMessage: (body: string) => posted.push(body) },
    };
    new Function('document', 'window', glossScript)(document, window);
    const event = { target, preventDefault() {}, stopImmediatePropagation() { stopped = true; } };
    selection = 'Victor';
    captured.get('click')!(event);
    expect(posted).toHaveLength(0);
    expect(stopped).toBe(false);
    selection = '';
    captured.get('keydown')!({ ...event, key: 'Enter' });
    expect(stopped).toBe(true);
    expect(posted.map(body => JSON.parse(body))).toEqual([
      { type: 'character', name: 'Victor Frankenstein', body: 'The stranger telling Walton his story.' },
    ]);
    attributes.set('data-character-reminder', 'x'.repeat(801));
    captured.get('click')!(event);
    expect(posted).toHaveLength(1);
  });
});
