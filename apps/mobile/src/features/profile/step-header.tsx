import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, IconButton, ProgressBar } from '@/components/ui';
import { Space } from '@/theme/tokens';

export function StepHeader({ step, total, title, subtitle }: { step: number; total: number; title: string; subtitle?: string }) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <IconButton icon="arrow-left" label="Back" onPress={() => router.back()} />
        <View style={styles.progress}>
          <ProgressBar value={step} target={total} accessibilityLabel={`Step ${step} of ${total}`} />
        </View>
        <AppText variant="caption" numeric>
          {step}/{total}
        </AppText>
      </View>
      <View style={styles.text}>
        <AppText variant="h1" accessibilityRole="header">
          {title}
        </AppText>
        {subtitle ? <AppText variant="bodySecondary">{subtitle}</AppText> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, marginLeft: -Space.md },
  progress: { flex: 1 },
  text: { gap: Space.xs },
});
