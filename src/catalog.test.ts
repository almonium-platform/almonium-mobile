import { describe, expect, it } from 'vitest';

import { type CatalogHit, catalogMeta, countryName, groupUnlocksByYear, isCatalogQuery, parseCatalogHits, parseWorkUnlocks, planCatalogResults, seriesPlace } from './catalog';

function hit(id: string, state: CatalogHit['state'], extra: Partial<CatalogHit> = {}): CatalogHit {
  return { id, title: `Book ${id}`, originalTitle: null, originalLanguage: null, author: null, year: null, state, workSlug: null, freeFrom: null, readers: null, wantedByMe: false, readerCountry: null, readerFreeFrom: null, freeIn: [], series: null, ...extra };
}

describe('parseCatalogHits', () => {
  it('reads the server rows and drops the ones the screen cannot show', () => {
    expect(parseCatalogHits([
      { id: 'q1', title: 'Ulysses', originalTitle: 'Ulysses', originalLanguage: 'EN', author: 'James Joyce', year: 1922, state: 'WANTABLE', workSlug: 'ulysses', freeFrom: 1942, readers: 4, wantedByMe: true },
      { id: 'q2', title: 'Untitled', state: 'SOMETHING_NEW' },
      { title: 'No id', state: 'WANTABLE' },
      null,
    ])).toEqual([
      { id: 'q1', title: 'Ulysses', originalTitle: 'Ulysses', originalLanguage: 'EN', author: 'James Joyce', year: 1922, state: 'WANTABLE', workSlug: 'ulysses', freeFrom: 1942, readers: 4, wantedByMe: true, readerCountry: null, readerFreeFrom: null, freeIn: [], series: null },
    ]);
    expect(parseCatalogHits({ message: 'nope' })).toEqual([]);
  });

  it('reads a hidden reader count as null and anything but true as not wanted', () => {
    expect(parseCatalogHits([{ id: 'q1', title: 'Emma', state: 'WANTABLE', readers: null, wantedByMe: 'yes' }])[0])
      .toMatchObject({ readers: null, wantedByMe: false });
  });
});

describe('planCatalogResults', () => {
  it('puts a best hit under copyright on its own card and lists every other hit off the shelf', () => {
    const plan = planCatalogResults([hit('a', 'UNDER_COPYRIGHT'), hit('b', 'ON_SHELF'), hit('c', 'WANTABLE'), hit('d', 'NOT_IN_YOUR_COUNTRY'), hit('e', 'UNDER_COPYRIGHT')]);
    expect(plan.copyright?.id).toBe('a');
    expect(plan.entries.map((entry) => (entry.kind === 'work' ? entry.hit.id : entry.id))).toEqual(['c', 'd', 'e']);
  });

  it('keeps a lower hit under copyright as a row, not a card', () => {
    const plan = planCatalogResults([hit('a', 'WANTABLE'), hit('b', 'UNDER_COPYRIGHT')]);
    expect(plan.copyright).toBeNull();
    expect(plan.entries.map((entry) => (entry.kind === 'work' ? entry.hit.id : entry.id))).toEqual(['a', 'b']);
    expect(planCatalogResults([])).toEqual({ copyright: null, entries: [] });
  });

  it('folds a run of hits sharing a series into one entry, its works on the shelf included, with no card', () => {
    const at = (position: string) => ({ author: 'J. K. Rowling', series: { id: 'Q8337', title: 'Harry Potter', position, size: 3 } });
    const plan = planCatalogResults([hit('p', 'UNDER_COPYRIGHT', at('0.5')), hit('s', 'ON_SHELF', at('1')), hit('c', 'UNDER_COPYRIGHT', at('2')), hit('x', 'WANTABLE')]);
    expect(plan.copyright).toBeNull();
    const [series, other] = plan.entries;
    expect(series).toMatchObject({ kind: 'series', title: 'Harry Potter', author: 'J. K. Rowling' });
    expect(series.kind === 'series' && series.hits.map((h) => h.id)).toEqual(['p', 's', 'c']);
    expect(other).toMatchObject({ kind: 'work', hit: { id: 'x' } });
  });

  it('numbers a series place only when it is a whole number', () => {
    const at = (position: string | null) => ({ series: { id: 'q', title: 'S', position, size: 2 } });
    expect(seriesPlace(at('3'))).toBe('3');
    expect(seriesPlace(at('0.5'))).toBeNull();
    expect(seriesPlace({ series: null })).toBeNull();
  });
});

describe('catalogMeta', () => {
  it('joins author and year, whichever is known', () => {
    expect(catalogMeta({ author: 'Tolstoy', year: 1869 })).toBe('Tolstoy · 1869');
    expect(catalogMeta({ author: null, year: 1869 })).toBe('1869');
    expect(catalogMeta({ author: 'Tolstoy', year: null })).toBe('Tolstoy');
  });
});

describe('isCatalogQuery', () => {
  it('needs two letters or digits after folding', () => {
    expect(isCatalogQuery('é')).toBe(false);
    expect(isCatalogQuery(' - ')).toBe(false);
    expect(isCatalogQuery('Об')).toBe(true);
    expect(isCatalogQuery('19')).toBe(true);
  });
});

describe('the unlock list (W7)', () => {
  it('reads the reader fields on a hit, with every one allowed to be missing', () => {
    const [hit] = parseCatalogHits([{ id: 'p', title: 'Winnie-the-Pooh', state: 'UNDER_COPYRIGHT', readerCountry: 'DE', readerFreeFrom: 2027, freeIn: ['US', 7, 'CA'] }]);
    expect(hit).toMatchObject({ readerCountry: 'DE', readerFreeFrom: 2027, freeIn: ['US', 'CA'] });
    expect(parseCatalogHits([{ id: 'q', title: 'X', state: 'WANTABLE' }])[0]).toMatchObject({ readerCountry: null, readerFreeFrom: null, freeIn: [] });
  });

  it('reads the answer and groups countries by the year they free the work, unknown last', () => {
    const unlocks = parseWorkUnlocks({
      id: 'w', title: 'Winnie-the-Pooh', author: 'A. A. Milne', year: 1926, readerCountry: 'DE', readerFreeFrom: 2027,
      countries: [
        { country: 'CA', status: 'FREE', year: 2007, rule: 'Life + 50' },
        { country: 'DE', status: 'PROTECTED', year: 2027, rule: "Author's life + 70 years" },
        { country: 'XK', status: 'UNKNOWN', year: null, rule: '' },
        { country: 'US', status: 'FREE', year: 2022, rule: '95 years after publication' },
        { country: '', status: 'FREE', year: 2000, rule: '' },
        { country: 'ZZ', status: 'LOCKED', year: null, rule: '' },
      ],
    });
    expect(unlocks?.readerFreeFrom).toBe(2027);
    expect(groupUnlocksByYear(unlocks!.countries).map((group) => [group.year, group.countries.map((c) => c.country)]))
      .toEqual([[2007, ['CA']], [2022, ['US']], [2027, ['DE']], [null, ['XK']]]);
    expect(parseWorkUnlocks({ title: 'no id' })).toBeNull();
  });

  it('names a country or falls back to its code', () => {
    expect(countryName('DE', 'en')).toBe('Germany');
    expect(countryName('??', 'en')).toBe('??');
  });
});
