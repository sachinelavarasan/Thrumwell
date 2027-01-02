import { useEffect, useState } from 'react';
import { StyleSheet, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, ProgressBar } from '@/components/ui';
import { cancelRestOver, scheduleRestOver, setRestTimerOnScreen } from '@/services/notifications/rest-timer';
import { useTheme } from '@/theme/theme-provider';
import { MaxContentWidth, Space } from '@/theme/tokens';

import type { Rest } from './live';

const ADJUST_SEC = 15;
/** Later than this the app was in the background, and the notification has already told. */
const LATE_MS = 3000;

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** Counts down the rest between sets. Goes by the clock, so it stays right while the app is in the background. */
export function RestBar({ rest, next, onChange }: { rest: Rest; next: string; onChange: (r: Rest | null) => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { endsAt, totalSec } = rest;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setRestTimerOnScreen(true);
    return () => setRestTimerOnScreen(false);
  }, []);

  // Left scheduled when the screen closes: the rest goes on.
  useEffect(() => {
    void scheduleRestOver(endsAt, next);
  }, [endsAt, next]);

  useEffect(() => {
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t < endsAt) return;
      clearInterval(timer);
      if (t - endsAt < LATE_MS) Vibration.vibrate([0, 300, 150, 300]);
    }, 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  const left = Math.min(totalSec, Math.max(0, Math.ceil((endsAt - now) / 1000)));
  const over = left === 0;
  const adjust = (sec: number) => {
    const t = Date.now();
    setNow(t);
    onChange({ endsAt: Math.max(t, endsAt + sec * 1000), totalSec: Math.max(ADJUST_SEC, totalSec + sec) });
  };
  const stop = () => {
    void cancelRestOver();
    onChange(null);
  };
  return (
    <View
      style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: insets.bottom + Space.md }]}>
      <View style={styles.column}>
        <View style={styles.row}>
          <View style={styles.flex} accessible accessibilityLiveRegion={over ? 'polite' : 'none'}>
            <AppText variant="h2" numeric>
              {over ? 'Rest over' : clock(left)}
            </AppText>
          </View>
          {over ? null : (
            <>
              <Button label="−15 s" variant="ghost" onPress={() => adjust(-ADJUST_SEC)} />
              <Button label="+15 s" variant="ghost" onPress={() => adjust(ADJUST_SEC)} />
            </>
          )}
          <Button label={over ? 'OK' : 'Skip'} variant="secondary" onPress={stop} />
        </View>
        <AppText variant="bodySecondary">{next}</AppText>
        {over ? null : <ProgressBar value={left} target={totalSec} color="activity" accessibilityLabel="Rest left" />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Space.md, paddingHorizontal: Space.xl },
  column: { gap: Space.sm, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
});
