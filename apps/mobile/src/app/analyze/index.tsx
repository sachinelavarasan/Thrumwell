import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import {
  AppText,
  Button,
  ErrorToast,
  IconBadge,
  InputField,
  InternetRequired,
  ListRow,
  LoadingState,
  Surface,
  showToast,
} from '@/components/ui';
import { useAnalyzePhoto } from '@/features/analyze/queries';
import { pickPhoto, preparePhoto, type PickSource, type PreparedPhoto } from '@/lib/image';
import { isAiError } from '@/services/ai/gateway';
import { useIsOffline } from '@/services/network/connectivity';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

/**
 * Scan food: photo → (resize locally) → optional note → Analyze (online) →
 * review. Barcode scanning is one tap away. Nothing is sent until "Analyze".
 */
export default function ScanFoodScreen() {
  const params = useLocalSearchParams<{ meal?: string; date?: string }>();
  const { colors } = useTheme();
  const offline = useIsOffline();
  const analyze = useAnalyzePhoto();
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [hint, setHint] = useState('');

  const choose = async (source: PickSource) => {
    analyze.reset();
    const picked = await pickPhoto(source);
    if (picked.status === 'denied') {
      showToast({
        type: 'error',
        text1: 'Camera permission is off',
        text2: 'Allow it in Android settings, or choose a photo from your gallery.',
      });
      return;
    }
    if (picked.status !== 'picked') return;
    setPreparing(true);
    try {
      setPhoto(await preparePhoto(picked.photo));
    } catch {
      showToast({ type: 'error', text1: 'Couldn’t open that photo', text2: 'Try another one.' });
    } finally {
      setPreparing(false);
    }
  };

  const run = () => {
    if (!photo) return;
    analyze.mutate(
      { photo, hint: hint.trim() || undefined },
      {
        onSuccess: (analysisId) =>
          router.replace({
            pathname: '/analyze/review/[analysisId]',
            params: { analysisId, meal: params.meal, date: params.date },
          }),
      },
    );
  };

  const error = analyze.error;

  return (
    <ScreenContainer ripple>
      <StackHeader title="Scan food" />

      <View style={styles.intro}>
        <IconBadge icon="camera-outline" tone="accent" size={56} />
        <View style={styles.section}>
          <AppText variant="h2" accessibilityRole="header">
            Analyze a meal photo
          </AppText>
          <AppText variant="bodySecondary">
            AI identifies the foods and estimates portions. You review and edit everything before it&apos;s saved.
          </AppText>
        </View>
      </View>

      {photo ? (
        <Image
          source={{ uri: photo.uri }}
          style={[styles.preview, { backgroundColor: colors.surfaceMuted }]}
          contentFit="cover"
          accessibilityLabel="Selected meal photo"
        />
      ) : null}
      {preparing ? <LoadingState label="Preparing photo" /> : null}

      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label={photo ? 'Retake' : 'Take photo'}
            icon="camera-outline"
            variant={photo ? 'secondary' : 'primary'}
            onPress={() => void choose('camera')}
            fullWidth
          />
        </View>
        <View style={styles.flex}>
          <Button label="Gallery" icon="image-outline" variant="secondary" onPress={() => void choose('library')} fullWidth />
        </View>
      </View>

      {photo ? (
        <>
          <InputField
            label="Note for the AI (optional)"
            value={hint}
            onChangeText={setHint}
            placeholder="e.g. homemade, cooked in ghee, half portion"
            maxLength={200}
          />
          {offline ? (
            <InternetRequired
              feature="analyze your food photo using AI"
              fallback="You can continue logging food manually while offline."
            />
          ) : null}
          {error && isAiError(error) && error.kind !== 'offline' ? (
            <ErrorToast title="Analysis didn't work" message={error.message} />
          ) : null}
          <Button
            label="Analyze"
            icon="creation"
            onPress={run}
            loading={analyze.isPending}
            disabled={offline || analyze.isPending}
            accessibilityHint="Sends this photo to the AI service"
            fullWidth
          />
          <AppText variant="caption" align="center">
            Only this resized photo and your note are sent. The AI service doesn&apos;t keep them.
          </AppText>
        </>
      ) : null}

      <Surface padded={false}>
        <ListRow
          title="Scan a barcode"
          subtitle="Packaged food · works offline for products you've scanned before"
          icon="barcode-scan"
          onPress={() => router.push({ pathname: '/analyze/barcode', params: { meal: params.meal, date: params.date } })}
          last
        />
      </Surface>

      <Button
        label="Log manually instead"
        variant="ghost"
        onPress={() => router.replace({ pathname: '/food/add', params: { meal: params.meal, date: params.date } })}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  intro: { flexDirection: 'row', gap: Space.lg },
  section: { flex: 1, gap: Space.xs },
  preview: { width: '100%', aspectRatio: 4 / 3, borderRadius: Radius.lg },
  row: { flexDirection: 'row', gap: Space.md },
  flex: { flex: 1 },
});
