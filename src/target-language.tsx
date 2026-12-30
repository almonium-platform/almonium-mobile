import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import type { Learner } from './types';

interface TargetLanguage {
  activeLanguages: string[];
  language: string;
  chooseLanguage(code: string): void;
}

const TargetContext = createContext<TargetLanguage | null>(null);

export function useTargetLanguage() {
  const value = useContext(TargetContext);
  if (!value) throw new Error('Missing TargetLanguageProvider');
  return value;
}

type Props = PropsWithChildren<{ uid: string; learners: Pick<Learner, 'language' | 'active'>[] }>;

export function TargetLanguageProvider({ uid, learners, children }: Props) {
  const key = `almonium:target-language:${uid}`;
  const [picked, setPicked] = useState<string | null>();
  const activeLanguages = learners.filter(learner => learner.active).map(learner => learner.language);
  const language = picked && activeLanguages.includes(picked) ? picked : activeLanguages[0] ?? '';

  useEffect(() => {
    let current = true;
    void AsyncStorage.getItem(key).catch(() => null).then(saved => {
      if (current) setPicked(saved);
    });
    return () => { current = false; };
  }, [key]);

  function chooseLanguage(code: string) {
    if (!activeLanguages.includes(code)) return;
    setPicked(code);
    void AsyncStorage.setItem(key, code).catch(() => undefined);
  }

  // Remember the replacement when the chosen language is deleted or set aside.
  useEffect(() => {
    if (picked && language && picked !== language) {
      setPicked(language);
      void AsyncStorage.setItem(key, language).catch(() => undefined);
    }
  }, [key, language, picked]);

  // Wait for storage before mounting tabs. Even the first request (including shared text) needs the right language.
  if (picked === undefined) return null;
  return <TargetContext.Provider value={{ language, activeLanguages, chooseLanguage }}>{children}</TargetContext.Provider>;
}
