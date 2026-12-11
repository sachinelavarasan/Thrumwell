import { isValidBarcode } from '@thrumwell/shared';
import { CameraView, useCameraPermissions, type BarcodeType } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ErrorState, InputField, InternetRequired, LoadingState } from '@/components/ui';
import { useLookupBarcode } from '@/features/food/product-queries';
import type { BarcodeLookup } from '@/services/barcode/lookup';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

/** Retail barcodes only (GS1 check digit validated). UPC-E is skipped: it needs expansion first. */
const TYPES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'itf14'];

export default function BarcodeScreen() {
  const params = useLocalSearchParams<{ meal?: string; date?: string }>();
  const { colors } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const lookup = useLookupBarcode();
  const [manual, setManual] = useState('');
  const [result, setResult] = useState<{ code: string; outcome: BarcodeLookup } | null>(null);
  const busy = useRef(false);

  const handle = (code: string) => {
    if (busy.current) return;
    busy.current = true;
    lookup.mutate(code, {
      onSuccess: (outcome) => {
        if (outcome.status === 'found') {
          router.replace({
            pathname: '/food/product/[productId]',
            params: { productId: outcome.product.id, meal: params.meal, date: params.date },
          });
          return;
        }
        setResult({ code, outcome });
      },
      onSettled: () => {
        busy.current = false;
      },
    });
  };

  const addManually = (code: string) =>
    router.replace({ pathname: '/food/product/edit', params: { barcode: code, meal: params.meal, date: params.date } });

  const scanning = !result && !lookup.isPending;
  const manualValid = isValidBarcode(manual);

  return (
    <ScreenContainer>
      <StackHeader title="Scan barcode" />

      {permission?.granted && scanning ? (
        <View style={[styles.camera, { backgroundColor: colors.surfaceMuted }]}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: TYPES }}
            onBarcodeScanned={({ data }) => {
              if (isValidBarcode(data)) handle(data);
            }}
          />
        </View>
      ) : null}
      {permission && !permission.granted && scanning ? (
        <View style={styles.section}>
          <AppText variant="bodySecondary">
            Thrumwell needs the camera to read barcodes. Or type the number printed under the barcode below.
          </AppText>
          {permission.canAskAgain ? (
            <Button label="Allow camera" icon="camera-outline" onPress={() => void requestPermission()} />
          ) : (
            <AppText variant="caption">Camera access is off. Turn it on in Android settings → Apps → Thrumwell.</AppText>
          )}
        </View>
      ) : null}
      {lookup.isPending ? <LoadingState label="Looking up product" /> : null}

      {result ? (
        <LookupResult
          code={result.code}
          outcome={result.outcome}
          onAdd={() => addManually(result.code)}
          onRetry={() => setResult(null)}
        />
      ) : null}

      {scanning ? (
        <View style={styles.section}>
          <InputField
            label="Barcode number"
            value={manual}
            onChangeText={(t) => setManual(t.replace(/\D/g, ''))}
            keyboardType="number-pad"
            maxLength={14}
            placeholder="e.g. 8901058851298"
            error={manual.length >= 8 && !manualValid ? 'That barcode number isn’t valid — check the digits' : undefined}
          />
          <Button label="Look up" variant="secondary" onPress={() => handle(manual)} disabled={!manualValid} fullWidth />
        </View>
      ) : null}
    </ScreenContainer>
  );
}

function LookupResult({
  code,
  outcome,
  onAdd,
  onRetry,
}: {
  code: string;
  outcome: BarcodeLookup;
  onAdd: () => void;
  onRetry: () => void;
}) {
  return (
    <View style={styles.section}>
      {outcome.status === 'offline' ? (
        <InternetRequired
          feature="look up this product"
          fallback="Products you've scanned before work offline. You can also add it yourself."
        />
      ) : outcome.status === 'not_found' ? (
        <ErrorState
          title="Product not found"
          message={`Open Food Facts has no product for ${code}. Add it with the values from the pack.`}
        />
      ) : outcome.status === 'no_nutrition' ? (
        <ErrorState
          title="No nutrition data"
          message="This product has no nutrition values online. Add them from the pack label."
        />
      ) : outcome.status === 'invalid' ? (
        <ErrorState title="Not a product barcode" message="Scan the barcode on the food package." />
      ) : (
        <ErrorState
          title="Lookup unavailable"
          message="The product database didn't respond. Try again shortly, or add the product yourself."
        />
      )}
      {outcome.status !== 'invalid' ? (
        <Button label="Add product manually" icon="pencil-outline" onPress={onAdd} fullWidth />
      ) : null}
      <Button label="Scan again" variant="secondary" onPress={onRetry} fullWidth />
    </View>
  );
}

const styles = StyleSheet.create({
  camera: { width: '100%', aspectRatio: 1, borderRadius: Radius.lg, overflow: 'hidden' },
  section: { gap: Space.md },
});
