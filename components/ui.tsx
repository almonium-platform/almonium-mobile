import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Platform, Pressable, Switch, Text, TextInput, View } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';
import type { ComponentProps, PropsWithChildren, ReactNode } from 'react';

import { createThemedStyles, fonts, gradients, radii, shadows, titleLineHeight, useTheme } from '@/src/theme';

export function Title({ children }: PropsWithChildren) {
  const styles = useStyles();
  return <Text style={styles.title}>{children}</Text>;
}

export function Body({ children, muted = false }: PropsWithChildren<{ muted?: boolean }>) {
  const styles = useStyles();
  return <Text style={[styles.body, muted && styles.muted]}>{children}</Text>;
}

/** The name of a block, in sentence case and quiet, above its heading or its rows. */
export function SectionLabel({ children }: PropsWithChildren) {
  const styles = useStyles();
  return <Text style={styles.sectionLabel}>{children}</Text>;
}

/** A switch that is on is raspberry, like every other thing you press. */
export function Toggle({ value, onValueChange, ...props }: Pick<ComponentProps<typeof Switch>, 'value' | 'onValueChange' | 'disabled' | 'accessibilityLabel'>) {
  const { colors } = useTheme();
  return (
    <Switch
      {...props}
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: colors.track, true: colors.actionTrack }}
      thumbColor={value ? colors.action : Platform.OS === 'ios' ? colors.white : colors.metadata}
      ios_backgroundColor={colors.track}
      {...(Platform.OS === 'web' ? { activeThumbColor: colors.action } : {})}
    />
  );
}

export function Card({ children }: PropsWithChildren) {
  const styles = useStyles();
  return <View style={styles.card}>{children}</View>;
}

export function Field(props: ComponentProps<typeof TextInput>) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <TextInput
      placeholderTextColor={colors.muted}
      autoCapitalize="none"
      {...props}
      style={[styles.field, props.multiline && styles.fieldTall, props.style]}
    />
  );
}

/**
 * The web's premium title: serif ink filled with the plum-to-raspberry gradient. Premium-only, like
 * the gradient itself. The mask is the text; a transparent twin inside the gradient gives it a size.
 */
export function GradientText({ children, style }: { children: string; style?: StyleProp<TextStyle> }) {
  const { isDark } = useTheme();
  const styles = useStyles();
  return (
    <MaskedView maskElement={<Text style={style}>{children}</Text>}>
      <LinearGradient colors={isDark ? gradients.premiumDark : gradients.premium} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
        <Text style={[style, styles.gradientSizer]}>{children}</Text>
      </LinearGradient>
    </MaskedView>
  );
}

export function Button({
  children,
  loading,
  variant = 'primary',
  ...props
}: Omit<ComponentProps<typeof Pressable>, 'children'> & {
  children: ReactNode;
  loading?: boolean;
  variant?: 'primary' | 'premium' | 'secondary' | 'danger' | 'destructive' | 'text';
}) {
  const { colors, isDark } = useTheme();
  const styles = useStyles();
  const disabled = Boolean(props.disabled || loading);
  const content = loading ? (
    <ActivityIndicator
      color={
        disabled
          ? colors.disabledText
          : variant === 'primary'
          ? colors.onPrimary
          : variant === 'premium' || variant === 'destructive'
          ? colors.white
          : variant === 'danger'
            ? colors.danger
            : colors.ink
      }
    />
  ) : (
    <Text
      style={[
        styles.buttonText,
        variant === 'secondary' && styles.buttonTextSecondary,
        variant === 'danger' && styles.buttonTextDanger,
        variant === 'text' && styles.buttonTextPlain,
        disabled && styles.buttonTextDisabled,
      ]}>
      {children}
    </Text>
  );

  return (
    <Pressable
      {...props}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'danger' && styles.buttonDanger,
        variant === 'destructive' && styles.buttonDestructive,
        variant === 'text' && styles.buttonPlain,
        pressed && variant === 'primary' && styles.buttonPrimaryPressed,
        pressed && variant !== 'primary' && styles.pressed,
        disabled && (variant === 'text' ? styles.disabledPlain : styles.disabled),
      ]}>
      {variant === 'premium' && !disabled ? (
        <LinearGradient
          colors={isDark ? gradients.premiumDark : gradients.premium}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.buttonFill}>
          {content}
        </LinearGradient>
      ) : (
        content
      )}
    </Pressable>
  );
}

const useStyles = createThemedStyles((colors, isDark) => ({
  title: {
    fontFamily: fonts.serif,
    fontSize: 26,
    lineHeight: titleLineHeight(26),
    color: colors.ink,
  },
  sectionLabel: { color: colors.muted, fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 18 },
  body: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 23, color: colors.ink },
  muted: { color: colors.muted },
  card: {
    borderRadius: radii.card,
    padding: 16,
    gap: 12,
    backgroundColor: colors.surface,
    ...(isDark ? { borderWidth: 1, borderColor: colors.line } : shadows.card),
  },
  field: {
    minHeight: 48,
    borderRadius: radii.control,
    paddingHorizontal: 18,
    fontSize: 16,
    fontFamily: fonts.sans,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: isDark ? colors.nested : colors.white,
  },
  // A pill is a one-line shape; a field tall enough for several lines takes the panel's corners.
  fieldTall: {
    borderRadius: radii.panel,
  },
  button: {
    minHeight: 46,
    borderRadius: radii.control,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradientSizer: { opacity: 0 },
  buttonFill: {
    minHeight: 46,
    width: '100%',
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPrimary: { paddingHorizontal: 24, backgroundColor: colors.action },
  buttonPrimaryPressed: { backgroundColor: colors.actionPressed },
  buttonSecondary: {
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: 'transparent',
  },
  // The only filled red in the product: the commit button of an irreversible loss.
  buttonDestructive: { paddingHorizontal: 24, backgroundColor: colors.dangerFill },
  buttonDanger: {
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: 'transparent',
  },
  // The safe way out under one primary action: ink, no fill, no border. Never the only button.
  buttonPlain: { minHeight: 44, paddingHorizontal: 20, backgroundColor: 'transparent' },
  buttonText: { textAlign: 'center', paddingVertical: 6, color: colors.onPrimary, fontFamily: fonts.sansSemibold, fontSize: 15 },
  buttonTextSecondary: { color: colors.ink },
  buttonTextPlain: { color: colors.ink, fontSize: 15 },
  buttonTextDanger: { color: colors.danger },
  buttonTextDisabled: { color: colors.disabledText },
  pressed: { opacity: 0.75 },
  disabled: { paddingHorizontal: 24, backgroundColor: colors.disabled, borderColor: colors.disabled },
  disabledPlain: { opacity: 0.5 },
}));
