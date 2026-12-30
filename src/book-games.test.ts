import {describe, expect, it} from 'vitest';
import {classicGames, readerStory, Round, sampleBook, storyGames} from './book-games';

describe('Book games', () => {
  it('excludes the unfinished group, including already read parts, before getting descriptions', () => {
    const story = readerStory('Test', [], [{parts: [1]}, {parts: [2, 3]}, {parts: [4]}],
      page => page < 3, page => {
        expect(page).toBe(1);
        return 'The traveller arrives.';
      });
    expect(story.total).toBe(1);
    expect(storyGames(story)).toEqual([]);
  });

  it('masks aliases and names, and leaves a shared surname out of connections', () => {
    const games = storyGames({...sampleBook, people: [
      {name: 'Jane Bennet', aliases: ['Jenny'], reminder: 'Jenny is the eldest. Jane likes Mr. Bingley.'},
      {name: 'Elizabeth Bennet', reminder: 'She likes long walks.'},
      {name: 'Charles Bingley', reminder: 'He meets the Bennet sisters.'},
    ]});
    const jane = games[0].cards.find(card => card.answer === 'Jane Bennet')!;
    expect(jane.clues).toEqual(['… is the eldest.', '… likes Mr. Bingley.']);
    expect(games[1].cards.map(card => card.answer)).toEqual(['Charles Bingley']);
  });

  it('offers the same daily puzzle across time zones and shares only the score', () => {
    const daily = classicGames(new Date('2026-12-30T23:30Z'))[0];
    expect(daily).toEqual(classicGames(new Date('2026-12-31T01:30+02:00'))[0]);
    const round = new Round(daily);
    round.answer(round.card.choices.find(choice => choice !== round.card.answer)!);
    expect(round.hints.length).toBe(2);
    round.answer(round.card.answer);
    expect(round.score).toBe(50);
    expect(round.share.includes(round.card.answer)).toBe(false);
  });

  it('scores only once and places missed scenes in the right slot', () => {
    const round = new Round(storyGames(sampleBook).find(game => game.anchors)!);
    for (let i = 0; i < 5; i++) {
      const slot = round.timeline.filter(scene => scene.number < round.card.scene!.number).length;
      round.answer(i ? slot : (slot + 1) % 3);
      round.answer(slot);
      round.next();
    }
    expect(round.timeline.map(scene => scene.number)).toEqual([3, 7, 18, 19, 34, 43, 56]);
    expect(round.score).toBe(400);
  });

  it('gives partial credit one chapter away and resets the slider', () => {
    const round = new Round(storyGames(sampleBook).find(game => game.total)!);
    round.guess = round.card.scene!.number + 1;
    round.answer(round.guess);
    expect(round.score).toBeGreaterThan(0);
    expect(round.score).toBeLessThan(100);
    round.next();
    expect(round.guess).toBe(31);
  });

  it('offers each correct answer exactly once and attributes every quote', () => {
    for (const game of classicGames()) {
      for (const card of game.cards) {
        expect(card.choices.filter(choice => choice === card.answer).length).toBe(1);
        expect(new Set(card.choices).size).toBe(4);
        if (game.name === 'Who said it?') expect(card.source).toBeGreaterThan(0);
      }
    }
  });
});
