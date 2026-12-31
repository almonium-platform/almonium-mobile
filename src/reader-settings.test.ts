import { describe, expect, it, vi } from 'vitest';

import { defaultReaderSettings, normalizeReaderSettings, visibleParallelMode } from './reader-settings';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: vi.fn(), setItem: vi.fn() } }));

describe('reader settings', () => {
  it('defaults to Literata, 19pt, on-demand translation', () => {
    expect(normalizeReaderSettings(null)).toEqual(defaultReaderSettings);
    expect(defaultReaderSettings.parallel).toBe('on-demand');
  });

  it('keeps the side-by-side preference while falling back on narrow or portrait screens', () => {
    const { parallel } = normalizeReaderSettings({ parallel: 'side' });
    expect(parallel).toBe('side');
    expect(visibleParallelMode(parallel, 390, 844)).toBe('on-demand');
    expect(visibleParallelMode(parallel, 768, 1024)).toBe('on-demand');
    expect(visibleParallelMode(parallel, 599, 375)).toBe('on-demand');
    expect(visibleParallelMode(parallel, 600, 375)).toBe('side');
    for (const mode of ['inline', 'on-demand', 'off'] as const) {
      expect(visibleParallelMode(mode, 844, 390)).toBe(mode);
    }
  });

  it('uses the current app theme only when no reader theme is saved', () => {
    expect(normalizeReaderSettings(null, 'night').theme).toBe('night');
    expect(normalizeReaderSettings({ theme: 'paper' }, 'night').theme).toBe('paper');
    expect(normalizeReaderSettings({ theme: 'night' }, 'paper').theme).toBe('night');
  });

  it('reads the older three-face and boolean-parallel shape', () => {
    expect(normalizeReaderSettings({ face: 'clear', parallel: true, fontSize: 40 })).toEqual({
      fontSize: 28,
      theme: 'paper',
      face: 'plex',
      parallel: 'on-demand',
    });
    expect(normalizeReaderSettings({ face: 'classic', parallel: false, theme: 'night' })).toMatchObject({
      face: 'literata',
      parallel: 'off',
      theme: 'night',
    });
  });
});
