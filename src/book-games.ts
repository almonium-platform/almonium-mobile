import {classics, sampleBook} from './classics';

interface Person { name: string; reminder: string; aliases?: string[] }
interface Scene { number: number; text: string }
export interface Story { title: string; people: Person[]; scenes: Scene[]; total: number }
interface Card {
  clues: string[];
  answer: string;
  choices: string[];
  detail: string;
  scene?: Scene;
  source?: number;
}

export function readerStory<T>(
  title: string, people: Person[], groups: {parts: T[]}[],
  completed: (page: T) => boolean, describe: (page: T) => string | undefined,
): Story {
  const read = groups.filter(group => group.parts.every(completed));
  return {title, people, total: read.length, scenes: read.map(({parts}, index) => ({
    number: index + 1, text: parts.map(describe).find(text => text?.trim()) ?? '',
  }))};
}

function shuffle<T>(values: T[]): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function choices(answer: string, pool: string[]) {
  return shuffle([answer, ...shuffle(pool.filter(name => name !== answer)).slice(0, 3)]);
}

function sentences(text: string) {
  // Keep titles attached to the name, including when a clue begins with “Mr. Darcy”.
  const lines: string[] = [];
  for (const piece of text.trim().replace(/([.!?。！？])\s+/gu, '$1\n').split('\n').filter(Boolean)) {
    const previous = lines.length - 1;
    if (/\b(?:Mrs?|Ms|Dr|St|Mme|Mlle)\.$/i.test(lines[previous])) lines[previous] += ' ' + piece;
    else lines.push(piece);
  }
  return lines;
}

function spellings(person: Person) {
  const names = [person.name, ...(person.aliases ?? [])];
  return [...new Set([...names, ...names.flatMap(name => name.split(/\s+/)
    .filter(word => word.length > 2 && !/^(the|and|mrs?\.?|miss|sir|lady|lord|dr\.?|von|van|der)$/i.test(word)))])]
    .filter(Boolean).sort((a, b) => b.length - a.length);
}

function blank(text: string, term: string) {
  const literal = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp('(^|[^\\p{L}\\p{N}])' + literal + '(?![\\p{L}\\p{N}])', 'giu'), '$1…');
}

function mask(text: string, person: Person) {
  return spellings(person).reduce(blank, text);
}

function unique<T>(items: T[], key: (item: T) => string) {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const item of items) {
    const value = key(item).trim().toLowerCase();
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return items.filter(item => !duplicates.has(key(item).trim().toLowerCase()));
}

export interface Game { name: string; cards: Card[]; total?: number; anchors?: Scene[]; date?: string }

export function storyGames(story: Story): Game[] {
  const games: Game[] = [];
  const people = unique(story.people.filter(person => person.name.trim()), person => person.name);
  const names = people.map(person => person.name);
  if (names.length >= 2) {
    const identities: Card[] = [];
    const links: Card[] = [];
    // A shared surname cannot identify the missing person.
    const owners = new Map<string, Person | null>();
    for (const person of people) {
      for (const term of spellings(person)) {
        const key = term.toLowerCase();
        if (owners.get(key) !== person) owners.set(key, owners.has(key) ? null : person);
      }
    }
    for (const person of people) {
      const clues = sentences(mask(person.reminder, person)).filter(line => /\p{L}/u.test(line)).slice(0, 3);
      if (clues.length) identities.push({clues, answer: person.name, choices: choices(person.name, names), detail: person.reminder});
      if (names.length < 3) continue;
      for (const line of sentences(person.reminder)) {
        const other = [...owners].find(([term, owner]) => owner && owner !== person && blank(line, term) !== line)?.[1];
        if (!other) continue;
        links.push({clues: [person.name + ' · ' + mask(line, other)], answer: other.name,
          choices: choices(other.name, names.filter(name => name !== person.name)), detail: line});
        break;
      }
    }
    if (identities.length) games.push({name: 'Who am I?', cards: shuffle(unique(identities, card => card.clues.join(' '))).slice(0, 5)});
    if (links.length) games.push({name: 'Missing connection', cards: shuffle(links).slice(0, 5)});
  }
  const scenes = shuffle(unique(story.scenes.map(scene => ({...scene, text: sentences(scene.text)[0] ?? ''}))
    .filter(scene => scene.text.length > 8), scene => scene.text));
  const cards = scenes.map(scene => ({scene, clues: [scene.text], answer: 'Chapter ' + scene.number, choices: [], detail: story.title}));
  if (cards.length >= 3) games.push({name: 'Where does it fit?', anchors: scenes.slice(0, 2).sort((a,b) => a.number - b.number), cards: cards.slice(2, 7)});
  if (cards.length >= 2) games.push({name: 'Which chapter?', total: story.total, cards: cards.slice(0, 5)});
  return games.filter(game => game.cards.length);
}

