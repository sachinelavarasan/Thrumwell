/**
 * Thrumwell design tokens — the only place colors, spacing, radii and type
 * styles are defined. Screens and components read them via `useTheme()`;
 * never hardcode a hex value elsewhere.
 */
import type { TextStyle, ViewStyle } from 'react-native';

/**
 * Thrumwell has one light theme: warm off-white paper, pine-green actions, one
 * deep green feature card per screen with lime on it, and one warm accent
 * (`gold`) kept for streaks and milestones. Each kind of data has its own hue.
 * Those hues are for fills such as bars, rings and dots; text and icons use `Ink`.
 */
const palette = {
  background: '#F8F9F3',
  surface: '#FFFFFF',
  surfaceMuted: '#EAF0E4',
  text: '#17291F',
  textSecondary: '#516055',
  textTertiary: '#5F6C62',
  border: '#DCE3D8',
  /** Edge of something you can type in or press. */
  borderStrong: '#C4D5C5',
  accent: '#183C2B',
  accentMuted: '#DCE8D4',
  onAccent: '#FFFFFF',
  /** The screen's one dark card, and what sits on it. */
  feature: '#112D20',
  featureRaised: '#183C2B',
  featureLine: '#2E5940',
  onFeature: '#FFFFFF',
  onFeatureMuted: '#C4D5C5',
  lime: '#DBF494',
  /** Over a target, on the dark card. */
  featureWarning: '#F2B27E',
  positive: '#1F7341',
  warning: '#D9963A',
  warningMuted: '#FBF0DC',
  negative: '#B03A2E',
  negativeMuted: '#FBE9E5',
  overlay: 'rgba(17, 45, 32, 0.44)',
  calories: '#E9A46B',
  caloriesMuted: '#FCEFE2',
  protein: '#A995D5',
  proteinMuted: '#F1EDFA',
  carbs: '#8BCB91',
  carbsMuted: '#E8F5E6',
  fat: '#E88E79',
  fatMuted: '#FCEBE6',
  fiber: '#78BEB5',
  fiberMuted: '#E3F3F1',
  water: '#77B7DD',
  distance: '#77B7DD',
  blueMuted: '#E5F1F9',
  recovery: '#A995D5',
  coral: '#E88E79',
  coralMuted: '#FCEBE6',
  activity: '#6FB27C',
  activityMuted: '#E6F2E4',
  gold: '#C8743F',
  goldMuted: '#F8DFC9',
} as const;

export type ColorToken = keyof typeof palette;
export type Palette = Record<ColorToken, string>;

export const Colors: Palette = palette;

/**
 * The pastels are too faint to read on white (about 2:1), so text and icons in
 * those hues use these darker shades. Each keeps 4.5:1 on every surface
 * and on its own muted tint (checked in tokens.test.ts).
 */
export const Ink: Palette = {
  ...palette,
  warning: '#8A5710',
  calories: '#AD5410',
  protein: '#6A50A8',
  carbs: '#2F7440',
  fat: '#A84630',
  fiber: '#1F6F67',
  water: '#22678F',
  distance: '#22678F',
  recovery: '#6A50A8',
  coral: '#A84630',
  activity: '#2F7440',
  gold: '#8B421D',
};

/** What lifts a card off the page: white on ivory is nearly invisible without an edge and a soft shadow. */
export const Card: ViewStyle = {
  borderWidth: 1,
  borderColor: palette.border,
  boxShadow: '0px 1px 2px rgba(17, 45, 32, 0.03), 0px 2px 8px rgba(17, 45, 32, 0.03)',
};

/** A sheet rising over the page. */
export const SheetShadow: ViewStyle = { boxShadow: '0px -8px 32px rgba(17, 45, 32, 0.12)' };

/**
 * What a tinted badge, tag or tile means: its pastel wash, and the token its
 * text and icon use. Pick by meaning, never for decoration.
 */
export const Tones = {
  neutral: { fill: 'surfaceMuted', ink: 'textSecondary' },
  accent: { fill: 'accentMuted', ink: 'accent' },
  warning: { fill: 'warningMuted', ink: 'warning' },
  negative: { fill: 'negativeMuted', ink: 'negative' },
  calories: { fill: 'caloriesMuted', ink: 'calories' },
  protein: { fill: 'proteinMuted', ink: 'protein' },
  carbs: { fill: 'carbsMuted', ink: 'carbs' },
  fat: { fill: 'fatMuted', ink: 'fat' },
  fiber: { fill: 'fiberMuted', ink: 'fiber' },
  water: { fill: 'blueMuted', ink: 'water' },
  heart: { fill: 'coralMuted', ink: 'coral' },
  activity: { fill: 'activityMuted', ink: 'activity' },
  gold: { fill: 'goldMuted', ink: 'gold' },
} as const satisfies Record<string, { fill: ColorToken; ink: ColorToken }>;

export type Tone = keyof typeof Tones;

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

/** One radius family: controls 12, cards 20, the screen's hero 24, sheets 28. */
export const Radius = {
  sm: 8,
  md: 12,
  lg: 20,
  hero: 24,
  xl: 28,
  pill: 999,
} as const;

/** Minimum touch target (iOS HIG 44pt / Material 48dp — use the larger). */
export const TouchTarget = 48;

export const Border = { width: 1 } as const;

export const FontFamily = {
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semiBold: 'Figtree_600SemiBold',
  bold: 'Figtree_700Bold',
  extraBold: 'Figtree_800ExtraBold',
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
  h2: { fontFamily: FontFamily.bold, fontSize: 19, lineHeight: 25, letterSpacing: -0.3 },
  h3: { fontFamily: FontFamily.semiBold, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: FontFamily.medium, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: FontFamily.semiBold, fontSize: 16, lineHeight: 24 },
  bodySecondary: { fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: FontFamily.medium, fontSize: 12, lineHeight: 16 },
  label: {
    fontFamily: FontFamily.semiBold,
    fontSize: 13,
    lineHeight: 18,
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
  label: 'textSecondary',
};

export const MaxContentWidth = 720;

/** The logo's own gradients. For the brand mark only; UI uses the palette above. */
export const Brand = {
  crossbar: ['#4FE6BE', '#98EC8A', '#E9E858'],
  stem: ['#F5DB43', '#FF9F4A', '#FF5F62'],
} as const;
