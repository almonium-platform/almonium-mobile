import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PasswordAttempts } from './password-attempts';

describe('PasswordAttempts', () => {
  const email = 'reader@example.com';
  let now: number;
  let records: Map<string, string>;
  let attempts: PasswordAttempts;
  const storage = {
    read(key: string) { return Promise.resolve(records.get(key) ?? null); },
    write(key: string, value: string | null) {
      if (value) records.set(key, value);
      else records.delete(key);
      return Promise.resolve();
    },
  };

  beforeEach(() => {
    now = 100000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    records = new Map();
    attempts = new PasswordAttempts(storage);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  async function fail(code = 'auth/invalid-credential') {
    const error = Object.assign(new Error(), { code });
    const result = await attempts.check(email, () => Promise.reject(error)).catch((reason: unknown) => reason);
    expect(result).toBe(error);
  }

  it('shares escalating waits across sign-in and reauth, including after a restart', async () => {
    for (const wait of [0, 0, 0, 5, 15, 30, 60, 60]) {
      await fail();
      attempts = new PasswordAttempts(storage);
      if (!wait) continue;
      let calls = 0;
      now += wait * 1000 - 1;
      await attempts.check(' READER@example.com ', () => Promise.resolve(++calls)).catch(() => undefined);
      expect(calls).toBe(0);
      expect(await attempts.check('other@example.com', () => Promise.resolve('ok'))).toBe('ok');
      now++;
    }
    expect(await attempts.check(email, () => Promise.resolve('ok'))).toBe('ok');
    expect(records.size).toBe(0);
    await fail('auth/wrong-password');
    expect(await attempts.check(email, () => Promise.resolve(true))).toBe(true);
  });

  it('ignores network errors and waits a minute on a Firebase throttle', async () => {
    for (let i = 0; i < 5; i++) await fail('auth/network-request-failed');
    expect(records.size).toBe(0);
    await fail('auth/too-many-requests');
    const values: number[] = [];
    const stop = attempts.watch(email, seconds => values.push(seconds));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(values).toEqual([60]);
    now += 60_000;
    expect(await attempts.check(email, () => Promise.resolve(true))).toBe(true);
    await Promise.resolve();
    expect(values).toEqual([60, 0]);
    stop();
  });

  it('locks synchronously and still checks passwords when storage is unavailable', async () => {
    const unavailable = () => Promise.reject(new Error('offline'));
    const local = new PasswordAttempts({ read: unavailable, write: unavailable });
    const first = local.check(email, () => Promise.resolve(true));
    const second = local.check(email, () => Promise.resolve(true)).catch(() => false);
    expect(await first).toBe(true);
    expect(await second).toBe(false);
    for (let i = 0; i < 4; i++) {
      await local.check(email, () => Promise.reject(Object.assign(new Error(), { code: 'auth/wrong-password' }))).catch(() => undefined);
    }
    expect(await local.check(email, () => Promise.resolve(true)).catch(() => false)).toBe(false);
  });
});
