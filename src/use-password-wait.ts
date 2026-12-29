import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { useEffect, useState } from 'react';
import { t } from './i18n';
import { PasswordAttempts, passwordFailure } from './password-attempts';

async function storageKey(email: string) {
  return 'password-attempts:' + await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, email);
}

export const passwordAttempts = new PasswordAttempts({
  async read(email) {
    return AsyncStorage.getItem(await storageKey(email));
  },
  async write(email, value) {
    const key = await storageKey(email);
    if (value) await AsyncStorage.setItem(key, value);
    else await AsyncStorage.removeItem(key);
  },
});

export function passwordMessage(error: unknown) {
  switch (passwordFailure(error)) {
    case 'invalid': return t('Check your email and password.');
    case 'limited': return t('Too many attempts.');
    default: return '';
  }
}

export function usePasswordWait(email?: string | null) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    setSeconds(0);
    if (email?.includes('@')) return passwordAttempts.watch(email, setSeconds);
  }, [email]);
  return seconds;
}
