/**
 * Thrumwell design tokens — the only place colors, spacing, radii and type
 * styles are defined. Screens and components read them via `useTheme()`;
 * never hardcode a hex value elsewhere.
 */
import type { TextStyle } from 'react-native';

/**
 * Thrumwell is dark-only and editorial: a near-black canvas, two quiet
 * charcoal surface steps, soft-white type and a curated semantic palette
 * (sage/mint wellness, warm amber energy, soft blue hydration/distance,
 * lavender protein/recovery, muted coral fat/heart/active selection, soft gold
 * milestones). All hues are desaturated so data reads calmly.
 */
const dark = {
  background: '#080909',
  surface: '#141515',
  surfaceMuted: '#1C1E1E',
  text: '#F1F2EF',
  textSecondary: '#9B9F9C',
  textTertiary: '#7D817E',
  border: '#242626',
  accent: '#8CCBA4',
  accentMuted: '#1B2A21',
  onAccent: '#0B1711',
  positive: '#7FC39A',
  warning: '#D6A55C',
  warningMuted: '#2E2617',
  negative: '#D7786E',
  negativeMuted: '#2E1B19',
  overlay: 'rgba(0, 0, 0, 0.72)',
  // Frosted-glass chrome (floating tab bar).
  glass: 'rgba(28, 28, 28, 0.32)',
  glassFallback: 'rgba(28, 28, 28, 0.8)',
  glassBorder: 'rgba(255, 255, 255, 0.12)',
  glassHighlight: 'rgba(255, 255, 255, 0.12)',
  // Semantic category palette.
  calories: '#E3A46C',
  caloriesMuted: '#2D2116',
  protein: '#B7A0E0',
  proteinMuted: '#241E30',
  carbs: '#8CCBA4',
  carbsMuted: '#1B2A21',
  fat: '#E0867B',
  fatMuted: '#2E1C1A',
  fiber: '#74C6B8',
  fiberMuted: '#172926',
  water: '#7FBEE3',
  distance: '#7FBEE3',
  blueMuted: '#18252E',
  recovery: '#B7A0E0',
  coral: '#E0867B',
  coralMuted: '#2E1C1A',
  activity: '#8FC1A0',
  activityMuted: '#1A2920',
  gold: '#E5C06E',
  goldMuted: '#2D2616',
} as const;

export type ColorToken = keyof typeof dark;
export type Palette = Record<ColorToken, string>;

export const Colors: Palette = dark;

/** Spacing scale (plan §5): 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40. */
export const Space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
} as const;

/** One radius family: controls 12, cards 20, sheets 28. */
export const Radius = {
  sm: 8,
  md: 12,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

/** Minimum touch target (iOS HIG 44pt / Material 48dp — use the larger). */
export const TouchTarget = 48;

/** Hairline borders keep surfaces calm instead of shadows. */
export const Border = { width: 1 } as const;

export const FontFamily = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semiBold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extraBold: 'Manrope_800ExtraBold',
} as const;

export type TextVariant =
  'hero' | 'metric' | 'title' | 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodyStrong' | 'bodySecondary' | 'caption' | 'label';

/** Type scale (plan §5). Color is applied separately from the palette. */
export const Typography: Record<TextVariant, TextStyle> = {
  /** The one number a screen is about (calories left, current weight). */
  hero: { fontFamily: FontFamily.bold, fontSize: 56, lineHeight: 60, letterSpacing: -2 },
  /** Secondary headline numbers in stat rows. */
  metric: { fontFamily: FontFamily.semiBold, fontSize: 24, lineHeight: 30, letterSpacing: -0.6 },
  /** Large page headings. */
  title: { fontFamily: FontFamily.bold, fontSize: 32, lineHeight: 38, letterSpacing: -1 },
  display: { fontFamily: FontFamily.bold, fontSize: 40, lineHeight: 46, letterSpacing: -0.8 },
  h1: { fontFamily: FontFamily.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  h2: { fontFamily: FontFamily.semiBold, fontSize: 19, lineHeight: 25, letterSpacing: -0.3 },
  h3: { fontFamily: FontFamily.semiBold, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: FontFamily.medium, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: FontFamily.semiBold, fontSize: 16, lineHeight: 24 },
  bodySecondary: { fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: FontFamily.medium, fontSize: 12, lineHeight: 16 },
  label: {
    fontFamily: FontFamily.semiBold,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
};

/** Default text color per variant. */
export const VariantColor: Record<TextVariant, ColorToken> = {
  hero: 'text',
  metric: 'text',
  title: 'text',
  display: 'text',
  h1: 'text',
  h2: 'text',
  h3: 'text',
  body: 'text',
  bodyStrong: 'text',
  bodySecondary: 'textSecondary',
  caption: 'textSecondary',
  label: 'textTertiary',
};

export const MaxContentWidth = 720;

/** The logo's own gradients. For the brand mark only; UI uses the palette above. */
export const Brand = {
  crossbar: ['#4FE6BE', '#98EC8A', '#E9E858'],
  stem: ['#F5DB43', '#FF9F4A', '#FF5F62'],
} as const;
