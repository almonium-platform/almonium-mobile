import { Image } from 'expo-image';

/** The emblem, bare on the page as in the web's bar. */
export function BrandMark({ size = 48, onLoadEnd }: { size?: number; onLoadEnd?: () => void }) {
  return <Image onLoadEnd={onLoadEnd} source={require('../assets/images/almonium-logo.png')} style={{ width: size, height: size }} contentFit="contain" accessibilityLabel="Almonium" />;
}
