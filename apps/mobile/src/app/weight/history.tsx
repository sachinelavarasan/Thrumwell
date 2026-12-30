import { weightFromKg, weightTrend } from '@thrumwell/nutrition-core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';

import { LineChart } from '@/components/charts/charts';
import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ErrorState, IconButton, ListRow, LoadingState, SegmentedControl, Surface } from '@/components/ui';
import { todayLocal } from '@/features/food/format';
import {
  formatBodyWeight,
  formatChange,
  HISTORY_RANGES,
  rangeStart,
  shortDate,
  type HistoryRange,
} from '@/features/progress/format';
import { useWeighIns } from '@/features/progress/queries';
import { useSettings } from '@/features/settings/use-settings';
import { Space } from '@/theme/tokens';

export default function WeightHistoryScreen() {
  const today = todayLocal();
  const [range, setRange] = useState<HistoryRange>('3m');
  const settings = useSettings();
  // Load everything so the trend at the start of a range is seeded by earlier readings.
  const all = useWeighIns('', today);
  const unit = settings.data?.weightUnit ?? 'kg';

  const trend = useMemo(() => weightTrend(all.data ?? []), [all.data]);
  const from = rangeStart(range, today);
  const visible =
    all.data && trend.length ? trend.map((t, i) => ({ ...t, entry: all.data[i]! })).filter((p) => p.entry.localDate >= from) : [];
  const first = visible[0];
  const last = visible[visible.length - 1];

  return (
    <ScreenContainer>
      <StackHeader
        title="All weigh-ins"
        right={<IconButton icon="plus" label="Log weight" onPress={() => router.push('/weight/log')} />}
      />
      {all.isError ? (
        <ErrorState title="Couldn't load your weigh-ins" />
      ) : !all.data || !settings.data ? (
        <LoadingState />
      ) : all.data.length === 0 ? (
        <Surface muted style={styles.card}>
          <AppText variant="bodySecondary">No weigh-ins yet.</AppText>
          <Button label="Log weight" icon="scale-bathroom" onPress={() => router.push('/weight/log')} />
        </Surface>
      ) : (
        <>
          <SegmentedControl value={range} options={HISTORY_RANGES} onChange={setRange} accessibilityLabel="Time range" />
          <Surface style={styles.card}>
            {first && last ? (
              <>
                <AppText variant="h3">Trend {formatChange(last.trendKg - first.trendKg, unit)}</AppText>
                <LineChart
                  data={visible.map((p) => ({ date: p.entry.localDate, label: shortDate(p.entry.localDate), value: weightFromKg(p.trendKg, unit) }))}
                  accessibilityLabel={`Weight trend from ${formatBodyWeight(first.trendKg, unit)} to ${formatBodyWeight(last.trendKg, unit)} over ${visible.length} weigh-ins`}
                />
              </>
            ) : (
              <AppText variant="bodySecondary">No weigh-ins in this range.</AppText>
            )}
            <AppText variant="caption">
              The line is your smoothed trend, so a single high or low day doesn’t swing it. Daily readings vary with water and
              food.
            </AppText>
          </Surface>
          <Surface padded={false}>
            {[...visible].reverse().map((p, i, arr) => (
              <ListRow
                key={p.entry.id}
                title={formatBodyWeight(p.entry.weightKg, unit)}
                subtitle={`${shortDate(p.entry.localDate)} · trend ${formatBodyWeight(p.trendKg, unit)}`}
                onPress={() => router.push({ pathname: '/weight/log', params: { id: p.entry.id } })}
                last={i === arr.length - 1}
              />
            ))}
          </Surface>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: { gap: Space.md },
});
