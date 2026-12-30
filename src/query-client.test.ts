import { MutationObserver, onlineManager } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { api } from './api';
import { queryClient } from './query-client';

const device = vi.hoisted(() => ({
  report: (_state: {isConnected: boolean | null; isInternetReachable: boolean | null}) => {},
  getIdToken: vi.fn(),
}));
vi.mock('@react-native-community/netinfo', () => ({default: {
  addEventListener(report: typeof device.report) { device.report = report; return () => {}; },
}}));
vi.mock('@react-native-async-storage/async-storage', () => ({default: {}}));
vi.mock('react-native', () => ({Platform: {OS: 'web'}}));
vi.mock('@/src/firebase', () => ({auth: {currentUser: {getIdToken: device.getIdToken}}}));
vi.mock('@/src/config', () => ({config: {apiBaseUrl: 'https://example.test'}}));

it('reads downloads without a network and rejects an offline action without replaying it later', async () => {
  queryClient.mount();
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  try {
    device.report({isConnected: null, isInternetReachable: null});
    expect(onlineManager.isOnline()).toBe(true);
    device.report({isConnected: true, isInternetReachable: false});
    expect(onlineManager.isOnline()).toBe(false);
    await expect(queryClient.fetchQuery({queryKey: ['offline-books'], queryFn: async () => ['book']})).resolves.toEqual(['book']);
    await expect(api.discover('book', 'EN', 'DE')).rejects.toThrow('You’re offline.');
    const action = new MutationObserver(queryClient, {mutationFn: () => api.requestEntry('book', 'EN')});
    await expect(action.mutate()).rejects.toThrow('You’re offline.');
    device.report({isConnected: true, isInternetReachable: true});
    await queryClient.resumePausedMutations();
    expect(device.getIdToken).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    onlineManager.setOnline(true);
    queryClient.unmount();
    queryClient.clear();
    vi.unstubAllGlobals();
  }
});
