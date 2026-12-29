import {describe, expect, it} from 'vitest';
import {ReadingVisit} from './reading-visit';

describe('ReadingVisit', () => {
  it('counts forward movement, excluding pauses, background time and skimming', () => {
    const visit = new ReadingVisit();
    visit.seconds = 180;
    expect(visit.advance(0, 0)).toBe(false);
    expect(visit.advance(30, 500)).toBe(false);
    expect(visit.advance(40, 90000)).toBe(false);
    visit.pause();
    expect(visit.advance(50, 120000)).toBe(false);
    expect(visit.advance(55, 180000)).toBe(false);
    expect(visit.advance(60, 240000)).toBe(false);
    expect(visit.advance(65, 300000)).toBe(true);
    expect(visit.advance(70, 310000)).toBe(false);
  });
});
