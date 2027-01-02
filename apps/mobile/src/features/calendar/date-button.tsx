import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { AppText, Icon } from '@/components/ui';
import type { TextVariant } from '@/theme/tokens';
import { Space, TouchTarget } from '@/theme/tokens';

import { CalendarSheet, type CalendarSheetProps } from './calendar-sheet';

/** The current date as text; opens the calendar. */
export function DateButton({
  label,
  variant = 'h3',
  ...calendar
}: { label: string; variant?: TextVariant } & Omit<CalendarSheetProps, 'visible' | 'onClose'>) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Opens the calendar"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.button, { opacity: pressed ? 0.6 : 1 }]}>
        <Icon name="calendar-blank-outline" size={20} color="accent" />
        <AppText variant={variant} numberOfLines={2} style={styles.label} accessibilityLiveRegion="polite">
          {/* The trailing space is slack: Android can round the width down and drop the last word. */}
          {`${label} `}
        </AppText>
        <Icon name="chevron-down" size={18} color="textSecondary" />
      </Pressable>
      <CalendarSheet {...calendar} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: TouchTarget, flexShrink: 1 },
  label: { flexShrink: 1 },
});
