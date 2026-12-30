// The URL stays in Stream text for replies, edits, search and Saved Messages on both clients.
// Only a single, trailing first-party link can ask the API for a preview.
export type ChatEmbed = {
  id: string;
  url: string;
  caption: string;
  picture?: string;
  language?: string;
} & (
  | {kind: 'card' | 'deck' | 'game' | 'result' | 'book' | 'word' | 'sense'}
  | {kind: 'quiz'; round: number}
  | {kind: 'passage'; chapter: number; text: string}
);

// Leave room in a Stream message for the site and a caption, even for percent-encoded scripts.
export function passagePath(slug: string, chapter: number, selection: string): string {
  let quote = '';
  for (const letter of Array.from(selection.replace(/\s+/g, ' ').trim()).slice(0, 300)) {
    const encoded = encodeURIComponent(letter);
    if (quote.length + encoded.length > 1300) break;
    quote += encoded;
  }
  return `/books/${slug}/${chapter}?passage=${quote}`;
}

export type QuizLink = Extract<ChatEmbed, {kind: 'quiz'}>;

export interface QuizQuestion {
  language: string;
  prompt: string;
  reverse: boolean;
  choices: string[];
}

export function quizLink(card: ChatEmbed): QuizLink {
  const round = 1 + Math.floor(Math.random() * 1_000_000_000);
  return {kind: 'quiz', id: card.id, url: card.url + '?quiz=' + round, caption: '', round};
}

/** The question carries no key. Check the choice against the shared card only once the reader has tapped. */
export function quizAnswer(question: QuizQuestion, word: {entry: string; translations: string[]}): string | undefined {
  if (!question.reverse && question.prompt !== word.entry) return undefined;
  const answers = question.reverse ? [word.entry] : word.translations.map(value => value.trim());
  const matches = question.choices.filter(choice => answers.includes(choice));
  return matches.length === 1 ? matches[0] : undefined;
}

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export function chatEmbed(text: string, site: string): ChatEmbed | null {
  const line = text.trim();
  const url = line.split(/\s+/).pop()!;
  const caption = line.slice(0, line.length - url.length).trimEnd();
  if (!url.startsWith(site + '/') || /https?:\/\//i.test(caption)) return null;
  const path = url.slice(site.length);
  const base = {url, caption};
  const quiz = /^\/c\/([^/?]+)\?quiz=([1-9]\d{0,9})$/.exec(path);
  if (quiz && uuid.test(quiz[1])) return {...base, kind: 'quiz', id: quiz[1], round: Number(quiz[2])};
  const card = /^\/c\/([^/]+)$/.exec(path);
  if (card && uuid.test(card[1])) return {...base, kind: 'card', id: card[1]};
  const deck = /^\/d\/([a-zA-Z0-9]{8})$/.exec(path);
  if (deck) return {...base, kind: 'deck', id: deck[1]};
  const game = /^\/play\/cardgame\/([^/?]+)(\?result=1)?$/.exec(path);
  if (game && uuid.test(game[1])) return {...base, kind: game[2] ? 'result' : 'game', id: game[1]};
  const passage = /^\/books\/([a-z0-9]+(?:-[a-z0-9]+)*)\/(0|[1-9]\d{0,3})\?passage=([^&#]+)$/.exec(path);
  if (passage) {
    try {
      const quote = decodeURIComponent(passage[3].replace(/\+/g, ' ')).replace(/\s+/g, ' ').trim();
      if (!quote || Array.from(quote).length > 300 || /\p{Cc}/u.test(quote)) return null;
      return {...base, kind: 'passage', id: passage[1], chapter: Number(passage[2]), text: quote};
    } catch {
      return null;
    }
  }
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
