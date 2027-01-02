import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, Tones, type Tone } from '@/theme/tokens';

import { Icon, type IconName } from './icon';
import { AppText } from './text';

/** A short status in a pill, such as "Suggested" or "Longest yet". Not pressable: use `Chip` for that. */
export function Tag({
  label,
  tone = 'neutral',
  icon,
  accessibilityLabel,
}: {
  label: string;
  tone?: Tone;
  icon?: IconName;
  /** When the words alone don't say enough. */
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const t = Tones[tone];
  return (
    <View
      style={[styles.tag, { backgroundColor: colors[t.fill] }]}
      accessible={accessibilityLabel ? true : undefined}
      accessibilityLabel={accessibilityLabel}>
      {icon ? <Icon name={icon} size={14} color={t.ink} /> : null}
      <AppText variant="caption" color={t.ink}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Space.xs,
    paddingHorizontal: Space.md,
    paddingVertical: Space.xs,
    borderRadius: Radius.pill,
  },
});
