import type { DiscoverSense } from './discover';

type Shareable = Pick<DiscoverSense, 'key' | 'headword' | 'definition'>;

/**
 * What to send for a word, or for one meaning of it: the word, the meaning in words and the public dictionary page,
 * which needs no account. The start of the meaning's key opens the page at it. The web client builds the same address
 * (`entry-share.ts`). Null when no published entry stands behind the sense or its spelling cannot sit in an address.
 */
export function entryShareMessage(webBaseUrl: string, language: string, sense: Shareable | undefined, oneMeaning: boolean): string | null {
  const word = sense?.headword;
  if (!sense?.key || !word || word === '.' || word === '..' || /[/%;\\]/.test(word)) return null;
  const url = `${webBaseUrl}/dictionary/${language.toLowerCase()}/${encodeURIComponent(word)}${oneMeaning ? `?sense=${sense.key.slice(0, 8)}` : ''}`;
  return `${sense.definition ? `${word}: ${sense.definition}` : word}\n${url}`;
}
