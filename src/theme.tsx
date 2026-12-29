import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AccessibilityInfo,
  Appearance,
  Platform,
  StyleSheet,
  useColorScheme,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

/** Almonium's semantic light palette. Components should consume it through useTheme(). */
export const colors = {
  ink: '#2C2530',
  muted: '#5F5560',
  metadata: '#766A75',
  canvas: '#F9F6F5',
  surface: '#FFFFFF',
  nested: '#F9F6F5',
  overlay: '#FFFFFF',
  primary: '#5A1A74',
  primaryLight: '#E0C4EE',
  primaryDark: '#48177D',
  primaryPressed: '#3A1462',
  // Raspberry is what you press, plum is what you follow or what is already chosen: every main button, filled or
  // outlined, and a switch that is on take `action`; links, labels, levels, progress and a chosen state take `primary`.
  action: '#872657',
  actionPressed: '#561236',
  /** The track under a switch that is on; its thumb takes `action`. */
  actionTrack: '#E9C6D6',
  premium: '#8F2356',
  // Chat surfaces, from the social build reference: your own bubble and the Saved Messages
  // emblem share one plum; channel emblems take the deeper, quieter one.
  chatMine: '#872657',
  chatChannel: '#6E2A5E',
  accentSoft: '#F1E6F6',
  accentBorder: '#D9C3E5',
  // The mark on a word or a sentence in a text: pink, so it never reads as a chosen control.
  highlight: '#F7E3EC',
  line: '#EDEBE8',
  border: '#D8CFD6',
  // A segmented control's track and its selected segment: the track is a warm grey a step
  // below the page ground, so the control reads as one object rather than a pill beside words.
  track: '#ECE5EA',
  trackThumb: '#FFFFFF',
  disabled: '#E8E2E6',
  disabledText: '#8B8290',
  danger: '#FA4666',
  // #FA4666 is an error ink: it only reaches 3.4:1 as a fill, so destructive fills take the darkened step.
  dangerFill: '#C4213C',
  dangerSoft: '#FFE3E9',
  success: '#2F7468',
  successSoft: '#E4F0EC',
  // The step after the done ones in a row of progress bars (a book being prepared): the same green,
  // lighter, so "next" reads as the success state still to come rather than a new accent.
  successMuted: '#A9CBC2',
  // A state the reader cannot change, said without alarm: a book still under copyright. Amber,
  // matching the web client's chip; never a decoration or an action colour.
  caution: '#8A5A2A',
  cautionSoft: '#F6EBDC',
  reader: '#33292E',
  // Companion text in the reader (design L4): a translation that sits inline with the sentence it
  // follows, two steps of ink under the body so the eye reads the primary first.
  companion: '#7E7E7E',
  languageRail: '#6C7FA8',
  languageRailSoft: '#CDD4E2',
  onPrimary: '#FFFFFF',
  white: '#FFFFFF',
  scrim: 'rgba(44,37,48,0.72)',
} as const;

export type ThemeColors = { [Key in keyof typeof colors]: string };

/** Dark values preserve semantic roles rather than literally inverting light values. */
export const darkColors: ThemeColors = {
  ink: '#F1EAEF',
  muted: '#BEB2C2',
  metadata: '#8D8298',
  canvas: '#14111A',
  surface: '#1E1A26',
  nested: '#272130',
  overlay: '#2E2736',
  primary: '#B07BD0',
  primaryLight: '#E0C4EE',
  primaryDark: '#CBA3E0',
  primaryPressed: '#9059BC',
  action: '#D98BA8',
  actionPressed: '#C27491',
  actionTrack: '#6B3F52',
  premium: '#B24A76',
  chatMine: '#7A2350',
  chatChannel: '#6E2A5E',
  accentSoft: '#30243A',
  accentBorder: '#60456F',
  highlight: '#3F2C39',
  line: '#332C3C',
  border: '#453D51',
  track: '#272130',
  trackThumb: '#3B3346',
  disabled: '#2A2433',
  disabledText: '#6E637A',
  danger: '#FF8FA3',
  dangerFill: '#C4213C',
  dangerSoft: '#2A1A22',
  success: '#3DD69B',
  successSoft: '#12332A',
  successMuted: '#1F6A50',
  caution: '#E2B98A',
  cautionSoft: '#3A2B1F',
  reader: '#E4DAE2',
  companion: '#B9B0B7',
  languageRail: '#7D5C93',
  languageRailSoft: '#453D51',
  onPrimary: '#14111A',
  white: '#F1EAEF',
  scrim: 'rgba(10,8,14,0.72)',
};

