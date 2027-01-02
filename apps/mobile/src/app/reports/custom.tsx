import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, ChipGroup } from '@/components/ui';
import { DateButton } from '@/features/calendar/date-button';
import { todayLocal } from '@/features/food/format';
import { periodLabel } from '@/features/progress/format';
import { PeriodReport } from '@/features/reports/period-report';
import { presetOf, presetRange, RANGE_PRESETS, withEnd } from '@/features/reports/range';
import { Space } from '@/theme/tokens';

/** A report between any two dates, up to a year apart. */
export default function CustomReportScreen() {
  const today = todayLocal();
  const [range, setRange] = useState(() => presetRange('30', today));
  const { from, to } = range;
  return (
    <PeriodReport title="Custom report" period={periodLabel(from, to)} fileKey={`${from}-to-${to}`} from={from} to={to} inPeriod="in this period">
      <View style={styles.picker}>
        <ChipGroup
          value={presetOf(range, today)}
          options={RANGE_PRESETS}
          onChange={(p) => setRange(presetRange(p, today))}
          accessibilityLabel="Period"
        />
        {(['from', 'to'] as const).map((end) => (
          <View key={end} style={styles.row}>
            <AppText variant="bodySecondary" style={styles.end}>
              {end === 'from' ? 'From' : 'To'}
            </AppText>
            <DateButton
              label={periodLabel(range[end], range[end])}
              value={range[end]}
              showLogged
              onPick={(d) => setRange((r) => withEnd(r, end, d))}
            />
          </View>
        ))}
        <AppText variant="caption">Up to a year at a time.</AppText>
      </View>
    </PeriodReport>
  );
}

const styles = StyleSheet.create({
  picker: { gap: Space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  end: { minWidth: 48 },
});
