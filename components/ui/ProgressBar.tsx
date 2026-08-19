import { StyleSheet, View } from 'react-native';

import { Colors, Radius } from '@/constants/Theme';

type Props = {
  /** 0..1; values outside the range are clamped. */
  value: number;
  color?: string;
  label?: string;
};

export function ProgressBar({ value, color = Colors.brand, label }: Props) {
  const clamped = Math.min(Math.max(Number.isFinite(value) ? value : 0, 0), 1);

  return (
    <View
      style={styles.track}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
    >
      <View style={[styles.fill, { width: `${clamped * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    height: 12,
    backgroundColor: Colors.border,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: Radius.pill,
  },
});
