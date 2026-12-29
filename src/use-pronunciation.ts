import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { useFocusEffect } from 'expo-router';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { config } from './config';
import { clipUri, type DiscoverLookup, type DiscoverPronunciation } from './discover';

type Reading = DiscoverPronunciation | undefined;
type Playback = { reading: Reading; cancel?: () => void };

// Android can pick the same regional voice for two different language tags.
async function androidVoice(tag: string) {
  const voices = await Speech.getAvailableVoicesAsync().catch(() => []);
  const matches = voices.filter(voice => voice.language.toLowerCase() === tag.toLowerCase());
  return (matches.find(voice => voice.identifier.endsWith('-local')) ?? matches[0])?.identifier;
}

// A fresh player per request keeps late events from a previous clip off the new reading.
function playRecording(request: Playback, uri: string, done: () => void, fallback: () => void) {
  const player = createAudioPlayer({ uri });
  // SDK 54 has no reliable load-error event on Android. Bound the wait for playback to start.
  const timeout = setTimeout(fallback, 4000);
  let disposed = false;
  const subscription = player.addListener('playbackStatusUpdate', status => {
    if (disposed) return;
    if (status.didJustFinish) {
      request.cancel?.();
      done();
    } else if (status.playbackState === 'failed') fallback();
    else if (status.playing) clearTimeout(timeout);
  });
  request.cancel = () => {
    disposed = true;
    clearTimeout(timeout);
    subscription.remove();
    player.remove();
  };
  player.play();
}

/** Recordings and device speech share one stop button, including on a change of word or screen. */
export function usePronunciation(word: string, language: string, lookup: DiscoverLookup | null) {
  const current = useRef<Playback | null>(null);
  const [active, setActive] = useState<Playback | null>(null);
  const [failed, setFailed] = useState(false);

  const stop = useCallback(() => {
    const previous = current.current;
    current.current = null;
    previous?.cancel?.();
    setActive(null);
    setFailed(false);
  }, []);
  useFocusEffect(useCallback(() => stop, [stop]));
  useEffect(() => stop, [stop, word, language, lookup]);

  function listen(reading?: DiscoverPronunciation) {
    const previous = current.current;
    stop();
    if (previous && previous.reading === reading) return;

    const request: Playback = { reading };
    current.current = request;
    setActive(request);
    const finish = (error = false) => {
      if (current.current !== request) return;
      current.current = null;
      setActive(null);
      setFailed(error);
    };
    const speak = async () => {
      if (current.current !== request) return;
      request.cancel?.();
      request.cancel = undefined;
      const tag = reading?.variety || language;
      try {
        const voice = Platform.OS === 'android' ? await androidVoice(tag) : undefined;
        if (current.current !== request) return;
        request.cancel = () => { void Speech.stop().catch(() => undefined); };
        Speech.speak(reading?.form || word, {
          language: tag,
          voice,
          onDone: () => finish(),
          onStopped: () => finish(),
          onError: () => finish(true),
        });
      } catch {
        finish(true);
      }
    };
    if (!reading?.clipUrl) return void speak();
    try {
      void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
      playRecording(request, clipUri(config.apiBaseUrl, reading.clipUrl), () => finish(), speak);
    } catch {
      void speak();
    }
  }

  return { listen, failed, playing: (reading?: DiscoverPronunciation) => !!active && active.reading === reading };
}
