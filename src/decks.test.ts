import { describe, expect, it } from 'vitest';
import { describe as labels, meaningCard, toggle } from './decks';

describe('study decks', () => {
  it('edits a copy of a starter and removes empty filters', () => {
    const starter = {level: ['A1'], topic: ['drinks']};
    const copy = toggle(toggle(starter, 'level', 'A2'), 'topic', 'drinks');
    expect(starter).toEqual({level: ['A1'], topic: ['drinks']});
    expect(copy).toEqual({level: ['A1', 'A2']});
    expect(labels(copy, [{id: 'level', name: 'Level', options: [{id: 'A1', name: 'A1'}, {id: 'A2', name: 'A2'}]}]))
      .toBe('A1, A2');
  });

  it('keeps the exact sense and uses its definition when there is no translation', () => {
    const item = {key: 'a', word: 'bat', definition: 'a flying mammal', example: 'The bat slept.', translation: null, pos: 'NOUN', level: 'B1'};
    expect(meaningCard('EN', item)).toMatchObject({
      senseKey: 'a', language: 'EN', translations: [{translation: item.definition}],
      examples: [{example: item.example}], activeLearning: true, learningIntents: ['UNDERSTAND'],
    });
    expect(meaningCard('EN', {...item, translation: 'Fledermaus'}).translations).toEqual([{translation: 'Fledermaus'}]);
  });
});
