import { requireOptionalNativeModule } from 'expo';
import * as Crypto from 'expo-crypto';

/**
 * Google Play's proof that this is the real app on a genuine phone (Play
 * Integrity, standard requests). The gateway has Google check it.
 *
 * Never blocks or fails a request: without a token the gateway decides.
 * Builds made before @expo/app-integrity was added can receive this code over
 * the air, so the native module is looked up instead of imported.
 */
interface IntegrityModule {
  prepareIntegrityTokenProviderAsync(cloudProjectNumber: string): Promise<void>;
  requestIntegrityCheckAsync(requestHash: string): Promise<string>;
}

/** Google's first answer can take a few seconds; past this, send without it. */
const LIMIT = 10_000;

let prepared: Promise<void> | null = null;

async function request(native: IntegrityModule, project: string, body: string): Promise<string> {
  // Ties the token to this exact request.
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, body);
  const ask = async () => {
    prepared ??= native.prepareIntegrityTokenProviderAsync(project);
    await prepared;
    return native.requestIntegrityCheckAsync(hash);
  };
  try {
    return await ask();
  } catch {
    // The provider expires after a while, so a second try starts with a new one.
    prepared = null;
    return ask();
  }
}

export async function integrityToken(
  body: string,
  project: string | undefined = process.env.EXPO_PUBLIC_PLAY_CLOUD_PROJECT,
): Promise<string | null> {
  const native = project ? requireOptionalNativeModule<IntegrityModule>('ExpoAppIntegrity') : null;
  if (!native || !project) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), LIMIT);
  });
  try {
    return await Promise.race([request(native, project, body), limit]);
  } catch {
    prepared = null;
    return null;
  } finally {
    clearTimeout(timer);
  }
}
