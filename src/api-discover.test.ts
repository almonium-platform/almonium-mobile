import { afterEach, expect, it, vi } from 'vitest';

import { api } from './api';
import { auth } from './firebase';

vi.mock('@/src/firebase', () => ({ auth: { get currentUser() { return null; } } }));
vi.mock('@/src/config', () => ({ config: { apiBaseUrl: 'https://api.example.test/v1' } }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('looks a word up anonymously and shapes a response that lacks the lexicon fields', async () => {
  const fetchMock = vi.fn().mockImplementation(
    async () =>
      new Response(
        JSON.stringify({
          entry: 'Haus',
          sourceContext: null,
          language: 'DE',
          translationLanguage: 'EN',
          provider: 'free-dictionary',
          frequency: null,
          senses: [{ index: 1, headword: 'Haus', partOfSpeech: 'noun', transcription: null, translations: ['house'] }],
        }),
        { status: 200 },
      ),
  );
  vi.stubGlobal('fetch', fetchMock);

  const lookup = await api.discover('Haus', 'DE', 'EN', 'Das Haus ist alt.', true, undefined, false, 4);

  expect(fetchMock).toHaveBeenLastCalledWith(
    'https://api.example.test/v1/public/discover/lookup/DE/EN?entry=Haus&context=Das+Haus+ist+alt.&wordStart=4',
    expect.objectContaining({ headers: { Accept: 'application/json' } }),
  );
  expect(lookup.pronunciations).toEqual([]);
  expect(lookup.senses[0]).toMatchObject({ translations: ['house'], definition: null, cefr: null, examples: [] });
});

it('polls the contextual lookup until the selected phrase is available', async () => {
  vi.useFakeTimers();
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({status: 'pending'}), {status: 202}))
    .mockResolvedValueOnce(new Response(JSON.stringify({entry: 'turn down', senses: []})));
  vi.stubGlobal('fetch', fetchMock);
  const lookup = api.discover('down', 'EN', 'DE', 'They turned it down.');
  await vi.advanceTimersByTimeAsync(2000);
  expect((await lookup).entry).toBe('turn down');
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('passes the saved occurrence sense into a book lookup', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({senses: []})));
  vi.stubGlobal('fetch', fetchMock);
  const senseId = 'ac56eeb4-bc4d-4df2-87b9-40e06d2b8681';
  await api.discover('stand', 'DE', 'EN', 'Er stand auf.', true, senseId);
  expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('senseId')).toBe(senseId);
});

it('sends an explicit generation request with the member bearer token', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({word: 'look upon', state: 'QUEUED'})));
  vi.stubGlobal('fetch', fetchMock);
  const member = vi.spyOn(auth, 'currentUser', 'get').mockReturnValue({getIdToken: async () => 'test-token'} as NonNullable<typeof auth.currentUser>);
  try {
    expect((await api.requestEntry('look upon', 'EN')).state).toBe('QUEUED');
    expect(fetchMock).toHaveBeenCalledWith('https://api.example.test/v1/lexicon/EN/requests', expect.objectContaining({
      method: 'POST', body: JSON.stringify({entry: 'look upon'}), headers: expect.objectContaining({Authorization: 'Bearer test-token'}),
    }));
  } finally { member.mockRestore(); }
});

it('checks the whole expression without sending a generation request', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response('true'));
  vi.stubGlobal('fetch', fetchMock);
  expect(await api.recognizesEntry('in the long run', 'EN')).toBe(true);
  expect(fetchMock.mock.calls[0][0]).toBe('https://api.example.test/v1/public/lexicon/en/recognized?text=in+the+long+run');
});

