import { isolated } from './translation-line';

/** Optional information on the dictionary sheet. Keep the original frame beside its expanded slots. */
type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields => value && typeof value === 'object' ? value as Fields : {};
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const words = (value: unknown) => list(value).map(text).filter(Boolean);
const join = (values: (string | undefined)[]) => values.filter(Boolean).join(' · ');

const qualifiers: Record<string, string> = {
  less_common: 'less common', older: 'older speakers', newer: 'younger speakers',
  careful: 'careful speech', casual: 'casual speech', regional: 'regional', disputed: 'disputed',
};
const scripts: Record<string, string> = {
  Hans: 'Simplified Chinese', Hant: 'Traditional Chinese', Jpan: 'Japanese', Hira: 'Hiragana',
  Kana: 'Katakana', Cyrl: 'Cyrillic', Latn: 'Latin',
};
const roles: Record<string, string> = {head: 'inflects', fixed: 'fixed', agrees: 'agrees'};
const slots: Record<string, string> = {
  person: 'someone', thing: 'something', any: 'someone or something',
  Acc: 'accusative', Nom: 'nominative', Gen: 'genitive', Dat: 'dative', Ins: 'instrumental',
  Loc: 'locative', Prep: 'prepositional', Abl: 'ablative', inf: 'infinitive', 'to-inf': 'to + verb',
  'zu-inf': 'zu + verb', 'te-inf': 'te + verb', ing: '-ing form', subj: 'subjunctive', ind: 'indicative',
};
const named = (names: Record<string, string>, key: string) => Object.hasOwn(names, key) ? names[key] : key;

export function scriptName(value: unknown, spelling: string) {
  if (value === 'Jpan' && /\p{Script=Han}/u.test(spelling)) return 'Kanji';
  return named(scripts, text(value));
}

export function writtenForm(form: string, reading: string | null, notation?: string) {
  if (!reading || form === reading) return form;
  return notation && notation !== 'stress' ? form + ' · ' + reading : reading;
}

export interface WrittenSyllable {
  text: string;
  stress?: 'primary' | 'secondary';
}

/** A partial breakdown would show a misspelling. Keep the whole reading or omit the extra line. */
export function writtenSyllables(value: unknown): SoundDetails {
  const syllables: WrittenSyllable[] = [];
  for (const item of list(value)) {
    const part = fields(item);
    const letters = text(part['text']);
    const stress = part['stress'];
    if (!letters || (stress != null && stress !== 'primary' && stress !== 'secondary')) return {};
    syllables.push(stress ? {text: letters, stress} : {text: letters});
  }
  return syllables.length > 1 && syllables.filter(s => s.stress === 'primary').length === 1 ? {syllables} : {};
}

export interface SoundDetails {
  syllables?: WrittenSyllable[];
  reading?: string;
  spelling?: string;
  qualifier?: string;
}

/** `variety` says whose accent a number is: the pitch of Tokyo speech, or the Swedish word accent 1 or 2. */
export function soundDetails(value: unknown, variety = ''): SoundDetails {
  const d = fields(value);
  const accent = d['accent'];
  const notation = text(d['notation']);
  const qualifier = join([
    notation === 'stress' ? '' : notation,
    typeof accent !== 'number' ? '' : variety.toLowerCase().startsWith('sv') ? 'word accent ' + accent
      : 'Tokyo pitch accent ' + accent + (accent === 0 ? ' (no drop)' : ''),
    named(qualifiers, text(d['note'])),
  ]);
  return {
    ...(text(d['reading']) && {reading: text(d['reading'])}),
    ...(text(d['spelling']) && {spelling: text(d['spelling'])}),
    ...(qualifier && {qualifier}),
  };
}

export function wordStructure(word: Fields): string[] {
  const components = list(word['components']).map(fields).map(part => {
    const lemma = text(part['lemma']);
    const written = text(part['text']);
    const role = join([lemma !== written ? lemma : '', named(roles, text(part['inflects']))]);
    return written + (role ? ' (' + role + ')' : '');
  });
  const parts = list(word['parts']).map(fields).map(part => join([text(part['text']), text(part['role']), text(part['gloss'])]));
  const kind = word['kind'] === 'contraction' ? 'contraction' : word['kind'] === 'multiword' ? 'multiword expression' : '';
  const separable = word['separable'] === true ? 'separable' : word['separable'] === false ? 'inseparable' : '';
  return [join([kind, separable]), components.join(' + '), ...parts].filter(Boolean);
}

function patternPart(part: Fields): string {
  const fixed = text(part['head']) || text(part['word']);
  if (fixed) return fixed;
  const slot = words(part['slot']).map(s => named(slots, s)).join(' or ');
  if (!slot) return '';
  const constraints = [...words(part['case']), text(part['form']), text(part['mood'])].map(s => named(slots, s));
  return '[' + join([slot, ...constraints, text(part['label'])]) + ']';
}

export interface SenseDetails {
  senseSpellings?: string[];
  patterns?: Record<string, string>;
  hints?: string[];
  glossNotes?: string[];
}

export function senseDetails(sense: Fields): SenseDetails {
  const senseSpellings = words(sense['spellings']);
  const patterns = Object.fromEntries(list(sense['patterns']).map(fields).map(pattern => [
    text(pattern['frame']), list(pattern['parts']).map(fields).map(patternPart).filter(Boolean).join(' '),
  ]).filter(([frame, line]) => frame && line && line !== frame));
  const hints = list(sense['cues']).map(fields).map(cue => join([
    text(cue['kind']).replaceAll('_', ' '), text(cue['difficulty']), text(cue['text']),
  ])).filter(Boolean);
  const glossNotes = list(sense['glosses']).map(fields).flatMap(gloss => {
    const other = text(gloss['collidesWith']);
    const exact = gloss['exact'];
    // when: the line that says which of a sense's translations is the one to use, in the reader's language
    const note = join([text(gloss['when']), exact === false ? 'approximate' : exact === true ? 'exact' : '', other ? 'also used for ' + other : '']);
    return note ? [join([text(gloss['text']), note])] : [];
  });
  // the reader's language has no word for this sense: what it does instead, in that language
  const noWord = text(sense['noWord']);
  if (noWord) glossNotes.unshift(join(['no word', isolated(noWord)]));
  return {
    ...(senseSpellings.length && {senseSpellings}),
    ...(Object.keys(patterns).length && {patterns}),
    ...(hints.length && {hints}),
    ...(glossNotes.length && {glossNotes}),
  };
}
