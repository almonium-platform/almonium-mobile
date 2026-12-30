import { useEffect, useState } from 'react';
import { Keyboard, Platform, useWindowDimensions } from 'react-native';

/**
 * Edge-to-edge Android keeps the full window behind the keyboard. The hide event reports
 * the height between the system bars as screenY, so explicitly clear the inset on hide.
 * iOS scroll views adjust their own insets.
 */
export function useAndroidKeyboardInset() {
  const { height } = useWindowDimensions();
  const [top, setTop] = useState(() => Platform.OS === 'android' ? Keyboard.metrics()?.screenY : undefined);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', event => setTop(event.endCoordinates.screenY));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTop(undefined));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return top === undefined ? 0 : Math.max(0, height - top);
}