export type AppearancePreference = 'light' | 'dark' | 'system';
/** Reduce motion follows the OS by default; the App tab can override it in either direction. */
export type MotionPreference = 'system' | 'reduced' | 'full';
type NamedStyles<T> = { [Property in keyof T]: ViewStyle | TextStyle | ImageStyle };

const APPEARANCE_STORAGE_KEY = 'almonium.appearance';
const MOTION_STORAGE_KEY = 'almonium.motion';

type ThemeContextValue = {
  appearance: AppearancePreference;
  colors: ThemeColors;
  isDark: boolean;
  ready: boolean;
  motion: MotionPreference;
  /** True when anything that moves an object across the screen should render its final frame instead. */
  reduceMotion: boolean;
  setAppearance(appearance: AppearancePreference): Promise<void>;
  setMotion(motion: MotionPreference): Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isAppearancePreference(value: string | null): value is AppearancePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

function isMotionPreference(value: string | null): value is MotionPreference {
  return value === 'system' || value === 'reduced' || value === 'full';
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const [appearance, setAppearanceState] = useState<AppearancePreference>('system');
  const [motion, setMotionState] = useState<MotionPreference>('system');
  const [systemReducesMotion, setSystemReducesMotion] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    void AccessibilityInfo.isReduceMotionEnabled().then(setSystemReducesMotion).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReducesMotion);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([
      AsyncStorage.getItem(APPEARANCE_STORAGE_KEY),
      AsyncStorage.getItem(MOTION_STORAGE_KEY),
    ])
      .then(([storedAppearance, storedMotion]) => {
        if (!active) return;
        if (isAppearancePreference(storedAppearance)) setAppearanceState(storedAppearance);
        if (isMotionPreference(storedMotion)) setMotionState(storedMotion);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    Appearance.setColorScheme(appearance === 'system' ? null : appearance);
  }, [appearance, ready]);

  const setAppearance = useCallback(async (next: AppearancePreference) => {
    setAppearanceState(next);
    try {
      await AsyncStorage.setItem(APPEARANCE_STORAGE_KEY, next);
    } catch {
      // The in-memory selection still applies for this session.
    }
  }, []);

  const setMotion = useCallback(async (next: MotionPreference) => {
    setMotionState(next);
    try {
      await AsyncStorage.setItem(MOTION_STORAGE_KEY, next);
    } catch {
      // The in-memory selection still applies for this session.
    }
  }, []);

  const isDark = appearance === 'dark' || (appearance === 'system' && systemScheme === 'dark');
  const reduceMotion = motion === 'reduced' || (motion === 'system' && systemReducesMotion);
  const value = useMemo<ThemeContextValue>(
    () => ({
      appearance,
      colors: isDark ? darkColors : colors,
      isDark,
      ready,
      motion,
      reduceMotion,
      setAppearance,
      setMotion,
    }),
    [appearance, isDark, ready, motion, reduceMotion, setAppearance, setMotion],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}

/**
 * Every text style gets a face of ours. A style that says a size or a weight and no family used to fall
 * back to the phone's own font, so half the app was set in Roboto or San Francisco. A weight picks the cut
 * and is then dropped: Android would thicken a face that is already semibold.
 */
export function setType(styles: object) {
  for (const style of Object.values(styles) as TextStyle[]) {
    if (style.fontSize === undefined && style.fontWeight === undefined && style.fontFamily === undefined) continue;
    const weight = style.fontWeight === 'bold' ? 700 : Number(style.fontWeight ?? 400) || 400;
    if (!style.fontFamily) style.fontFamily = weight >= 600 ? fonts.sansSemibold : weight >= 500 ? fonts.sansMedium : fonts.sans;
    if (style.fontFamily === fonts.serifRegular && style.fontStyle === 'italic') {
      style.fontFamily = fonts.serifItalic;
      delete style.fontStyle;
    }
    delete style.fontWeight;
    // A tight title keeps room under its last line for the tails of g and y, which Android would clip.
    const size = style.fontSize;
    if (style.fontFamily === fonts.serif && size && style.lineHeight && style.lineHeight < size * 1.45) style.paddingBottom ??= Math.ceil(size * 0.08);
  }
}

export function createThemedStyles<T extends NamedStyles<T>>(
  factory: (palette: ThemeColors, isDark: boolean) => T,
) {
  const lightDefinition = factory(colors, false);
  const darkDefinition = factory(darkColors, true);
  setType(lightDefinition);
  setType(darkDefinition);
  const light = StyleSheet.create(lightDefinition);
  for (const style of Object.values(darkDefinition)) {
    const themedStyle = style as ViewStyle;
    const raised = Boolean(themedStyle.shadowOpacity || themedStyle.boxShadow);
    if (themedStyle.backgroundColor === darkColors.surface && raised) {
      themedStyle.borderWidth ??= 1;
      themedStyle.borderColor ??= darkColors.line;
      themedStyle.shadowOpacity = 0;
      themedStyle.elevation = 0;
      delete themedStyle.boxShadow;
    }
  }
  const dark = StyleSheet.create(darkDefinition);
  return function useThemedStyles() {
    return useTheme().isDark ? dark : light;
  };
}

export const gradients = {
  auth: ['#F4E5EC', colors.canvas, '#EEE7F4'] as const,
  authDark: [darkColors.nested, darkColors.canvas, darkColors.surface] as const,
  premium: [colors.premium, colors.primary] as const,
  premiumDark: [darkColors.premium, darkColors.primaryPressed] as const,
} as const;

export const fonts = {
  serif: 'Literata_600SemiBold',
  serifRegular: 'Literata_400Regular',
  serifItalic: 'Literata_400Regular_Italic',
  sans: 'IBMPlexSans_400Regular',
  sansMedium: 'IBMPlexSans_500Medium',
  sansSemibold: 'IBMPlexSans_600SemiBold',
} as const;

/** Running serif text: a sentence, a hook, a description. */
export const serifLineHeight = (fontSize: number) => Math.ceil(fontSize * 1.49);

/** A serif title: set tight, as on the web, so two lines read as one heading. */
export const titleLineHeight = (fontSize: number) => Math.ceil(fontSize * 1.22);

export const radii = { inline: 8, control: 999, panel: 16, card: 16, sheet: 24, paper: 4 } as const;

/**
 * Android draws an elevation shadow from the view's outline, and on current devices that outline
 * comes back rectangular for a rounded surface, so a grey wedge shows at every corner. RN's own
 * `boxShadow` follows the border radius, so Android takes that; iOS keeps the layer shadow. A CSS
 * blur spreads over twice the Core Animation radius, hence the doubled third value.
 */
type Shadow = Pick<ViewStyle, 'shadowColor' | 'shadowOpacity' | 'shadowRadius' | 'shadowOffset'> & { boxShadow?: string };

const raise = (opacity: number, radius: number, y: number): Shadow =>
  Platform.select<Shadow>({
    android: { boxShadow: `0 ${y}px ${radius * 2}px rgba(0, 0, 0, ${opacity})` },
    default: {
      shadowColor: '#000000',
      shadowOpacity: opacity,
      shadowRadius: radius,
      shadowOffset: { width: 0, height: y },
    },
  });

export const shadows = {
  card: raise(0.1, 3, 1),
  media: raise(0.15, 5, 2),
  field: raise(0.07, 4, 1),
  /** The selected segment of a segmented control: lifted a hair off its track. */
  segment: raise(0.08, 1, 1),
} as const;
