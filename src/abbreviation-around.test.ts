import { describe, expect, it } from 'vitest';
import { abbreviationsAroundScript } from './abbreviation-around';

describe('abbreviationsAround', () => {
  // the script as the web view runs it
  const abbreviationsAround = new Function(`${abbreviationsAroundScript}; return abbreviationsAround;`)() as (
    text: string, start: number, end: number) => string[];
  const around = (text: string, word: string, from = 0) => {
    const start = text.indexOf(word, from);
    return abbreviationsAround(text, start, start + word.length);
  };

  it('widens a tap on one part to the abbreviation written in several', () => {
    expect(around('Obst, z. B. Äpfel', 'z')).toEqual(['z. B.', 'z.']);
    expect(around('Obst, z. B. Äpfel', 'B')).toEqual(['z. B.', 'B.']);
    expect(around('Obst, z.B. Äpfel', 'z.B')).toEqual(['z.B.']);
    expect(around('el presidente de EE. UU. viajará', 'UU')).toEqual(['de EE. UU.', 'EE. UU.', 'UU.']);
    expect(around('fruits, p.\u00a0ex. des pommes', 'ex')).toEqual(['p. ex.', 'ex.']);
    expect(around('beans, e.g. lentils', 'e.g')).toEqual(['e.g.']);
    expect(around('Solicito a V. Ex.ª que autorize', 'Ex')).toEqual(['a V. Ex.', 'V. Ex.ª', 'Ex.ª']);
    expect(around('z. B. Äpfel', 'z')).toEqual(['z. B.', 'z.']);
  });

  it('offers first the abbreviation that begins with a short word without a point', () => {
    expect(around('книги и т. д. Потом', 'т')).toEqual(['и т. д.', 'т. д.', 'т.']);
    expect(around('книги и т. д. Потом', 'д')).toEqual(['и т. д.', 'т. д.', 'д.']);
    expect(around('Пушкин, Гоголь и др. писали', 'др')).toEqual(['и др.', 'др.']);
    expect(around('в 300 г. до н. э. город', 'н')).toEqual(['до н. э.', 'н. э.', 'н.']);
    expect(around('в т. ч. дети', 'ч')).toEqual(['в т. ч.', 'т. ч.', 'ч.']);
    expect(around('Шевченко, Франко та ін. писали', 'ін')).toEqual(['та ін.', 'ін.']);
    expect(around('живёт в г. Москве', 'г')).toEqual(['в г.', 'г.']);
  });

  it('takes the raised sign with the letter it follows', () => {
    expect(around('la voie n° 7', 'n')).toEqual(['n°']);
    expect(around('a rua, n.º 25', 'n')).toEqual(['n.º']);
  });

  it('offers a short word with the point after it, for the dictionary to say whether it is an abbreviation too', () => {
    expect(around('See No. 5 on the list', 'No')).toEqual(['No.']);
    expect(around('nach Art. 5 des Gesetzes', 'Art')).toEqual(['Art.']);
    expect(around('в XIX в. город вырос', 'в', 6)).toEqual(['в.']);
    expect(around('Er kam nach Hause. Dann', 'Hause')).toEqual(['Hause.']);
    expect(around('Äpfel, Birnen usw. Dann', 'usw')).toEqual(['usw.']);
  });

  it('takes the letters on both sides of a slash, or before one', () => {
    expect(around('Write N/A in the box', 'N')).toEqual(['N/A']);
    expect(around('Write N/A in the box', 'A', 7)).toEqual(['N/A']);
    expect(around('Mr Smith, c/o Mrs Jones', 'o', 10)).toEqual(['c/o']);
    expect(around('vive en c/ Mayor, s/n', 'c')).toEqual(['c/']);
    expect(around('vive en c/ Mayor, s/n', 'n', 18)).toEqual(['s/n']);
    expect(around('продам телефон б/у недорого', 'у', 16)).toEqual(['б/у']);
    expect(around('van maandag t/m vrijdag', 't', 12)).toEqual(['t/m']);
  });

  it('leaves a longer word alone, a word before a comma, and a path', () => {
    expect(around('Er kam nach Berlin. Dann', 'Berlin')).toEqual([]);
    expect(around('zum Beispiel', 'Beispiel')).toEqual([]);
    expect(around('yes, no, maybe', 'no')).toEqual([]);
    expect(around('see /usr/lib/x for more', 'lib')).toEqual([]);
    expect(around('version 2.b.3 here', 'b')).toEqual([]);
  });
});
