import {
  aiItemResponseSchema,
  aiPhotoResponseSchema,
  gatewayErrorSchema,
  type AiItemResponse,
  type AiPhotoResponse,
} from '@thrumwell/shared';
import Constants from 'expo-constants';
import type { ZodType, ZodTypeDef } from 'zod';

import { isNetworkError, requestJson } from '@/services/network/http';

import { integrityToken } from './integrity';
import { getGatewayToken } from './token';

/**
 * Client for the Thrumwell AI gateway (apps/api). The only code in the app
 * that sends a photo anywhere, and only when the user taps "Analyze".
 * Every response is validated with the shared zod schema before use.
 */

export type AiErrorKind =
  'offline' | 'not_configured' | 'unauthorized' | 'not_verified' | 'rate_limited' | 'failed' | 'unavailable' | 'timeout' | 'invalid_response';

const MESSAGES: Record<AiErrorKind, string> = {
  offline: 'Connect to the internet to analyze your food photo using AI. You can continue logging food manually while offline.',
  not_configured: 'Photo analysis isn’t set up yet. Add your AI gateway address in Profile → Photo analysis.',
  unauthorized: 'Photo analysis didn’t accept this app’s access token. Update the app, or check the token in Profile → Photo analysis.',
  not_verified: 'Photo analysis only works in the Google Play version of Thrumwell. Install or update it from Google Play and try again.',
  rate_limited: 'Too many AI requests in a short time. Wait a few minutes and try again.',
  failed: 'Couldn’t read a nutrition estimate from this. Try another photo, or log the food manually.',
  unavailable: 'The AI service is unavailable right now. Try again shortly.',
  timeout: 'The analysis took too long. Check your connection and try again.',
  invalid_response: 'The AI service sent an unexpected response. Try again.',
};

export class AiError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    message: string = MESSAGES[kind],
  ) {
    super(message);
    this.name = 'AiError';
  }
}

export const isAiError = (e: unknown): e is AiError => e instanceof AiError;

/** Settings override, else the build-time default (EXPO_PUBLIC_ = not a secret). */
export function resolveGatewayUrl(override: string): string | null {
  const url = (override || process.env.EXPO_PUBLIC_AI_GATEWAY_URL || '').trim().replace(/\/+$/, '');
  return /^https?:\/\/\S+$/.test(url) ? url : null;
}

/**
 * Access for a request. A token typed in settings wins; otherwise the one built
 * into the app. That one can be read out of the app, so it isn't a secret, but it
 * is only ever sent to our own gateway, never to an address the user typed.
 */
async function access(baseUrl: string, typed?: string): Promise<{ headers: Record<string, string>; builtIn: boolean }> {
  const own = typed === undefined ? await getGatewayToken() : typed.trim();
  const ours = baseUrl === resolveGatewayUrl('');
  const token = own || (ours ? process.env.EXPO_PUBLIC_AI_APP_TOKEN : '');
  return {
    builtIn: ours && !own,
    headers: {
      Accept: 'application/json',
      // Names the app in the gateway's logs. Anyone can send it, so it grants nothing.
      'X-Thrumwell-Client': `android/${Constants.expoConfig?.version ?? '0'}`,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  };
}

/** Is the gateway there, and does it accept this phone's token? `token` tries one that isn't saved yet. */
export async function checkGateway(baseUrl: string, token?: string): Promise<void> {
  try {
    const { headers } = await access(baseUrl, token);
    await requestJson(`${baseUrl}/api/ai/check`, { headers, timeoutMs: 10_000, retries: 0 });
  } catch (e) {
    throw toAiError(e);
  }
}

function toAiError(e: unknown): AiError {
  if (isAiError(e)) return e;
  if (!isNetworkError(e)) return new AiError('unavailable');
  switch (e.kind) {
    case 'offline':
      return new AiError('offline');
    case 'timeout':
      return new AiError('timeout');
    case 'invalid_response':
      return new AiError('invalid_response');
    default: {
      const body = gatewayErrorSchema.safeParse(e.body);
      if (e.status === 401) return new AiError('unauthorized');
      if (e.status === 403) return new AiError('not_verified');
      if (e.status === 429) return new AiError('rate_limited');
      if (e.status === 422 && body.success) return new AiError('failed', body.data.message);
      if (e.status === 400 || e.status === 413 || e.status === 422) return new AiError('failed');
      return new AiError('unavailable');
    }
  }
}

async function post<T>(
  baseUrl: string | null,
  path: string,
  payload: unknown,
  schema: ZodType<T, ZodTypeDef, unknown>,
  opts: { timeoutMs: number; retries: number },
): Promise<T> {
  if (!baseUrl) throw new AiError('not_configured');
  const body = JSON.stringify(payload);
  const { headers, builtIn } = await access(baseUrl);
  const proof = builtIn ? await integrityToken(body) : null;
  try {
    const json = await requestJson(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
        ...(proof ? { 'X-Integrity-Token': proof } : {}),
      },
      body,
      ...opts,
    });
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new AiError('invalid_response');
    return parsed.data;
  } catch (e) {
    throw toAiError(e);
  }
}

export function analyzePhoto(
  baseUrl: string | null,
  input: { imageBase64: string; mimeType?: 'image/jpeg' | 'image/png' | 'image/webp'; hint?: string },
): Promise<AiPhotoResponse> {
  const hint = input.hint?.trim();
  return post(
    baseUrl,
    '/api/ai/photo',
    { imageBase64: input.imageBase64, mimeType: input.mimeType ?? 'image/jpeg', ...(hint ? { hint } : {}) },
    aiPhotoResponseSchema,
    // A photo call is expensive: no automatic retry; the user can tap again.
    { timeoutMs: 60_000, retries: 0 },
  );
}

export function estimateItem(baseUrl: string | null, input: { name: string; grams: number }): Promise<AiItemResponse> {
  return post(baseUrl, '/api/ai/item', { name: input.name.trim(), grams: input.grams }, aiItemResponseSchema, {
    timeoutMs: 30_000,
    retries: 1,
  });
}
