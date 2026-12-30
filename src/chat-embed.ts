// The URL stays in Stream text for replies, edits, search and Saved Messages on both clients.
// Only a single, trailing first-party link can ask the API for a preview.
export interface ChatEmbed {
  kind: 'card' | 'deck' | 'game' | 'book' | 'word' | 'sense';
  id: string;
  url: string;
  caption: string;
  picture?: string;
  language?: string;
}

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export function chatEmbed(text: string, site: string): ChatEmbed | null {
  const line = text.trim();
  const url = line.split(/\s+/).pop()!;
  const caption = line.slice(0, line.length - url.length).trimEnd();
  if (!url.startsWith(site + '/') || /https?:\/\//i.test(caption)) return null;
  const path = url.slice(site.length);
  const base = {url, caption};
  const card = /^\/c\/([^/]+)$/.exec(path);
  if (card && uuid.test(card[1])) return {...base, kind: 'card', id: card[1]};
  const deck = /^\/d\/([a-zA-Z0-9]{8})$/.exec(path);
  if (deck) return {...base, kind: 'deck', id: deck[1]};
  const game = /^\/play\/cardgame\/([^/]+)$/.exec(path);
  if (game && uuid.test(game[1])) return {...base, kind: 'game', id: game[1]};
  const book = /^\/books\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(path);
  if (book) return {...base, kind: 'book', id: book[1]};
  const entry = /^\/dictionary\/([a-z]{2,3})\/([^/?#]+)(?:\?(via=share|sense=[a-fA-F0-9]{8}))?$/.exec(path);
  if (!entry) return null;
  try {
    const id = decodeURIComponent(entry[2]);
    if (!id.trim() || id === '.' || id === '..' || /[/%;\\\p{Cc}]/u.test(id)) return null;
    const sense = entry[3]?.startsWith('sense=');
    const picture = site + '/dictionary/' + entry[1] + '/' + encodeURIComponent(id) + '/preview.png';
    return {...base, kind: sense ? 'sense' : 'word', id, language: entry[1].toUpperCase(),
      picture: sense ? picture + '?' + entry[3] : picture};
  } catch {
    return null;
  }
}
