/** Unit conversions. Storage is always metric (kg, cm); these are for display/input. */
export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;

export type WeightUnit = 'kg' | 'lb';
export type LengthUnit = 'cm' | 'in';

const round1 = (n: number) => Math.round(n * 10) / 10;

export const kgToLb = (kg: number): number => kg / KG_PER_LB;
export const lbToKg = (lb: number): number => lb * KG_PER_LB;
export const cmToIn = (cm: number): number => cm / CM_PER_IN;
export const inToCm = (inches: number): number => inches * CM_PER_IN;

/** Metric kg → value in `unit`, rounded to 0.1 for display. */
export function weightFromKg(kg: number, unit: WeightUnit): number {
  return round1(unit === 'kg' ? kg : kgToLb(kg));
}

/** Value entered in `unit` → kg (rounded to 0.1 kg for storage). */
export function weightToKg(value: number, unit: WeightUnit): number {
  return round1(unit === 'kg' ? value : lbToKg(value));
}

export function lengthFromCm(cm: number, unit: LengthUnit): number {
  return round1(unit === 'cm' ? cm : cmToIn(cm));
}

export function lengthToCm(value: number, unit: LengthUnit): number {
  return round1(unit === 'cm' ? value : inToCm(value));
}
