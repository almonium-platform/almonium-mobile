import { describe, expect, it } from 'vitest';
import {chatEmbed} from './chat-embed';

describe('chat embeds', () => {
  const site = 'https://almonium.com';
  const id = '0198f1c2-8590-4000-8000-0123456789ab';
  const parse = (path: string) => chatEmbed(site + path, site);

  it('opens the shared object and keeps a caption', () => {
    expect(parse('/c/' + id)?.kind).toBe('card');
    expect(parse('/d/Xy123456')?.kind).toBe('deck');
    expect(parse('/books/the-trial-de')?.kind).toBe('book');
    expect(chatEmbed('Join me!\n' + site + '/play/cardgame/' + id, site)).toEqual({
      kind: 'game', id, caption: 'Join me!', url: site + '/play/cardgame/' + id,
    });
  });

  it('shows the exact shared meaning and keeps the word link separate', () => {
    const path = '/dictionary/fr/Caf%C3%A9%20noir';
    expect(parse(path + '?sense=abcdef12')?.picture).toBe(site + path + '/preview.png?sense=abcdef12');
    expect(parse(path)?.id).toBe('Café noir');
    expect(parse(path + '?via=share')?.picture).toBe(site + path + '/preview.png');
  });

  it('leaves other messages and untrusted links alone', () => {
    for (const path of ['.example/d/Xy123456', '@example.com/d/Xy123456', '/c/private', '/d/foo', '/books/../private',
      '/dictionary/en/%', '/dictionary/en/%2F', '/dictionary/en/%2e%2e', '/dictionary/en/run?sense=wrong',
      '/play/cardgame/' + id + '/join', '/d/Xy123456?redirect=/']) {
      expect(parse(path)).toBeNull();
    }
    expect(chatEmbed('https://example.com ' + site + '/d/Xy123456', site)).toBeNull();
  });
});