it('asks how the writing of a missing entry stands, and reads a state it does not know as not wanted', async () => {
  const fetchMock = vi
    .fn()
    .mockImplementationOnce(async () => new Response(JSON.stringify({ word: 'flânerie', state: 'WRITING' }), { status: 200 }))
    .mockImplementationOnce(async () => new Response(JSON.stringify({ word: null, state: 'SOMETHING_NEW' }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);

  expect(await api.discoverWanted('flâneries', 'FR')).toEqual({ word: 'flânerie', state: 'WRITING' });
  expect(fetchMock).toHaveBeenLastCalledWith(
    'https://api.example.test/v1/public/discover/wanted/FR?entry=fl%C3%A2neries&wait=20',
    expect.objectContaining({ headers: { Accept: 'application/json' } }),
  );
  expect(await api.discoverWanted('flâneries', 'FR')).toEqual({ word: null, state: 'NOT_WANTED' });
});

it('lets a held request run for thirty seconds, and gives it up when the sheet stops waiting', async () => {
  const signals: AbortSignal[] = [];
  const fetchMock = vi.fn().mockImplementation(
    (_url: string, init: { signal: AbortSignal }) =>
      new Promise((_resolve, reject) => {
        signals.push(init.signal);
        init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      }),
  );
  vi.stubGlobal('fetch', fetchMock);
  vi.useFakeTimers();

  const held = expect(api.discoverWanted('flâneries', 'FR')).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(29_000);
  expect(signals[0].aborted).toBe(false);
  await vi.advanceTimersByTimeAsync(1_000);
  expect(signals[0].aborted).toBe(true);
  await held;

  const stop = new AbortController();
  const stopped = expect(api.discoverWanted('flâneries', 'FR', stop.signal)).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(0);
  expect(signals[1].aborted).toBe(false);
  stop.abort();
  expect(signals[1].aborted).toBe(true);
  await stopped;
});

it('checks a member’s remaining attempts without starting a resolution', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({premium: false, remaining: 2})));
  vi.stubGlobal('fetch', fetchMock);
  const member = vi.spyOn(auth, 'currentUser', 'get').mockReturnValue({getIdToken: async () => 'test-token'} as NonNullable<typeof auth.currentUser>);
  try {
    expect(await api.contextAllowance()).toEqual({premium: false, remaining: 2});
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.example.test/v1/discover/context-allowance');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer test-token');
  } finally {
    member.mockRestore();
  }
});

it('reads shared passages publicly and sends explicit requests with the member token', async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({status: 'unresolved'})))
    .mockResolvedValueOnce(new Response(JSON.stringify({status: 'completed', sentences: []})));
  vi.stubGlobal('fetch', fetchMock);
  expect((await api.resolvePassage('EN', 'Turn it down.')).status).toBe('unresolved');
  expect(fetchMock.mock.calls[0][0]).toContain('/public/discover/resolve/EN');
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({text: 'Turn it down.'});
  const member = vi.spyOn(auth, 'currentUser', 'get').mockReturnValue({getIdToken: async () => 'test-token'} as NonNullable<typeof auth.currentUser>);
  try {
    await api.requestResolution('EN', 'Turn it down.', 'down', 8);
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.example.test/v1/discover/resolve/EN');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({text: 'Turn it down.', entry: 'down', wordStart: 8});
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer test-token');
  } finally {
    member.mockRestore();
  }
});

it('asks for book sentences without a token, and a refusal is an error for the sheet to pass over', async () => {
  const example = {
    text: 'All kinds of mornings are interesting.', wordStart: 4, wordEnd: 9, chapterSequence: 4,
    book: { editionSlug: 'anne-b1', title: 'Anne of Green Gables', author: 'L. M. Montgomery', cefrLevel: 'B1', editionType: 'adaptation' },
  };
  const fetchMock = vi.fn()
    .mockImplementationOnce(async () => new Response(JSON.stringify({ entry: 'kind of', language: 'EN', senses: [{ senseKey: 'a', examples: [example] }] })))
    .mockImplementationOnce(async () => new Response(JSON.stringify({ entry: 'kind of', language: 'EN', senses: [] })))
    .mockImplementationOnce(async () => new Response('{}', { status: 503 }));
  vi.stubGlobal('fetch', fetchMock);

  expect(await api.bookExamples('kind of', 'EN')).toEqual([{ senseKey: 'a', examples: [example] }]);
  expect(fetchMock).toHaveBeenLastCalledWith(
    'https://api.example.test/v1/public/discover/examples/EN?entry=kind+of',
    expect.objectContaining({ headers: { Accept: 'application/json' } }),
  );
  expect(await api.bookExamples('kind of', 'EN')).toEqual([]);
  await expect(api.bookExamples('kind of', 'EN')).rejects.toThrow();
});

