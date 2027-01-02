import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { AppText, BottomSheet, Button, Icon } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { Space } from '@/theme/tokens';

import { useVoice, type VoicePhase } from './use-voice';

const PHASE: Record<VoicePhase, string> = {
  idle: 'Ready when you are',
  starting: 'Opening the microphone…',
  ready: 'Listening…',
  hearing: 'Listening…',
};
const MIC = 88;
const STAGE = MIC * 2;

/** Listens as soon as it opens; hands over the sentence when the speaker pauses. */
export function VoiceSheet({ visible, onClose, onSentence }: { visible: boolean; onClose: () => void; onSentence: (text: string) => void }) {
  const voice = useVoice(onSentence);
  const { start, close, stop, phase, error, text, level } = voice;
  useEffect(() => {
    if (!visible) return;
    void start();
    return close;
  }, [visible, start, close]);
  const on = phase !== 'idle';
  return (
    <BottomSheet visible={visible} title="Say what you ate" onClose={onClose}>
      <View style={styles.body}>
        <Mic level={on ? level : 0} on={on} />
        <AppText variant="bodyStrong" color={error ? 'negative' : 'text'} align="center" accessibilityLiveRegion="polite">
          {error ?? PHASE[phase]}
        </AppText>
        <AppText variant={text ? 'h3' : 'bodySecondary'} align="center" style={styles.said}>
          {text || '“Two idlis, a bowl of sambar and coffee”'}
        </AppText>
      </View>
      {on ? (
        <Button label="Done" onPress={stop} disabled={phase === 'starting'} fullWidth />
      ) : (
        <Button label="Try again" icon="microphone-outline" onPress={() => void start()} fullWidth />
      )}
    </BottomSheet>
  );
}

/** Rings that grow with the voice; still when it is quiet or motion is reduced. */
function Mic({ level, on }: { level: number; on: boolean }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const loud = useSharedValue(0);
  useEffect(() => {
    loud.set(withTiming(reduced ? 0 : level, { duration: 120 }));
  }, [level, loud, reduced]);
  const inner = useAnimatedStyle(() => ({ transform: [{ scale: 1 + loud.value * 0.45 }] }));
  const outer = useAnimatedStyle(() => ({ transform: [{ scale: 1 + loud.value * 0.95 }] }));
  return (
    <View style={styles.stage} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View style={[styles.ring, { backgroundColor: colors.accentMuted, opacity: 0.5 }, outer]} />
      <Animated.View style={[styles.ring, { backgroundColor: colors.accentMuted }, inner]} />
      <View style={[styles.ring, { backgroundColor: on ? colors.accent : colors.surfaceMuted }]}>
        <Icon name={on ? 'microphone-outline' : 'microphone-off'} size={36} color={on ? 'onAccent' : 'textSecondary'} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: 'center', gap: Space.md },
  stage: { width: STAGE, height: STAGE, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: MIC, height: MIC, borderRadius: MIC / 2, alignItems: 'center', justifyContent: 'center' },
  // Two lines, so the panel doesn't jump while the words come in.
  said: { minHeight: 56 },
});
