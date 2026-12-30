import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import NetInfo from '@react-native-community/netinfo';
import { AppState, Platform } from 'react-native';

import { ApiError } from '@/src/api';
import { shouldDehydrateQuery } from './query-persistence';

focusManager.setEventListener((setFocused) => {
  if (Platform.OS === 'web') return () => undefined;
  const subscription = AppState.addEventListener('change', (state) => {
    setFocused(state === 'active');
  });
  return () => subscription.remove();
});

onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => setOnline(state.isConnected !== false && state.isInternetReachable !== false)),
);

export const queryClient = new QueryClient({
  defaultOptions: {
    // User actions finish now. The API rejects offline requests, and local actions still work.
    mutations: { networkMode: 'always' },
    queries: {
      staleTime: 30_000,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
        return failureCount < 2;
      },
    },
  },
});

// The manifest is on the device, including on a cold start with no network.
queryClient.setQueryDefaults(['offline-books'], { networkMode: 'always' });

export const queryPersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'almonium:query-cache:v1',
  throttleTime: 1_000,
});

export const persistOptions = {
  persister: queryPersister,
  maxAge: 24 * 60 * 60 * 1_000,
  buster: 'mobile-v1',
  dehydrateOptions: { shouldDehydrateQuery },
};
