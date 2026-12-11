import { PRIVACY_POLICY } from '@thrumwell/shared';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText } from '@/components/ui';
import { Space } from '@/theme/tokens';

/**
 * In-app privacy policy. Also the target of Health Connect's "privacy policy"
 * link (plugins/with-health-connect-rationale.js deep-links here), so it is
 * reachable before onboarding too.
 */
export default function PrivacyScreen() {
  return (
    <ScreenContainer>
      <StackHeader title="Privacy policy" />
      <View style={styles.block}>
        <AppText variant="caption" color="textTertiary">
          Last updated {PRIVACY_POLICY.updated}
        </AppText>
        {PRIVACY_POLICY.intro.map((p) => (
          <AppText key={p} variant="body">
            {p}
          </AppText>
        ))}
      </View>
      {PRIVACY_POLICY.sections.map((section) => (
        <View key={section.title} style={styles.block}>
          <AppText variant="h3" accessibilityRole="header">
            {section.title}
          </AppText>
          {section.paragraphs.map((p) => (
            <AppText key={p} variant="body" color="textSecondary">
              {p}
            </AppText>
          ))}
        </View>
      ))}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  block: { gap: Space.sm },
});
