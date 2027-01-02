import { Linking, Platform, StyleSheet, View } from 'react-native';

import { AppText, Button, Icon, Surface } from '@/components/ui';
import { useSettings, useUpdateSetting } from '@/features/settings/use-settings';
import { Space } from '@/theme/tokens';

/**
 * From Android 14 the user has to allow exact alarms in system settings;
 * before that the app has them. Without them a "Rest over" notification can
 * come late. The app can't read the current state, so it never claims one.
 */
export const needsAlarmAccess = () => Platform.OS === 'android' && Number(Platform.Version) >= 34;

export const openAlarmSettings = () =>
  void Linking.sendIntent('android.settings.REQUEST_SCHEDULE_EXACT_ALARM').catch(() => Linking.openSettings());

/** Shown in a live workout until it's answered once. Reminders keeps a way back to the setting. */
export function AlarmTip() {
  const settings = useSettings().data;
  const update = useUpdateSetting();
  if (!needsAlarmAccess() || !settings || settings.alarmTipSeen) return null;
  const answer = () => update.mutate({ key: 'alarmTipSeen', value: true });
  return (
    <Surface style={styles.card}>
      <View style={styles.row}>
        <Icon name="alarm" size={20} color="activity" />
        <AppText variant="bodyStrong" style={styles.flex}>
          Get rest alerts on time
        </AppText>
      </View>
      <AppText variant="bodySecondary">
        With the app in the background, Android can delay “Rest over”. To avoid that, allow Alarms & reminders for Thrumwell.
      </AppText>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label="Open settings"
            variant="secondary"
            onPress={() => {
              answer();
              openAlarmSettings();
            }}
            fullWidth
          />
        </View>
        <View style={styles.flex}>
          <Button label="Not now" variant="ghost" onPress={answer} fullWidth />
        </View>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
});
