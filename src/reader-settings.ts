import AsyncStorage from '@react-native-async-storage/async-storage';

import { msg } from './i18n';

/**
 * One source of truth for how the reader draws a page. The reader sheet and the App tab's reader
 * defaults both write here, so there is never a second copy to drift.
 */
export type ReaderTheme = 'paper' | 'night';
/** Three presets, not a font menu. The third exists for people who confuse letterforms. */
export type ReaderFace = 'literata' | 'plex' | 'atkinson';
/**
 * Side by side is dropped below 600pt: two columns of Literata at 19pt do not fit. The mode is a
 * device setting; which companion, if any, a book opens with is remembered per book.
 */
export type ParallelMode = 'off' | 'on-demand' | 'inline' | 'side';

export function visibleParallelMode(mode: ParallelMode, width: number, height: number): ParallelMode {
  return mode === 'side' && (width < 600 || width <= height) ? 'on-demand' : mode;
}

export interface ReaderSettings {
  fontSize: number;
  theme: ReaderTheme;
  face: ReaderFace;
  parallel: ParallelMode;
}

export const readerFaces: { value: ReaderFace; label: string; note?: string }[] = [
  { value: 'literata', label: 'Literata', note: msg('default') },
  { value: 'plex', label: 'IBM Plex Sans' },
  { value: 'atkinson', label: 'Atkinson Hyperlegible', note: msg('easier to tell letters apart') },
];

/** The reading modes first; "off" is the device default of opening a book on its own. */
export const parallelModes: { value: ParallelMode; label: string; note: string }[] = [
  { value: 'on-demand', label: msg('On demand'), note: msg('Tap a sentence to open its companion under it.') },
  { value: 'inline', label: msg('Inline'), note: msg('Every sentence followed by its companion, in smaller grey.') },
  { value: 'side', label: msg('Side by side'), note: msg('Two columns in wide landscape. On demand otherwise.') },
  { value: 'off', label: msg('This edition only'), note: msg('No companion on the page.') },
];

export const defaultReaderSettings: ReaderSettings = {
  fontSize: 19,
  theme: 'paper',
  face: 'literata',
  parallel: 'on-demand',
};

const settingsKey = 'almonium:reader-settings';

/** Older builds stored three system faces and a parallel boolean; both read into the new shape. */
export function normalizeReaderSettings(value: unknown, defaultTheme: ReaderTheme = defaultReaderSettings.theme): ReaderSettings {
  const stored = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const fontSize = typeof stored.fontSize === 'number' ? Math.max(16, Math.min(28, stored.fontSize)) : defaultReaderSettings.fontSize;
  const theme: ReaderTheme = stored.theme === 'night' ? 'night' : stored.theme === 'paper' ? 'paper' : defaultTheme;
  const face: ReaderFace =
    stored.face === 'plex' || stored.face === 'clear'
      ? 'plex'
      : stored.face === 'atkinson'
        ? 'atkinson'
        : 'literata';
  const parallel: ParallelMode =
    stored.parallel === 'inline' || stored.parallel === 'side'
      ? stored.parallel
      : stored.parallel === 'off' || stored.parallel === false
        ? 'off'
        : 'on-demand';
  return { fontSize, theme, face, parallel };
}

export async function loadReaderSettings(defaultTheme: ReaderTheme = defaultReaderSettings.theme): Promise<ReaderSettings> {
  try {
    const raw = await AsyncStorage.getItem(settingsKey);
    return normalizeReaderSettings(raw ? JSON.parse(raw) : null, defaultTheme);
  } catch {
    return { ...defaultReaderSettings, theme: defaultTheme };
  }
}

export async function saveReaderSettings(settings: ReaderSettings) {
  await AsyncStorage.setItem(settingsKey, JSON.stringify(settings));
}
