import { describe, expect, it } from 'vitest';
import { abbreviationAroundScript } from './abbreviation-around';

describe('abbreviationAround', () => {
  // the script as the web view runs it
  const abbreviationAround = new Function(`${abbreviationAroundScript}; return abbreviationAround;`)() as (
    text: string, start: number, end: number) => string | undefined;
  const around = (text: string, word: string) => {
    const start = text.indexOf(word);
    return abbreviationAround(text, start, start + word.length);
  };

  it('widens a tap on one part to the abbreviation written in several', () => {
    expect(around('Obst, z. B. Äpfel', 'z')).toBe('z. B.');
    expect(around('Obst, z. B. Äpfel', 'B')).toBe('z. B.');
    expect(around('Obst, z.B. Äpfel', 'z.B')).toBe('z.B.');
    expect(around('el presidente de EE. UU. viajará', 'UU')).toBe('EE. UU.');
    expect(around('fruits, p.\u00a0ex. des pommes', 'ex')).toBe('p. ex.');
    expect(around('beans, e.g. lentils', 'e.g')).toBe('e.g.');
    expect(around('Solicito a V. Ex.ª que autorize', 'Ex')).toBe('V. Ex.ª');
    expect(around('z. B. Äpfel', 'z')).toBe('z. B.');
  });

  it('takes the raised sign with the letter it follows', () => {
    expect(around('la voie n° 7', 'n')).toBe('n°');
    expect(around('a rua, n.º 25', 'n')).toBe('n.º');
  });

  it('leaves an ordinary word alone, at the end of a sentence too', () => {
    expect(around('Er kam nach Hause. Dann', 'Hause')).toBeUndefined();
    expect(around('Äpfel, Birnen usw. Dann', 'usw')).toBeUndefined();
    expect(around('zum Beispiel', 'Beispiel')).toBeUndefined();
  });
});
