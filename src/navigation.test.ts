import { describe, expect, it } from 'vitest';

import { authenticatedDestination, readerOrientation } from './navigation';

describe('authenticatedDestination', () => {
  it('sends signed-out sessions to auth', () => {
    expect(authenticatedDestination(false, false)).toBe('/read');
    expect(authenticatedDestination(true, false)).toBe('/(auth)/sign-in');
  });

  it('resumes onboarding at any incomplete step', () => {
    expect(authenticatedDestination(true, true, 'LANGUAGES')).toBe('/onboarding');
  });

  it('opens the learning home only after onboarding', () => {
    expect(authenticatedDestination(true, true, 'COMPLETED')).toBe('/(tabs)/home');
  });
});

describe('readerOrientation', () => {
  it('requests full sensor rotation on Android and keeps the iOS default', () => {
    expect(readerOrientation('android')).toBe('all');
    expect(readerOrientation('ios')).toBe('default');
  });
});
