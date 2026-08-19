/**
 * QRPass design tokens.
 *
 * The app is a scanner used in dark venues, so it commits to a single dark
 * palette instead of following the system colour scheme. Keeping the values
 * here means a screen never hard-codes `'#009FE3'` again.
 */

export const Colors = {
  background: '#000000',
  surface: '#101418',
  surfaceAlt: '#161C22',
  border: '#243039',

  brand: '#009FE3',
  brandDim: '#00618B',

  text: '#FFFFFF',
  textMuted: '#9BA7B0',
  textInverse: '#000000',

  approved: '#2FBF71',
  denied: '#EF233C',
  duplicate: '#F4A72C',

  overlay: 'rgba(0, 0, 0, 0.6)',
} as const;

/** Background used by the scan result sheet for each outcome. */
export const ResultColors = {
  APPROVED: Colors.approved,
  DENIED: Colors.denied,
  DUPLICATE: Colors.duplicate,
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 20,
  pill: 999,
} as const;

export const Fonts = {
  /** Registered in `app/_layout.tsx` and embedded natively by the expo-font plugin. */
  display: 'ProtestStrike',
} as const;

export const FontSizes = {
  caption: 13,
  body: 15,
  subtitle: 18,
  title: 22,
  display: 32,
  hero: 40,
} as const;
