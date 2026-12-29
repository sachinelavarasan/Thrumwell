import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, InputField, LoadingState, Surface } from '@/components/ui';
import { useSettings, useUpdateSetting } from '@/features/settings/use-settings';
import { goBackOr } from '@/lib/navigation';
import { resolveGatewayUrl } from '@/services/ai/gateway';
import { getGatewayToken, setGatewayToken } from '@/services/ai/token';
import { isNetworkError, requestJson } from '@/services/network/http';
import { Space } from '@/theme/tokens';

/**
 * Where AI photo analysis is sent. The Gemini key lives on that server; this
 * device only stores the address (settings) and an optional access token
 * (Android keystore).
 */
export default function AiSettingsScreen() {
  const settings = useSettings();
  const token = useQuery({ queryKey: ['ai', 'token'], queryFn: getGatewayToken });
  return (
    <ScreenContainer>
      <StackHeader title="AI analysis" />
      {!settings.data || token.isPending ? (
        <LoadingState />
      ) : (
        <AiSettingsForm initialUrl={settings.data.aiGatewayUrl} initialToken={token.data ?? ''} />
      )}
    </ScreenContainer>
  );
}

function AiSettingsForm({ initialUrl, initialToken }: { initialUrl: string; initialToken: string }) {
  const update = useUpdateSetting();
  const [url, setUrl] = useState(initialUrl);
  const [token, setToken] = useState(initialToken);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);

  const trimmed = url.trim().replace(/\/+$/, '');
  const urlError = trimmed && !/^https?:\/\/\S+$/.test(trimmed) ? 'Enter a full address starting with https://' : undefined;
  const buildDefault = resolveGatewayUrl('');
  const effective = resolveGatewayUrl(trimmed);

  const test = async () => {
    if (!effective) return;
    setTesting(true);
    setStatus(null);
    try {
      await requestJson(`${effective}/health`, { timeoutMs: 10_000, retries: 0 });
      setStatus({ ok: true, text: 'Connected. The AI gateway is reachable.' });
    } catch (e) {
      setStatus({
        ok: false,
        text:
          isNetworkError(e) && e.kind === 'offline'
            ? 'You’re offline. Connect to the internet to test.'
            : 'Couldn’t reach the gateway at that address.',
      });
    } finally {
      setTesting(false);
    }
  };

  const save = async () => {
    if (urlError) return;
    setSaving(true);
    try {
      await update.mutateAsync({ key: 'aiGatewayUrl', value: trimmed });
      await setGatewayToken(token);
      goBackOr('/profile');
    } catch {
      setStatus({ ok: false, text: 'Couldn’t save these settings. Try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <AppText variant="bodySecondary">
        Photo analysis uses Google Gemini through your Thrumwell AI gateway, so no API key is stored in the app. Everything else
        in Thrumwell works without it.
      </AppText>
      <Surface style={styles.card}>
        <InputField
          label="Gateway address"
          value={url}
          onChangeText={setUrl}
          placeholder={buildDefault ?? 'https://your-gateway.example.com'}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          error={urlError}
          hint={buildDefault ? `Leave empty to use the default (${buildDefault}).` : 'Required for photo analysis.'}
        />
        <InputField
          label="Access token (optional)"
          value={token}
          onChangeText={setToken}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          hint="Only if your gateway requires one (GATEWAY_TOKEN). Stored in the Android keystore."
        />
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button
              label="Test connection"
              variant="secondary"
              onPress={() => void test()}
              loading={testing}
              disabled={!effective || !!urlError}
              fullWidth
            />
          </View>
          <View style={styles.flex}>
            <Button label="Save" onPress={() => void save()} loading={saving} disabled={!!urlError} fullWidth />
          </View>
        </View>
      </Surface>
      {status ? (
        <AppText variant="bodySecondary" color={status.ok ? 'positive' : 'negative'} accessibilityLiveRegion="polite">
          {status.text}
        </AppText>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({ card: { gap: Space.lg }, row: { flexDirection: 'row', gap: Space.md }, flex: { flex: 1 } });
