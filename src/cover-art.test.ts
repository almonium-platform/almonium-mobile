import { describe, expect, it, vi } from 'vitest';

import { bookInk, coverImageUrl, parseCoverArt, titleFit, titleInitial } from './cover-art';

vi.mock('@/src/config', () => ({ config: { apiBaseUrl: 'https://api.test/v1' } }));

describe('cover art', () => {
  it('prints a book in one of the inks, the same every time', () => {
    expect(bookInk('stoker-dracula')).toBe(bookInk('stoker-dracula'));
    expect(bookInk('stoker-dracula')).toMatch(/^#[0-9A-F]{6}$/);
  });
  it('takes the first letter after an article for a cover without art', () => {
    expect(titleInitial('The Idiot')).toBe('I');
    expect(titleInitial('L’Étranger')).toBe('É');
    expect(titleInitial('“Dracula”')).toBe('D');
  });
  it('sets a long word smaller instead of breaking it', () => {
    expect(titleFit('Dracula')).toBe('large');
    expect(titleFit('Donaudampfschifffahrtsgesellschaft')).toBe('line');
  });
  it('keeps only complete entries of the answer', () => {
    const art = { workSlug: 'a', imageVersion: '1', focusX: 50, focusY: 40 };
    expect(parseCoverArt([art, { workSlug: 'b' }, null])).toEqual([art]);
    expect(parseCoverArt(null)).toEqual([]);
  });
  it('names the picture’s version, so a new drawing is not read from the cache', () => {
    expect(coverImageUrl({ workSlug: 'a b', imageVersion: '2' })).toMatch(/\/public\/covers\/a%20b\/image\?v=2$/);
  });
});
