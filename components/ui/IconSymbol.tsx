import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { ComponentProps } from 'react';
import type { OpaqueColorValue, StyleProp, TextStyle } from 'react-native';

type MaterialIconName = ComponentProps<typeof MaterialIcons>['name'];

/**
 * SF Symbol names mapped onto their closest Material icon.
 *
 * The keys are real SF Symbols so `IconSymbol.ios.tsx` can render them natively;
 * every other platform falls back to the Material glyph named here.
 */
const MAPPING = {
  // Tab bar
  'tray.and.arrow.down.fill': 'cloud-download',
  'qrcode.viewfinder': 'qr-code-scanner',
  'doc.plaintext': 'description',

  // Actions
  'doc.badge.plus': 'note-add',
  'questionmark.circle': 'help-outline',
  trash: 'delete-outline',
  'square.and.arrow.up': 'share',
  'arrow.clockwise': 'refresh',
  'camera.fill': 'photo-camera',
  'bolt.fill': 'flash-on',
  'bolt.slash.fill': 'flash-off',

  // Status
  'checkmark.circle.fill': 'check-circle',
  'xmark.circle.fill': 'cancel',
  'exclamationmark.triangle.fill': 'warning',
  'chevron.right': 'chevron-right',
} as const satisfies Record<string, MaterialIconName>;

export type IconSymbolName = keyof typeof MAPPING;

type Props = {
  name: IconSymbolName;
  size?: number;
  color: string | OpaqueColorValue;
  style?: StyleProp<TextStyle>;
};

export function IconSymbol({ name, size = 24, color, style }: Props) {
  return <MaterialIcons name={MAPPING[name]} size={size} color={color} style={style} />;
}
