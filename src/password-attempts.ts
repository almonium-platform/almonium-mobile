// Shared by sign-in and reauthentication on this device. Firebase enforces its own limits.
const waits = [0, 0, 0, 0, 5, 15, 30, 60];
const invalid = new Set(['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found']);
export function passwordFailure(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
  if (code === 'auth/too-many-requests') return 'limited';
  return typeof code === 'string' && invalid.has(code) ? 'invalid' : null;
}

interface Failure { count: number; until: number }

interface AttemptStorage {
  read(email: string): Promise<string | null>;
  write(email: string, value: string | null): Promise<void>;
}

export class PasswordAttempts {
  private readonly pending = new Set<string>();
  private readonly fallback = new Map<string, Failure | null>();
  private readonly listeners = new Set<() => Promise<void>>();

  constructor(private readonly storage: AttemptStorage) {}

  async check<T>(address: string, verify: () => Promise<T>): Promise<T> {
    const email = address.trim().toLowerCase();
    if (this.pending.has(email)) throw new Error('Password check already in progress.');
    this.pending.add(email);
    try {
      const previous = await this.read(email);
      if (previous && previous.until > Date.now()) throw new Error('Wait before trying again.');
      let result: T;
      try {
        result = await verify();
      } catch (error) {
        const failure = passwordFailure(error);
        if (failure) {
          const count = failure === 'limited' ? 7 : Math.min(7, (previous?.count ?? 0) + 1);
          await this.save(email, { count, until: Date.now() + waits[count] * 1000 });
        }
        throw error;
      }
      await this.save(email, null);
      return result;
    } finally {
      this.pending.delete(email);
    }
  }

  // Use a deadline so backgrounding the app or suspending a tab doesn't extend the wait.
  watch(address: string, update: (seconds: number) => void) {
    const email = address.trim().toLowerCase();
    let timer: ReturnType<typeof setInterval> | undefined;
    let version = 0;
    const refresh = async () => {
      const request = ++version;
      const until = (await this.read(email))?.until ?? 0;
      if (request !== version) return;
      clearInterval(timer);
      const tick = () => {
        const remaining = Math.max(0, Math.ceil((until - Date.now()) / 1000));
        update(remaining);
        if (!remaining) clearInterval(timer);
      };
      if (until > Date.now()) timer = setInterval(tick, 1000);
      tick();
    };
    this.listeners.add(refresh);
    void refresh();
    return () => {
      version++;
      clearInterval(timer);
      this.listeners.delete(refresh);
    };
  }

  refresh() {
    for (const notify of this.listeners) void notify();
  }

  private async read(email: string): Promise<Failure | null> {
    if (this.fallback.has(email)) return this.fallback.get(email) ?? null;
    try {
      const raw = await this.storage.read(email);
      const value = raw ? JSON.parse(raw) as Failure : null;
      if (value && Number.isInteger(value.count) && value.count > 0 && value.count <= 7 &&
          Number.isFinite(value.until) && value.until <= Date.now() + 60_000) return value;
    } catch {
      // Storage can be disabled or contain an invalid record.
    }
    return null;
  }

  private async save(email: string, value: Failure | null) {
    try {
      await this.storage.write(email, value && JSON.stringify(value));
      this.fallback.delete(email);
    } catch {
      // A storage failure must never turn valid credentials into a failed login.
      this.fallback.set(email, value);
    }
    this.refresh();
  }
}
