import { describe, expect, it, vi } from 'vitest';

import { editionCode, editionName, editionTypeLabel, loadCompanionChoice, noCompanion, saveCompanionChoice } from './reader-companion';
import { parallelModeScript, parallelScript } from './reader-parallel';

const store = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (key: string) => store.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => { store.set(key, value); }),
  },
}));

const primary = { id: 'a', language: 'EN', editionSlug: 'frankenstein-en-b2', editionType: 'adaptation', cefrLevel: 'B2' as const };

describe('companion choice', () => {
  it('is remembered per book, including the choice of none', async () => {
    expect(await loadCompanionChoice('book-1')).toBeNull();
    await saveCompanionChoice('book-1', 'frankenstein-uk-c1');
    await saveCompanionChoice('book-2', noCompanion);
    expect(await loadCompanionChoice('book-1')).toBe('frankenstein-uk-c1');
    expect(await loadCompanionChoice('book-2')).toBe('none');
  });

  it('writes the header codes and the sheet rows', () => {
    const companion = { id: 'b', language: 'UK', editionSlug: 'frankenstein-uk-c1', editionType: 'machine_translation', cefrLevel: 'C1' as const, sourceEditionSlug: 'frankenstein-en-b2' };
    expect(editionCode(primary)).toBe('EN B2');
    expect(editionCode({ id: 'c', language: 'de' })).toBe('DE');
    expect(editionCode(undefined)).toBe('');
    expect(editionName(companion)).toBe('Ukrainian · C1');
    expect(editionTypeLabel(companion, primary)).toBe('Machine translation');
    expect(editionTypeLabel({ ...companion, sourceEditionSlug: 'frankenstein-en-original' }, primary)).toBe('Translation of the original');
    expect(editionTypeLabel({ ...companion, editionType: 'human_translation' }, primary)).toBe('Translation');
    expect(editionTypeLabel({ id: 'd', language: 'EN', editionType: 'original' })).toBe('Original');
    expect(editionTypeLabel({ id: 'm', language: 'EN', editionType: 'adaptation', literaryRegister: 'lightly modernised' })).toBe('Lightly modernised original');
    expect(editionTypeLabel({ id: 'e', language: 'EN', editionType: 'graded_reader' })).toBe('graded reader');
  });
});

describe('parallel runtime', () => {
  it('switches the existing paragraph pairs into and out of columns without reloading', () => {
    const classes = new Set<string>();
    const document = {
      body: { classList: {
        toggle: (name: string, on: boolean) => on ? classes.add(name) : classes.delete(name),
        remove: (name: string) => classes.delete(name),
      } },
      querySelectorAll: () => [],
      addEventListener: () => {},
    };
    const page = new EventTarget();
    const run = (script: string) => new Function('window', 'document', script)(page, document);
    run(parallelScript('UK', 'side'));
    expect(classes.has('almonium-side')).toBe(true);
    run(parallelModeScript('on-demand'));
    expect(classes.has('almonium-side')).toBe(false);
    run(parallelModeScript('side'));
    expect(classes.has('almonium-side')).toBe(true);
    run('window.__almoniumParallel.dispose()');
    expect(classes.has('almonium-side')).toBe(false);
  });

  it('is absent without a companion and switches mode in place', () => {
    expect(parallelScript('UK', 'off')).toBe('');
    expect(parallelModeScript('off')).toBe('true;');
    expect(parallelScript('uk', 'on-demand')).toContain('var fluent = "UK"');
    expect(parallelScript('uk', 'inline', true)).toContain('var reduceMotion = true');
    expect(parallelModeScript('inline')).toContain('setMode("inline")');
  });
});
