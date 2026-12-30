import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';

const limit = 6;

async function readLookups(key: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    const values: unknown = raw && JSON.parse(raw);
    return Array.isArray(values)
      ? values.filter((item): item is string => typeof item === 'string' && !!item.trim()).slice(0, limit)
      : [];
  } catch {
    return [];
  }
}

export function useRecentLookups(uid: string | undefined, language: string) {
  const key = `almonium:recent-lookups:${uid ? 'user:' + uid : 'guest'}:${language}`;
  const [list, setList] = useState<{key: string; entries: string[]}>();
  const pending = useRef<Promise<string[]>>(Promise.resolve([]));

  useEffect(() => {
    let active = true;
    pending.current = pending.current.then(() => readLookups(key)).then(entries => {
      if (active) setList({key, entries});
      return entries;
    });
    return () => { active = false; };
  }, [key]);

  // A shared word can arrive before storage has returned the previous searches.
  function remember(entry: string) {
    pending.current = pending.current.then(async previous => {
      const entries = [entry, ...previous.filter(item => item.toLowerCase() !== entry.toLowerCase())].slice(0, limit);
      setList({key, entries});
      await AsyncStorage.setItem(key, JSON.stringify(entries)).catch(() => undefined);
      return entries;
    });
  }

  function remove(entry: string | undefined, onFailure: () => void) {
    pending.current = pending.current.then(async previous => {
      try {
        const entries = entry === undefined ? [] : previous.filter(item => item !== entry);
        if (entries.length) await AsyncStorage.setItem(key, JSON.stringify(entries));
        else await AsyncStorage.removeItem(key);
        setList({key, entries});
        return entries;
      } catch {
        onFailure();
        return previous;
      }
    });
  }

  return {entries: list?.key === key ? list.entries : [], remember, remove};
}
