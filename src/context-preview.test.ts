import {describe, expect, it} from 'vitest';
import {contextPreview} from './context-preview';

describe('context preview', () => {
  const join = (parts: {text: string}[]) => parts.map(part => part.text).join('');

  it('keeps short text intact and prefers a whole word without a tap position', () => {
    const {preview, full} = contextPreview('A riverbank by the Bank.', 'bank');
    expect(preview).toBe(full);
    expect(preview.filter(part => part.hit).map(part => part.text)).toEqual(['Bank']);
  });

  it('picks the tapped sentence in a paragraph, counting the emoji as one code point', () => {
    const prefix = '🙂 A bank. ' + 'Further along. '.repeat(9);
    const text = prefix + 'The bank was steep. ' + 'Onward. '.repeat(14);
    const {preview, full} = contextPreview(text, 'bank', Array.from(prefix).length + 4);
    expect(join(preview)).toBe('… The bank was steep. …');
    expect(join(full)).toBe(text);
  });

  it('falls back to whole words and only marks omitted ends', () => {
    const words = 'meadow '.repeat(60);
    expect(join(contextPreview('fox ' + words, 'fox').preview)).toMatch(/^fox (meadow )+…$/);
    expect(join(contextPreview(words + 'fox', 'fox').preview)).toMatch(/^… (meadow )+fox$/);
    expect(join(contextPreview(words, 'missing').preview).length).toBeLessThanOrEqual(152);
  });

  it('keeps every part of a separated expression in the preview', () => {
    const text = 'before '.repeat(30) + 'she turned the job down ' + 'after '.repeat(30);
    const marks = ['down', 'turned'].map(word => ({start: text.indexOf(word), length: word.length}));
    const {preview} = contextPreview(text, 'turn down', undefined, marks);
    expect(preview.filter(part => part.hit).map(part => part.text)).toEqual(['turned', 'down']);
    expect(join(preview).length).toBeLessThanOrEqual(154);
  });

  it('bounds unspaced text without splitting a surrogate pair', () => {
    const text = '🙂'.repeat(100) + '猫' + '🙂'.repeat(100);
    const excerpt = join(contextPreview(text, '猫').preview);
    expect(excerpt).toMatch(/^… 🙂+猫🙂+ …$/u);
    expect(excerpt.length).toBeLessThanOrEqual(154);
  });
});
