import { Platform } from 'react-native';

const localApiHost = Platform.OS === 'android' ? 'http://10.0.2.2:9998' : 'http://localhost:9998';

export const config = {
  apiBaseUrl: `${process.env.EXPO_PUBLIC_API_URL || localApiHost}/v1`,
  webBaseUrl: process.env.EXPO_PUBLIC_WEB_URL || 'https://almonium.com',
  // The address the stores list as support and the app offers under Legal; readers of each
  // other's words need a way to reach a person.
  supportEmail: 'support@almonium.com',
  // Stamped by CI on every update and build; empty for a local bundle.
  gitSha: process.env.EXPO_PUBLIC_GIT_SHA || '',
  // Whether a native build may show web prices and send the reader to almonium.com to buy or
  // manage a membership. Both stores forbid that outside the United States storefront, and the
  // app cannot tell storefronts apart without a billing module, so store builds ship with it off
  // and only explain what membership adds. The web build has no such rule.
  externalPurchaseLinks:
    Platform.OS === 'web' || process.env.EXPO_PUBLIC_EXTERNAL_PURCHASE_LINKS === 'true',
  // Public Stream application key, the counterpart of the token the backend mints on /users/me.
  // It must belong to the same Stream application as the API this build talks to, so the default
  // is the staging key that pairs with the default local backend.
  streamApiKey: process.env.EXPO_PUBLIC_STREAM_API_KEY || 'zjh3fpuaexy2',
  firebase: {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || 'AIzaSyCotfh0KzDpP3HniEfxyxoAw9HUFAA8gFs',
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || 'almonium.firebaseapp.com',
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'almonium',
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '33380019461',
    appId:
      process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '1:33380019461:web:6b4381869fdf5ec21ddb6c',
  },
  // PostHog product analytics. No key means analytics is a silent no-op.
  posthog: {
    apiKey: process.env.EXPO_PUBLIC_POSTHOG_KEY || undefined,
    host: process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com',
  },
  google: {
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
  },
} as const;
