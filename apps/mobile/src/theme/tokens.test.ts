import { describe, expect, it } from '@jest/globals';

import { Colors, Ink, Tones, type ColorToken } from './tokens';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT: ColorToken[] = ['text', 'textSecondary', 'textTertiary', 'accent', 'positive', 'warning', 'negative'];
const CATEGORY: ColorToken[] = ['calories', 'protein', 'carbs', 'fat', 'fiber', 'water', 'distance', 'recovery', 'coral', 'activity', 'gold'];
const TINT = Object.values(Tones).map((t): [ColorToken, ColorToken] => [t.ink, t.fill]);

describe('theme colours', () => {
  const failing = (pairs: [ColorToken, ColorToken][]) =>
    pairs.filter(([fg, bg]) => contrast(Ink[fg], Colors[bg]) < 4.5).map(([fg, bg]) => `${fg} on ${bg}`);

  it('keeps text and icons readable on every surface', () => {
    const surfaces: ColorToken[] = ['background', 'surface'];
    expect(failing([...TEXT, ...CATEGORY].flatMap((t) => surfaces.map((s): [ColorToken, ColorToken] => [t, s])))).toEqual([]);
  });

  it('keeps tinted chips and filled buttons readable', () => {
    expect(failing([...TINT, ['positive', 'accentMuted'], ['onAccent', 'accent']])).toEqual([]);
  });

  it('keeps the dark feature card readable', () => {
    const on: ColorToken[] = ['onFeature', 'onFeatureMuted', 'lime', 'featureWarning'];
    expect(failing(on.flatMap((t): [ColorToken, ColorToken][] => [[t, 'feature'], [t, 'featureRaised']]))).toEqual([]);
  });

  it('keeps text readable on the soft green of picked days, tabs and controls', () => {
    const soft: ColorToken[] = ['surfaceMuted', 'accentMuted'];
    expect(failing(soft.flatMap((s) => (['text', 'textSecondary', 'accent'] as const).map((t): [ColorToken, ColorToken] => [t, s])))).toEqual([]);
  });
});
