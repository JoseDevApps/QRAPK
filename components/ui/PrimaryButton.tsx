import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { IconSymbol, type IconSymbolName } from '@/components/ui/IconSymbol';
import { Colors, FontSizes, Fonts, Radius, Spacing } from '@/constants/Theme';

type Variant = 'primary' | 'secondary' | 'danger';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconSymbolName;
  loading?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  style?: ViewStyle;
};

const VARIANTS: Record<Variant, { background: string; border: string; foreground: string }> = {
  primary: { background: Colors.brand, border: Colors.brand, foreground: Colors.textInverse },
  secondary: { background: 'transparent', border: Colors.brand, foreground: Colors.brand },
  danger: { background: 'transparent', border: Colors.denied, foreground: Colors.denied },
};

/**
 * The single button used across the app. Replaces the ad-hoc `TouchableOpacity`
 * blocks that each screen previously re-styled by hand, and adds the pressed,
 * disabled, busy and accessibility states those were missing.
 */
export function PrimaryButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  accessibilityHint,
  style,
}: Props) {
  const palette = VARIANTS[variant];
  const isInactive = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isInactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isInactive, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: palette.background,
          borderColor: palette.border,
          opacity: isInactive ? 0.45 : pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator color={palette.foreground} size="small" />
        ) : (
          icon && <IconSymbol name={icon} size={20} color={palette.foreground} />
        )}
        <Text style={[styles.label, { color: palette.foreground }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: Radius.md,
    borderWidth: 1.5,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    // Comfortably above the 48dp Android touch-target minimum.
    minHeight: 52,
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  label: {
    fontFamily: Fonts.display,
    fontSize: FontSizes.subtitle,
    letterSpacing: 0.5,
  },
});