it('checks the public cache for late answers without spending another attempt', async () => {
  vi.useFakeTimers();
  const member = vi.spyOn(auth, 'currentUser', 'get').mockReturnValue({getIdToken: async () => 'test-token'} as NonNullable<typeof auth.currentUser>);
  try {
    const fetchMock = vi.fn()
      .mockImplementationOnce(async () => {
        vi.setSystemTime(Date.now() + 119000);
        return new Response(JSON.stringify({status: 'pending'}));
      })
      .mockResolvedValueOnce(new Response(JSON.stringify({status: 'unresolved'})))
      .mockResolvedValueOnce(new Response(JSON.stringify({status: 'completed'})));
    vi.stubGlobal('fetch', fetchMock);
    const result = api.requestResolution('EN', 'bank and bank', 'bank', 9);
    await vi.advanceTimersByTimeAsync(7000);
    expect((await result).status).toBe('completed');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    for (const [url, init] of fetchMock.mock.calls.slice(1)) {
      expect(url).toBe('https://api.example.test/v1/public/discover/resolve/EN');
      expect(JSON.parse(init.body)).toEqual({text: 'bank and bank', entry: 'bank', wordStart: 9});
      expect(init.headers.Authorization).toBeUndefined();
    }
  } finally {
    member.mockRestore();
  }
});

it('recovers a whole-text poll after a disconnect and a gateway error', async () => {
  vi.useFakeTimers();
  const member = vi.spyOn(auth, 'currentUser', 'get').mockReturnValue({getIdToken: async () => 'test-token'} as NonNullable<typeof auth.currentUser>);
  try {
    const text = 'I sat on the river bank opposite the bank where I keep my money';
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({status: 'pending'}), {status: 202}))
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce(new Response(null, {status: 502}))
      .mockResolvedValueOnce(new Response(JSON.stringify({status: 'completed'})));
    vi.stubGlobal('fetch', fetchMock);
    const result = api.requestResolution('EN', text);
    await vi.advanceTimersByTimeAsync(5000);
    expect((await result).status).toBe('completed');
    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (const [url, init] of fetchMock.mock.calls) {
      expect(url).toBe('https://api.example.test/v1/discover/resolve/EN');
      expect(JSON.parse(init.body)).toEqual({text});
    }
  } finally { member.mockRestore(); }
});

it('stops polling on an access denial', async () => {
  vi.useFakeTimers();
  const member = vi.spyOn(auth, 'currentUser', 'get').mockReturnValue({getIdToken: async () => 'test-token'} as NonNullable<typeof auth.currentUser>);
  try {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({status: 'pending'})))
      .mockResolvedValueOnce(new Response(null, {status: 403}));
    vi.stubGlobal('fetch', fetchMock);
    const failure = expect(api.requestResolution('EN', 'A bank.')).rejects.toMatchObject({status: 403});
    await vi.advanceTimersByTimeAsync(2000);
    await failure;
    expect(fetchMock).toHaveBeenCalledTimes(2);
  } finally { member.mockRestore(); }
});

it('keeps the translation cache public and only buys with a member token', async () => {
  const member = vi.spyOn(auth, 'currentUser', 'get').mockReturnValue({getIdToken: async () => 'test-token'} as NonNullable<typeof auth.currentUser>);
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response('{"lines":[]}'))
    .mockResolvedValueOnce(new Response('{"lines":["Банк був зачинений."]}'));
  vi.stubGlobal('fetch', fetchMock);
  const text = ['The bank was closed.'];
  try {
    expect(await api.translatePassage('EN', 'UK', text)).toEqual([]);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.example.test/v1/public/discover/translate/EN/UK');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
    expect(await api.translatePassage('EN', 'UK', text, 'discover')).toEqual(['Банк був зачинений.']);
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.example.test/v1/discover/translate/EN/UK');
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer test-token');
    expect(fetchMock.mock.calls[1][1].body).toBe(JSON.stringify(text));
    fetchMock.mockResolvedValueOnce(new Response('{"lines":["Банк був зачинений."]}'));
    expect(await api.translatePassage('EN', 'UK', text, 'reader')).toEqual(['Банк був зачинений.']);
    expect(fetchMock.mock.calls[2][0]).toBe('https://api.example.test/v1/reader/translate/EN/UK');
    expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe('Bearer test-token');
    expect(fetchMock.mock.calls[2][1].body).toBe(JSON.stringify(text));
  } finally { member.mockRestore(); }
});

