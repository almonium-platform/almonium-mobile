import { describe, expect, it } from 'vitest';
import {chatEmbed, passagePath, quizAnswer, quizLink} from './chat-embed';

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

  it('shares a round without a key and ignores malformed quizzes', () => {
    const link = quizLink(parse('/c/' + id)!);
    expect(chatEmbed('Try this\n' + link.url, site)).toEqual({...link, caption: 'Try this'});
    expect(parse('/c/' + id + '?quiz=0')).toBeNull();
    expect(parse('/c/' + id + '?quiz=123&answer=b')).toBeNull();
    const question = {prompt: 'mer', language: 'FR', reverse: false, choices: ['tide', 'sand', 'sea', 'wave']};
    expect(quizAnswer(question, {entry: 'mer', translations: ['sea']})).toBe('sea');
    expect(quizAnswer(question, {entry: 'mer', translations: ['sand', 'sea']})).toBeUndefined();
    expect(quizAnswer({...question, reverse: true}, {entry: 'sand', translations: []})).toBe('sand');
  });

  it('keeps the chapter and the selected text separate from the caption and other query parameters', () => {
    const path = passagePath('emma-en', 0, ' Sea & sky? +  50% ');
    expect(parse(path)).toEqual({kind: 'passage', id: 'emma-en', chapter: 0, text: 'Sea & sky? + 50%', url: site + path, caption: ''});
    expect(parse(path + '&extra=1')).toBeNull();
    expect(parse('/books/emma-en/2?passage=%')).toBeNull();
    expect(parse('/books/emma-en/2?passage=' + 'x'.repeat(301))).toBeNull();
    expect(parse(passagePath('emma-en', 2, '海'.repeat(300)))?.kind).toBe('passage');
    expect(parse('/play/cardgame/' + id + '?result=1')?.kind).toBe('result');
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
