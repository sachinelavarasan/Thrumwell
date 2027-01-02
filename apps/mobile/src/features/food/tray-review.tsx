import type { MealType, Portion } from '@thrumwell/db';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, BottomSheet, Button, ChipGroup, ErrorState, IconButton, Stepper } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { MaxContentWidth, Space } from '@/theme/tokens';

import { formatKcal, formatQuantity, MEAL_LABELS } from './format';
import { portionSteps, trayKcal, trayLines, type TrayLine, type TrayPick } from './tray';

const foodCount = (n: number) => (n === 1 ? '1 food' : `${n} foods`);
const portionId = (p: Portion) => `${p.quantity} ${p.unit}`;

/** What is picked so far, on the bottom edge of Add food. */
export function TrayBar({ tray, onReview }: { tray: readonly TrayPick[]; onReview: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: insets.bottom + Space.md },
      ]}>
      <View style={styles.barRow}>
        <View style={styles.flex} accessible accessibilityLiveRegion="polite">
          <AppText variant="bodyStrong">{foodCount(trayLines(tray).length)}</AppText>
          <AppText variant="bodySecondary" numeric>
            {formatKcal(trayKcal(tray))}
          </AppText>
        </View>
        <Button label="Review" onPress={onReview} />
      </View>
    </View>
  );
}

/** The last look before logging: every food with its amount, and the total. */
export function TrayReview({
  visible,
  tray,
  mealType,
  dayLabel,
  loggedKcal,
  saving,
  failed,
  note,
  onPortion,
  onRemove,
  onClose,
  onLog,
}: {
  visible: boolean;
  tray: readonly TrayPick[];
  mealType: MealType;
  dayLabel: string;
  /** Already in this meal, so a repeated entry is noticed. */
  loggedKcal: number;
  saving: boolean;
  failed: boolean;
  /** Something to know before logging, e.g. what wasn't understood. */
  note?: string | null;
  onPortion: (key: string, portion: Portion) => void;
  onRemove: (key: string) => void;
  onClose: () => void;
  onLog: () => void;
}) {
  const lines = trayLines(tray);
  const meal = MEAL_LABELS[mealType];
  return (
    <BottomSheet visible={visible} title={`${meal} · ${dayLabel}`} onClose={onClose}>
      <ScrollView style={styles.list} contentContainerStyle={styles.lines}>
        {lines.map((l) => (
          <Line key={l.key} line={l} onPortion={(p) => onPortion(l.key, p)} onRemove={() => onRemove(l.key)} />
        ))}
      </ScrollView>
      {note ? (
        <AppText variant="bodySecondary" color="warning">
          {note}
        </AppText>
      ) : null}
      {loggedKcal > 0 ? (
        <AppText variant="bodySecondary">
          {meal} already has {formatKcal(loggedKcal)} logged. This is added to it.
        </AppText>
      ) : null}
      {failed ? <ErrorState title="Couldn't add these foods" message="Nothing was saved. Try again." /> : null}
      <Button
        label={`Add ${foodCount(lines.length)} · ${formatKcal(trayKcal(tray))}`}
        onPress={onLog}
        disabled={lines.length === 0}
        loading={saving}
        fullWidth
      />
    </BottomSheet>
  );
}

function Line({ line, onPortion, onRemove }: { line: TrayLine; onPortion: (p: Portion) => void; onRemove: () => void }) {
  const { item, portions } = line;
  return (
    <View style={styles.line}>
      <View style={styles.lineHead}>
        <View style={styles.flex}>
          <AppText variant="bodyStrong">{item.name}</AppText>
          <AppText variant="bodySecondary" numeric>
            {formatKcal(item.calories)}
          </AppText>
        </View>
        <IconButton icon="close" label={`Remove ${item.name}`} color="textSecondary" onPress={onRemove} />
      </View>
      <Stepper
        label={`${item.name} amount`}
        value={item.quantity}
        onChange={(quantity) => onPortion({ quantity, unit: item.unit })}
        format={(q) => formatQuantity(q, item.unit)}
        {...portionSteps(item)}
      />
      {portions.length > 1 ? (
        <ChipGroup
          value={portionId(item)}
          options={portions.map((p) => ({ value: portionId(p), label: formatQuantity(p.quantity, p.unit) }))}
          onChange={(id) => onPortion(portions.find((p) => portionId(p) === id)!)}
          accessibilityLabel={`Usual amounts of ${item.name}`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Space.md, paddingHorizontal: Space.xl },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  list: { flexShrink: 1 },
  lines: { gap: Space.xxl },
  line: { gap: Space.sm },
  lineHead: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
});