it('reads saved sense translations in a single public request without sending passage text', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({shore: ['берег']})));
  vi.stubGlobal('fetch', fetchMock);
  expect(await api.senseTranslations('EN', 'UK', ['shore', 'finance'])).toEqual({shore: ['берег']});
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith('https://api.example.test/v1/public/discover/translations/EN/UK',
    expect.objectContaining({method: 'POST', body: JSON.stringify(['shore', 'finance'])}));
});

it('uses the bearer credential for private observations and paged history', async () => {
  const member = vi.spyOn(auth, 'currentUser', 'get').mockReturnValue({getIdToken: async () => 'test-token'} as NonNullable<typeof auth.currentUser>);
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, {status: 204}))
    .mockResolvedValueOnce(new Response(JSON.stringify({events: [], more: false})));
  vi.stubGlobal('fetch', fetchMock);
  try {
    await api.recordEncounter({language: 'EN', source: 'DISCOVER', kind: 'INSPECTED', entries: ['go on']});
    await api.wordHistory('EN', 'go on', 20);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.example.test/v1/encounters');
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.example.test/v1/encounters/EN?entry=go+on&offset=20');
    for (const [, init] of fetchMock.mock.calls) expect(init.headers.Authorization).toBe('Bearer test-token');
  } finally {
    member.mockRestore();
  }
});

it('creates a daily story only on request and keeps reads and bookmarks private', async () => {
  const member = vi.spyOn(auth, 'currentUser', 'get').mockReturnValue({getIdToken: async () => 'daily'} as NonNullable<typeof auth.currentUser>);
  const fetchMock = vi.fn().mockImplementation(async () => new Response('{}'));
  vi.stubGlobal('fetch', fetchMock);
  try {
    await api.dailyRead('EN');
    await api.createDailyRead('EN', false);
    await api.dailyHistory('EN', true, '2026-12-30');
    await api.openDailyRead('EN', 'story');
    await api.bookmarkDailyRead('EN', 'story', false);
    const offset = -new Date().getTimezoneOffset();
    expect(fetchMock.mock.calls.map(([url, init]) => [url.split('/daily-reads/')[1], init.method ?? 'GET'])).toEqual([
      [`EN?offset=${offset}`, 'GET'], [`EN?offset=${offset}&queue=false`, 'POST'],
      ['EN/history?saved=true&before=2026-12-30', 'GET'], ['EN/story', 'GET'], ['EN/story/bookmark?saved=false', 'PUT'],
    ]);
    for (const [, init] of fetchMock.mock.calls) expect(init.headers.Authorization).toBe('Bearer daily');
  } finally {
    member.mockRestore();
  }
});

it('keeps story creation open through provider failover but still times it out', async () => {
  vi.useFakeTimers();
  const member = vi.spyOn(auth, 'currentUser', 'get').mockReturnValue({getIdToken: async () => 'daily'} as NonNullable<typeof auth.currentUser>);
  const pending = vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_, reject) => {
    init.signal?.addEventListener('abort', () => reject(new DOMException('Timeout', 'AbortError')));
  }));
  vi.stubGlobal('fetch', pending);
  try {
    const result = expect(api.createDailyRead('EN', true)).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(29_000);
    expect(pending.mock.calls[0][1].signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(6_000);
    await result;
    expect(pending).toHaveBeenCalledTimes(1);
  } finally {
    member.mockRestore();
  }
});

it('only requests new grammar translations with a member token', async () => {
  const send = vi.fn().mockImplementation(async () => new Response('{"status":"pending"}', {status: 202}));
  vi.stubGlobal('fetch', send);
  await api.grammarTranslation('saved', 'ES');
  expect(send).toHaveBeenCalledWith('https://api.example.test/v1/public/discover/grammar/ES',
    expect.objectContaining({body: '{"ref":"saved"}'}));
  const member = vi.spyOn(auth, 'currentUser', 'get').mockReturnValue({getIdToken: async () => 'token'} as NonNullable<typeof auth.currentUser>);
  try {
    expect(await api.grammarTranslation('saved', 'ES')).toEqual({status: 'pending'});
    expect(send).toHaveBeenLastCalledWith('https://api.example.test/v1/discover/grammar/ES',
      expect.objectContaining({headers: expect.objectContaining({Authorization: 'Bearer token'})}));
  } finally {
    member.mockRestore();
  }
});
