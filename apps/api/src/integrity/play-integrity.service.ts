import { Injectable } from '@nestjs/common';
import { JWT } from 'google-auth-library';
import { z } from 'zod';
import { AppConfigService } from '../config/app-config.service.js';

/** The parts of Google's verdict we use. Everything is optional: a replayed token comes back with blanks. */
const verdictSchema = z.object({
  tokenPayloadExternal: z.object({
    requestDetails: z
      .object({ requestPackageName: z.string(), requestHash: z.string(), timestampMillis: z.coerce.number() })
      .partial()
      .default({}),
    appIntegrity: z.object({ appRecognitionVerdict: z.string() }).partial().default({}),
    deviceIntegrity: z.object({ deviceRecognitionVerdict: z.array(z.string()) }).partial().default({}),
  }),
});
export type Verdict = z.output<typeof verdictSchema>['tokenPayloadExternal'];

/** How old a token may be. Generous, because phone uploads can be slow. */
export const MAX_AGE_MS = 5 * 60_000;

/** Why a verdict isn't good enough, or null when it is. */
export function verdictProblem(v: Verdict, expected: { packageName: string; requestHash: string; now: number }): string | null {
  const { requestPackageName, requestHash, timestampMillis } = v.requestDetails;
  if (requestPackageName !== expected.packageName) return 'wrong_package';
  if (requestHash !== expected.requestHash) return 'wrong_request';
  if (timestampMillis === undefined || Math.abs(expected.now - timestampMillis) > MAX_AGE_MS) return 'expired';
  if (v.appIntegrity.appRecognitionVerdict !== 'PLAY_RECOGNIZED') return 'unrecognized_app';
  if (!v.deviceIntegrity.deviceRecognitionVerdict?.includes('MEETS_DEVICE_INTEGRITY')) return 'untrusted_device';
  return null;
}

/** Asks Google to decrypt Play Integrity tokens, as the service account linked to the app. */
@Injectable()
export class PlayIntegrityService {
  private client?: JWT;

  constructor(private readonly config: AppConfigService) {}

  /** The verdict, or null when Google says the token itself is not valid. Throws when Google can't be asked. */
  async decode(token: string): Promise<Verdict | null> {
    const account = this.config.get('PLAY_SERVICE_ACCOUNT_JSON');
    if (!account) throw new Error('PLAY_SERVICE_ACCOUNT_JSON is not configured');
    this.client ??= new JWT({
      email: account.client_email,
      key: account.private_key,
      scopes: ['https://www.googleapis.com/auth/playintegrity'],
    });
    const res = await this.client.request<unknown>({
      url: `https://playintegrity.googleapis.com/v1/${this.config.get('ANDROID_PACKAGE_NAME')}:decodeIntegrityToken`,
      method: 'POST',
      data: { integrity_token: token },
      timeout: 10_000,
      validateStatus: (s) => (s >= 200 && s < 300) || s === 400,
    });
    if (res.status === 400) return null;
    return verdictSchema.parse(res.data).tokenPayloadExternal;
  }
}
