import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { Colors, Radius } from '@/constants/Theme';

const MAX_FRAME_SIZE = 300;
const CORNER_LENGTH = 36;
const CORNER_WIDTH = 4;

/**
 * Dims the camera preview and cuts out a rounded viewfinder in the middle.
 *
 * Built from four plain views instead of a Skia canvas: it costs no native
 * dependency, keeps the frame responsive to rotation and window size, and
 * leaves the middle untouched so the preview stays sharp where it matters.
 */
export default function Overlay() {
  const { width, height } = useWindowDimensions();
  const frame = Math.min(MAX_FRAME_SIZE, width * 0.75, height * 0.5);
  const gutterY = (height - frame) / 2;
  const gutterX = (width - frame) / 2;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[styles.dim, { height: gutterY }]} />
      <View style={styles.middleRow}>
        <View style={[styles.dim, { width: gutterX }]} />
        <View style={[styles.frame, { width: frame, height: frame }]}>
          <View style={[styles.corner, styles.topLeft]} />
          <View style={[styles.corner, styles.topRight]} />
          <View style={[styles.corner, styles.bottomLeft]} />
          <View style={[styles.corner, styles.bottomRight]} />
        </View>
        <View style={[styles.dim, { width: gutterX }]} />
      </View>
      <View style={[styles.dim, styles.flexible]} />
    </View>
  );
}

const styles = StyleSheet.create({
  dim: {
    backgroundColor: Colors.overlay,
  },
  flexible: {
    flex: 1,
  },
  middleRow: {
    flexDirection: 'row',
  },
  frame: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  corner: {
    position: 'absolute',
    width: CORNER_LENGTH,
    height: CORNER_LENGTH,
    borderColor: Colors.brand,
  },
  topLeft: {
    top: -1,
    left: -1,
    borderTopWidth: CORNER_WIDTH,
    borderLeftWidth: CORNER_WIDTH,
    borderTopLeftRadius: Radius.lg,
  },
  topRight: {
    top: -1,
    right: -1,
    borderTopWidth: CORNER_WIDTH,
    borderRightWidth: CORNER_WIDTH,
    borderTopRightRadius: Radius.lg,
  },
  bottomLeft: {
    bottom: -1,
    left: -1,
    borderBottomWidth: CORNER_WIDTH,
    borderLeftWidth: CORNER_WIDTH,
    borderBottomLeftRadius: Radius.lg,
  },
  bottomRight: {
    bottom: -1,
    right: -1,
    borderBottomWidth: CORNER_WIDTH,
    borderRightWidth: CORNER_WIDTH,
    borderBottomRightRadius: Radius.lg,
  },
});
