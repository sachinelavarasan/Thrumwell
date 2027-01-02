import { REMINDER_KINDS, type Reminder, type ReminderKind } from '@thrumwell/db';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Switch, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ErrorState, Icon, ListRow, LoadingState, Surface } from '@/components/ui';
import { useOptionalProfiles } from '@/database/profiles-context';
import { PermissionDeniedError, useReminders, useUpdateReminder } from '@/features/reminders/queries';
import { needsAlarmAccess, openAlarmSettings } from '@/features/workouts/alarm-access';
import { formatReminderTime, REMINDER_COPY, REMINDER_TIME_PRESETS } from '@/services/notifications/reminders';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

const pad = (n: number) => String(n).padStart(2, '0');

export default function RemindersScreen() {
  const reminders = useReminders();
  const update = useUpdateReminder();
  const denied = update.error instanceof PermissionDeniedError ? update.error.state : null;
  const accounts = useOptionalProfiles();
  const shared = accounts && accounts.profiles.length > 1 ? accounts.activeProfile.name : null;

  return (
    <ScreenContainer>
      <StackHeader title="Reminders" />
      <AppText variant="bodySecondary">
        Reminders are scheduled on this phone, so they work offline. Add as many times a day as you like.
      </AppText>
      {shared ? (
        <View style={styles.accountNote}>
          <Icon name="account-switch-outline" size={16} color="textSecondary" />
          <AppText variant="caption" style={styles.flexText}>
            These are {shared}’s reminders. Only the profile in use gets reminders: switching profiles swaps in that
            profile’s reminders.
          </AppText>
        </View>
      ) : null}
      {denied ? (
        <Surface muted style={styles.card}>
          <AppText variant="bodyStrong">Notifications are off for Thrumwell</AppText>
          <AppText variant="bodySecondary">
            {denied === 'blocked'
              ? 'Android won’t ask again. Allow notifications in system settings, then turn the reminder on.'
              : 'Allow notifications when asked to turn reminders on.'}
          </AppText>
          {denied === 'blocked' ? (
            <Button label="Open system settings" variant="secondary" onPress={() => void Linking.openSettings()} />
          ) : null}
        </Surface>
      ) : update.isError ? (
        <ErrorState title="Couldn’t update the reminder" message="Try again." />
      ) : null}
      {reminders.isError ? (
        <ErrorState title="Couldn’t load reminders" />
      ) : !reminders.data ? (
        <LoadingState />
      ) : (
        REMINDER_KINDS.map((kind) => (
          <ReminderCard
            key={kind}
            kind={kind}
            value={reminders.data[kind]}
            onChange={(patch) => update.mutate({ kind, patch })}
          />
        ))
      )}
      {needsAlarmAccess() ? (
        <Surface padded={false}>
          <ListRow
            icon="alarm"
            title="On-time alerts"
            subtitle="Allow Alarms & reminders in Android settings, so reminders and the rest timer aren’t delayed"
            onPress={openAlarmSettings}
            last
          />
        </Surface>
      ) : null}
    </ScreenContainer>
  );
}

function ReminderCard({
  kind,
  value,
  onChange,
}: {
  kind: ReminderKind;
  value: Reminder;
  onChange: (patch: Partial<Reminder>) => void;
}) {
  const { colors } = useTheme();
  const copy = REMINDER_COPY[kind];
  const [adding, setAdding] = useState(false);
  const available = REMINDER_TIME_PRESETS.filter((t) => !value.times.includes(t));

  const add = (time: string) => {
    setAdding(false);
    onChange({ times: [...value.times, time] });
  };
  const pickCustom = () =>
    DateTimePickerAndroid.open({
      value: new Date(2000, 0, 1, 12, 0),
      mode: 'time',
      onChange: (event, date) => {
        if (event.type === 'set' && date) add(`${pad(date.getHours())}:${pad(date.getMinutes())}`);
      },
    });

  return (
    <Surface style={styles.card}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <AppText variant="h3">{copy.label}</AppText>
          <AppText variant="caption">{copy.hint}</AppText>
        </View>
        <Switch
          accessibilityLabel={`${copy.label} reminders`}
          value={value.enabled}
          onValueChange={(enabled) => onChange({ enabled })}
          trackColor={{ true: colors.accent, false: colors.border }}
          thumbColor={colors.surface}
        />
      </View>
      <View style={styles.chips}>
        {value.times.map((t) => (
          <View key={t} style={[styles.chip, { backgroundColor: value.enabled ? colors.accentMuted : colors.surfaceMuted }]}>
            <AppText variant="bodySecondary" color={value.enabled ? 'accent' : 'textSecondary'} numeric>
              {formatReminderTime(t)}
            </AppText>
            {value.times.length > 1 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${formatReminderTime(t)} from ${copy.label}`}
                hitSlop={10}
                onPress={() => onChange({ times: value.times.filter((x) => x !== t) })}>
                <Icon name="close" size={16} color="textSecondary" />
              </Pressable>
            ) : null}
          </View>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add a time to ${copy.label}`}
          onPress={() => setAdding((a) => !a)}
          style={[styles.chip, styles.addChip, { borderColor: colors.border }]}>
          <Icon name={adding ? 'chevron-up' : 'plus'} size={16} color="accent" />
          <AppText variant="bodySecondary" color="accent">
            Add time
          </AppText>
        </Pressable>
      </View>
      {adding ? (
        <View style={styles.chips}>
          {available.map((t) => (
            <Pressable
              key={t}
              accessibilityRole="button"
              accessibilityLabel={`Add ${formatReminderTime(t)}`}
              onPress={() => add(t)}
              style={[styles.chip, styles.addChip, { borderColor: colors.border }]}>
              <AppText variant="bodySecondary" numeric>
                {formatReminderTime(t)}
              </AppText>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose another time"
            onPress={pickCustom}
            style={[styles.chip, styles.addChip, { borderColor: colors.border }]}>
            <Icon name="clock-outline" size={16} color="accent" />
            <AppText variant="bodySecondary" color="accent">
              Other…
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  accountNote: { flexDirection: 'row', alignItems: 'flex-start', gap: Space.sm },
  flexText: { flex: 1 },
  flex: { flex: 1 },
  card: { gap: Space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    paddingHorizontal: Space.md,
    minHeight: 36,
    borderRadius: Radius.pill,
  },
  addChip: { borderWidth: 1 },
});
