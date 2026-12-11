import { MEASUREMENT_SITES } from '@thrumwell/db';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ErrorState, IconButton, ListRow, LoadingState, Surface } from '@/components/ui';
import { formatLength, formatLengthChange, MEASUREMENT_LABELS, shortDate } from '@/features/progress/format';
import { useMeasurements } from '@/features/progress/queries';
import { useSettings } from '@/features/settings/use-settings';
import { Space } from '@/theme/tokens';

export default function MeasurementsScreen() {
  const list = useMeasurements();
  const settings = useSettings();
  const unit = settings.data?.heightUnit ?? 'cm';
  const log = () => router.push('/measurements/log');

  return (
    <ScreenContainer>
      <StackHeader title="Measurements" right={<IconButton icon="plus" label="Log measurements" onPress={log} />} />
      {list.isError ? (
        <ErrorState title="Couldn't load measurements" />
      ) : !list.data || !settings.data ? (
        <LoadingState />
      ) : list.data.length === 0 ? (
        <Surface muted style={styles.card}>
          <AppText variant="bodySecondary">
            No measurements yet. Waist and hip often show progress when the scale is slow to move.
          </AppText>
          <Button label="Log measurements" icon="tape-measure" onPress={log} />
        </Surface>
      ) : (
        <>
          <Surface style={styles.card}>
            <AppText variant="label">Change since first entry</AppText>
            {MEASUREMENT_SITES.map((s) => {
              const withValue = list.data.filter((m) => m[s] != null);
              if (withValue.length === 0) return null;
              const latest = withValue[0]![s]!;
              const first = withValue[withValue.length - 1]![s]!;
              return (
                <View
                  key={s}
                  style={styles.row}
                  accessible
                  accessibilityLabel={`${MEASUREMENT_LABELS[s]} ${formatLength(latest, unit)}, ${formatLengthChange(latest - first, unit)}`}>
                  <AppText variant="body" style={styles.flex}>
                    {MEASUREMENT_LABELS[s]}
                  </AppText>
                  <AppText variant="bodyStrong" numeric>
                    {formatLength(latest, unit)}
                  </AppText>
                  <AppText variant="caption" numeric style={styles.change}>
                    {withValue.length > 1 ? formatLengthChange(latest - first, unit) : '—'}
                  </AppText>
                </View>
              );
            })}
          </Surface>
          <Surface padded={false}>
            {list.data.map((m, i) => (
              <ListRow
                key={m.id}
                title={shortDate(m.localDate)}
                subtitle={MEASUREMENT_SITES.filter((s) => m[s] != null)
                  .map((s) => `${MEASUREMENT_LABELS[s]} ${formatLength(m[s]!, unit)}`)
                  .join(' · ')}
                onPress={() => router.push({ pathname: '/measurements/log', params: { id: m.id } })}
                last={i === list.data.length - 1}
              />
            ))}
          </Surface>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  change: { width: 72, textAlign: 'right' },
});
