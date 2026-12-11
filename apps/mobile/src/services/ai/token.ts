import * as SecureStore from 'expo-secure-store';

/**
 * The optional AI-gateway access token lives in the Android keystore
 * (expo-secure-store), never in SQLite backups or the app bundle.
 */
const KEY = 'thrumwell.aiGatewayToken';

export async function getGatewayToken(): Promise<string | null> {
  try {
    return (await SecureStore.getItemAsync(KEY)) || null;
  } catch {
    return null;
  }
}

export async function setGatewayToken(token: string | null): Promise<void> {
  if (token?.trim()) await SecureStore.setItemAsync(KEY, token.trim());
  else await SecureStore.deleteItemAsync(KEY);
}
