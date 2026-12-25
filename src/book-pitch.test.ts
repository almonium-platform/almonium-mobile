import { describe, expect, it } from 'vitest';

import { bookHook, bookPitch } from './book-pitch';

describe('the line that sells a book in a list', () => {
  it('is the hook the server sent', () => {
    expect(bookHook({ id: 'a', hook: 'The novel that shamed an empire.' })).toBe('The novel that shamed an empire.');
    expect(bookHook({ id: 'a', hook: '  A summer that ends a childhood. ' })).toBe('A summer that ends a childhood.');
  });
  it('is nothing for a book with no pitch, whether the key is null or was never sent', () => {
    expect(bookHook({ id: 'a', hook: null })).toBeNull();
    expect(bookHook({ id: 'a' })).toBeNull();
    expect(bookHook({ id: 'a', hook: '   ' })).toBeNull();
  });
  it('never throws on an answer of another shape', () => {
    expect(bookHook({ id: 'a', hook: 7 })).toBeNull();
    expect(bookHook({ id: 'a', hook: { text: 'x' } })).toBeNull();
    expect(bookHook(null)).toBeNull();
    expect(bookHook(undefined)).toBeNull();
    expect(bookHook('book')).toBeNull();
  });
});

describe('the pitch on the book page', () => {
  const hook = 'The novel that shamed an empire.';
  const whyRead = 'A clerk finds what his employers do overseas and writes it down. It is angry, funny and short.';

  it('carries the line and the paragraph when both are sent', () => {
    expect(bookPitch({ id: 'a', hook, whyRead })).toEqual({ hook, whyRead });
  });
  it('carries whichever one is sent', () => {
    expect(bookPitch({ id: 'a', hook, whyRead: null })).toEqual({ hook, whyRead: null });
    expect(bookPitch({ id: 'a', whyRead })).toEqual({ hook: null, whyRead });
  });
  it('is nothing when both are null, blank or missing, as the server answers today', () => {
    expect(bookPitch({ id: 'a', hook: null, whyRead: null })).toBeNull();
    expect(bookPitch({ id: 'a', hook: '', whyRead: ' ' })).toBeNull();
    expect(bookPitch({ id: 'a' })).toBeNull();
    expect(bookPitch(null)).toBeNull();
  });
  it('never throws on an answer of another shape', () => {
    expect(bookPitch({ id: 'a', hook: 3, whyRead: ['x'] })).toBeNull();
  });
});
