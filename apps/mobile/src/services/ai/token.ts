import * as SecureStore from 'expo-secure-store';

const KEY = 'thrumwell.aiGatewayToken';

/** Earlier versions let people save their own gateway token. It is no longer used, only removed with the rest of the data. */
export async function clearGatewayToken(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}
