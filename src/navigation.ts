import type { SetupStep } from '@/src/types';

export function authenticatedDestination(
  hasFirebaseUser: boolean,
  hasProfile: boolean,
  setupStep?: SetupStep,
) {
  if (!hasFirebaseUser) return '/read' as const;
  if (!hasProfile) return '/(auth)/sign-in' as const;
  if (setupStep !== 'COMPLETED') return '/onboarding' as const;
  return '/(tabs)/home' as const;
}

// Android's default follows the system rotation lock. Only the reader follows the sensor directly.
export function readerOrientation(platform: string) {
  return platform === 'android' ? 'all' : 'default';
}
