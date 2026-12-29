import { afterEach, expect, it, vi } from 'vitest';
import { PasswordResetCooldown } from './password-reset';

afterEach(() => { vi.useRealTimers(); });

it('blocks a double tap and counts from completion for the same address', () => {
  vi.useFakeTimers();
  const cooldown = new PasswordResetCooldown();
  const email = 'learner@example.com';
  expect(cooldown.begin(email)).toBe(true);
  expect(cooldown.begin(email)).toBe(false);
  vi.advanceTimersByTime(2000);
  cooldown.finish(email, true);
  expect(cooldown.remaining(email)).toBe(60);
  vi.advanceTimersByTime(59999);
  expect(cooldown.begin(' LEARNER@example.com ')).toBe(false);
  expect(cooldown.begin('other@example.com')).toBe(true);
  cooldown.finish('other@example.com', false);
  expect(cooldown.remaining('other@example.com')).toBe(0);
  vi.advanceTimersByTime(1);
  expect(cooldown.begin(email)).toBe(true);
});
