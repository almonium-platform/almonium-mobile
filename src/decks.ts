import type { CardDraft } from './types';

export type Rules = Record<string, string[]>;
export interface Deck { id?: string; title: string; rules: Rules }
export interface Facet { id: string; name: string; options: {id: string; name: string}[] }
export interface Library { active: boolean; saved: Deck[]; catalogue: {facets: Facet[]; starters: Deck[]} }
export interface Meaning {
  key: string;
  word: string;
  level: string | null;
  pos: string;
  definition: string;
  example: string | null;
  translation: string | null;
}
export interface DeckPage { total: number; items: Meaning[]; kept: string[] }

export function toggle(rules: Rules, facet: string, value: string): Rules {
  const copy = {...rules};
  const before = rules[facet] ?? [];
  const next = before.includes(value) ? before.filter(item => item !== value) : [...before, value];
  if (next.length) copy[facet] = next;
  else delete copy[facet];
  return copy;
}

export function describe(rules: Rules, facets: Facet[]): string {
  return facets.filter(f => rules[f.id]).map(f =>
    f.options.filter(o => rules[f.id].includes(o.id)).map(o => o.name).join(', ')
  ).join(' · ');
}

export function meaningCard(language: string, item: Meaning): CardDraft {
  return {
    entry: item.word, language, partOfSpeech: item.pos, selectedSense: item.definition, senseKey: item.key,
    translations: [{translation: item.translation || item.definition}],
    examples: item.example ? [{example: item.example, translation: ''}] : [],
    learningIntents: ['UNDERSTAND'], activeLearning: true, learnt: false, priority: 0, tags: [],
    irregularPlural: false, irregularSpelling: false, falseFriend: false,
  };
}
