import type { FoodRecord } from '@thrumwell/db';
import { gramsPerUnit, type FoodWeightUnit } from '@thrumwell/nutrition-core';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { InputField, SegmentedControl } from '@/components/ui';
import { Space } from '@/theme/tokens';

import { parsePositive } from './format';

export const MAX_GRAMS = 5000;

/** Units a food can be logged in: its serving unit (if any) and the user's weight unit. */
export function unitsFor(food: Pick<FoodRecord, 'servingUnit'>, weight: FoodWeightUnit = 'g'): string[] {
  return food.servingUnit === 'g' ? [weight] : [food.servingUnit, weight];
}

/** A weight-only food starts at 100 g (3.5 oz); a food with a serving unit at 1 serving. */
export function defaultPortion(
  food: Pick<FoodRecord, 'servingUnit'>,
  weight: FoodWeightUnit = 'g',
): { quantity: number; unit: string } {
  if (food.servingUnit !== 'g') return { quantity: 1, unit: food.servingUnit };
  return weight === 'oz' ? { quantity: 3.5, unit: 'oz' } : { quantity: 100, unit: 'g' };
}

const UNIT_LABELS: Record<string, string> = { g: 'grams', oz: 'ounces' };

/**
 * Quantity text + unit state. Switching unit keeps the same amount of food
 * (1 bowl of 200 g → 200 g). `quantity` is null while the text is invalid.
 */
export function usePortion(initial: { quantity: number; unit: string }, servingGrams: number | null) {
  const [text, setText] = useState(String(initial.quantity));
  const [unit, setUnitState] = useState(initial.unit);
  const parsed = parsePositive(text);
  const grams = parsed == null ? null : parsed * gramsPerUnit(unit, servingGrams ?? 0);
  const quantity = parsed != null && grams != null && grams <= MAX_GRAMS ? parsed : null;
  const error =
    text.trim() === ''
      ? 'Enter an amount'
      : parsed == null
        ? 'Enter a number greater than 0'
        : quantity == null
          ? `That's more than ${MAX_GRAMS / 1000} kg — check the amount`
          : undefined;

  const setUnit = (next: string) => {
    if (next === unit) return;
    const from = gramsPerUnit(unit, servingGrams ?? 0);
    const to = gramsPerUnit(next, servingGrams ?? 0);
    if (parsed != null && from > 0 && to > 0) {
      // Whole grams; two decimals for ounces and servings.
      const step = next === 'g' ? 1 : 100;
      setText(String(Math.round(((parsed * from) / to) * step) / step));
    }
    setUnitState(next);
  };

  return { text, setText, unit, setUnit, quantity, error };
}

export function PortionFields({ portion, units }: { portion: ReturnType<typeof usePortion>; units: string[] }) {
  return (
    <View style={styles.wrap}>
      <InputField
        label="Amount"
        value={portion.text}
        onChangeText={portion.setText}
        keyboardType="decimal-pad"
        selectTextOnFocus
        suffix={portion.unit}
        error={portion.error}
      />
      {units.length > 1 ? (
        <SegmentedControl
          value={portion.unit}
          options={units.map((u) => ({ value: u, label: UNIT_LABELS[u] ?? u }))}
          onChange={portion.setUnit}
          accessibilityLabel="Unit"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Space.md },
});
