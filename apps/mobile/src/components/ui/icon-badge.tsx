import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Radius, Tones, type Tone } from '@/theme/tokens';

import { Icon, type IconName } from './icon';

/** An icon on a soft rounded tile; the tone says what it stands for. Decorative to screen readers. */
export function IconBadge({ icon, tone = 'neutral', size = 44 }: { icon: IconName; tone?: Tone; size?: number }) {
  const { colors } = useTheme();
  const t = Tones[tone];
  return (
    <View style={[styles.badge, { width: size, height: size, backgroundColor: colors[t.fill] }]}>
      <Icon name={icon} size={Math.round(size / 2)} color={t.ink} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
});
