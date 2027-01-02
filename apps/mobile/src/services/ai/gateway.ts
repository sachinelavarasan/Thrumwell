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

/**
 * Client for the Thrumwell AI gateway (apps/api). The only code in the app
 * that sends a photo anywhere, and only when the user taps "Analyze".
 * Every response is validated with the shared zod schema before use.
 */

export type AiErrorKind =
  'offline' | 'unauthorized' | 'not_verified' | 'rate_limited' | 'failed' | 'unavailable' | 'timeout' | 'invalid_response';

const MESSAGES: Record<AiErrorKind, string> = {
  offline: 'Connect to the internet to analyze your food photo using AI. You can continue logging food manually while offline.',
  unauthorized: 'Photo analysis isn’t available in this version of the app. Update Thrumwell and try again.',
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

/** Used by every build that doesn't name another one, over-the-air updates included. */
const DEFAULT_GATEWAY_URL = 'https://api-thrumwell.vercel.app';

/** Built into the app, never chosen by the user. Development builds point it elsewhere (EXPO_PUBLIC_ = not a secret). */
export function gatewayUrl(): string {
  const url = (process.env.EXPO_PUBLIC_AI_GATEWAY_URL ?? '').trim().replace(/\/+$/, '');
  return /^https?:\/\/\S+$/.test(url) ? url : DEFAULT_GATEWAY_URL;
}

/** The token can be read out of the app, so it isn't a secret; the gateway also asks for proof of a genuine app. */
function accessHeaders(): Record<string, string> {
  const token = process.env.EXPO_PUBLIC_AI_APP_TOKEN;
  return {
    Accept: 'application/json',
    // Names the app in the gateway's logs. Anyone can send it, so it grants nothing.
    'X-Thrumwell-Client': `android/${Constants.expoConfig?.version ?? '0'}`,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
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
  path: string,
  payload: unknown,
  schema: ZodType<T, ZodTypeDef, unknown>,
  opts: { timeoutMs: number; retries: number },
): Promise<T> {
  const body = JSON.stringify(payload);
  const proof = await integrityToken(body);
  try {
    const json = await requestJson(`${gatewayUrl()}${path}`, {
      method: 'POST',
      headers: {
        ...accessHeaders(),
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
  input: { imageBase64: string; mimeType?: 'image/jpeg' | 'image/png' | 'image/webp'; hint?: string },
): Promise<AiPhotoResponse> {
  const hint = input.hint?.trim();
  return post(
    '/api/ai/photo',
    { imageBase64: input.imageBase64, mimeType: input.mimeType ?? 'image/jpeg', ...(hint ? { hint } : {}) },
    aiPhotoResponseSchema,
    // A photo call is expensive: no automatic retry; the user can tap again.
    { timeoutMs: 60_000, retries: 0 },
  );
}

export function estimateItem(input: { name: string; grams: number }): Promise<AiItemResponse> {
  return post('/api/ai/item', { name: input.name.trim(), grams: input.grams }, aiItemResponseSchema, {
    timeoutMs: 30_000,
    retries: 1,
  });
}
