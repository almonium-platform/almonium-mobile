import { describe, expect, it } from 'vitest';
import { abbreviationsAroundScript } from './abbreviation-around';

describe('abbreviationsAround', () => {
  // the script as the web view runs it
  const abbreviationsAround = new Function(`${abbreviationsAroundScript}; return abbreviationsAround;`)() as (
    text: string, start: number, end: number) => string[];
  const around = (text: string, word: string) => {
    const start = text.indexOf(word);
    return abbreviationsAround(text, start, start + word.length);
  };

  it('widens a tap on one part to the abbreviation written in several', () => {
    expect(around('Obst, z. B. Äpfel', 'z')).toEqual(['z. B.']);
    expect(around('Obst, z. B. Äpfel', 'B')).toEqual(['z. B.']);
    expect(around('Obst, z.B. Äpfel', 'z.B')).toEqual(['z.B.']);
    expect(around('el presidente de EE. UU. viajará', 'UU')).toEqual(['de EE. UU.', 'EE. UU.']);
    expect(around('fruits, p.\u00a0ex. des pommes', 'ex')).toEqual(['p. ex.']);
    expect(around('beans, e.g. lentils', 'e.g')).toEqual(['e.g.']);
    expect(around('Solicito a V. Ex.ª que autorize', 'Ex')).toEqual(['a V. Ex.', 'V. Ex.ª', 'Ex.ª']);
    expect(around('z. B. Äpfel', 'z')).toEqual(['z. B.']);
  });

  it('offers first the abbreviation that begins with a short word without a point', () => {
    expect(around('книги и т. д. Потом', 'т')).toEqual(['и т. д.', 'т. д.']);
    expect(around('книги и т. д. Потом', 'д')).toEqual(['и т. д.', 'т. д.']);
    expect(around('Пушкин, Гоголь и др. писали', 'др')).toEqual(['и др.']);
    expect(around('в 300 г. до н. э. город', 'н')).toEqual(['до н. э.', 'н. э.']);
    expect(around('в т. ч. дети', 'ч')).toEqual(['в т. ч.', 'т. ч.']);
    expect(around('Шевченко, Франко та ін. писали', 'ін')).toEqual(['та ін.']);
    expect(around('живёт в г. Москве', 'г')).toEqual(['в г.']);
  });

  it('takes the raised sign with the letter it follows', () => {
    expect(around('la voie n° 7', 'n')).toEqual(['n°']);
    expect(around('a rua, n.º 25', 'n')).toEqual(['n.º']);
  });

  it('leaves an ordinary word alone, at the end of a sentence too', () => {
    expect(around('Er kam nach Hause. Dann', 'Hause')).toEqual([]);
    expect(around('Äpfel, Birnen usw. Dann', 'usw')).toEqual([]);
    expect(around('zum Beispiel', 'Beispiel')).toEqual([]);
  });
});