export function classicGames(now = new Date()): Game[] {
  const titles = classics.map(book => book.title);
  const scenes = classics.flatMap(book => book.scenes.map(clues => ({
    clues, answer: book.title, choices: choices(book.title, titles), detail: book.author,
  })));
  const day = Math.floor(now.getTime() / 86400000);
  const daily = scenes[(day * 5) % scenes.length];
  const alternatives = titles.filter(title => title !== daily.answer);
  const start = day % alternatives.length;
  const options = [daily.answer, ...alternatives.slice(start), ...alternatives.slice(0, start)].slice(0, 4);
  const offset = day % 4;
  const speakers = classics.map(book => ({
    clues: ['“' + book.quote + '”'], choices: shuffle(book.cast), answer: book.cast[0], detail: book.title, source: book.source,
  }));
  return [
    {name: 'Daily scene', date: now.toISOString().slice(0, 10),
      cards: [{...daily, choices: [...options.slice(offset), ...options.slice(0, offset)]}]},
    {name: 'Guess the book', cards: shuffle(scenes.filter(card => card !== daily)).slice(0, 5)},
    {name: 'Whose book?', cards: shuffle(classics).map(book => ({
      clues: [shuffle(book.cast)[0]], answer: book.title, choices: choices(book.title, titles), detail: book.author,
    }))},
    {name: 'Who said it?', cards: shuffle(speakers)},
    {name: 'Who connects them?', cards: shuffle(classics).map(book => ({
      clues: [book.link], choices: shuffle(book.cast), answer: book.cast[0], detail: book.title,
    }))},
  ];
}

export {sampleBook};

export class Round {
  index = 0;
  score = 0;
  visible = 1;
  missed: string[] = [];
  feedback = '';
  result = '';
  timeline: Scene[];
  guess: number;

  constructor(readonly game: Game) {
    this.timeline = [...(game.anchors ?? [])];
    this.guess = Math.ceil((game.total ?? 1) / 2);
  }

  get card() { return this.game.cards[this.index]; }
  get last() { return this.index === this.game.cards.length - 1; }
  get hints() { return this.card.clues.slice(0, this.visible); }
  position(chapter: number): number {
    return 100 * (chapter - 1) / Math.max(1, (this.game.total ?? 1) - 1);
  }

  get share() { return 'Almonium · Daily scene · ' + this.game.date + ' · ' + this.score + '/100\nhttps://almonium.com/play/books'; }

  answer(value: string | number) {
    if (this.result) return;
    const card = this.card;
    let points = Math.max(10, 100 - 25 * (this.visible - 1 + this.missed.length));
    if (this.game.total && card.scene) {
      const distance = Math.abs(card.scene.number - this.guess);
      points = Math.max(0, 100 - Math.round(100 * distance / Math.ceil(this.game.total / 3)));
      this.feedback = distance ? 'Your guess · Chapter ' + this.guess : 'Exactly right!';
    } else if (this.game.anchors && card.scene) {
      const position = this.timeline.filter(scene => scene.number < card.scene!.number).length;
      if (value !== position) {
        points = 0;
        this.feedback = Number(value) < position ? 'A little later in the story.' : 'A little earlier in the story.';
      } else {
        this.feedback = 'In the right place!';
      }
      this.timeline.splice(position, 0, card.scene);
    } else if (value !== card.answer) {
      if (typeof value !== 'string' || this.missed.includes(value)) return;
      this.missed.push(value);
      if (this.visible < card.clues.length) {
        this.visible++;
        this.feedback = classics.some(book => book.title === value && book.author === card.detail)
          ? 'Right author. Try the other title.' : 'Try again with another clue.';
        return;
      }
      points = 0;
    }
    this.score += points;
    this.result = card.answer + ' · +' + points;
  }

  next() {
    if (this.last || !this.result) return;
    this.index++;
    this.feedback = this.result = '';
    this.missed = [];
    this.visible = 1;
    this.guess = Math.ceil((this.game.total ?? 1) / 2);
  }
}
