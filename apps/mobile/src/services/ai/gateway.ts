import {
  aiItemResponseSchema,
  aiPhotoResponseSchema,
  gatewayErrorSchema,
  type AiItemResponse,
  type AiPhotoResponse,
} from '@thrumwell/shared';
import type { ZodType, ZodTypeDef } from 'zod';

import { isNetworkError, requestJson } from '@/services/network/http';

import { getGatewayToken } from './token';

/**
 * Client for the Thrumwell AI gateway (apps/api). The only code in the app
 * that sends a photo anywhere, and only when the user taps "Analyze".
 * Every response is validated with the shared zod schema before use.
 */

export type AiErrorKind =
  'offline' | 'not_configured' | 'unauthorized' | 'rate_limited' | 'failed' | 'unavailable' | 'timeout' | 'invalid_response';

const MESSAGES: Record<AiErrorKind, string> = {
  offline: 'Connect to the internet to analyze your food photo using AI. You can continue logging food manually while offline.',
  not_configured: 'Photo analysis isn’t set up yet. Add your AI gateway address in Profile → Photo analysis.',
  unauthorized: 'The AI gateway didn’t accept the access token. Check it in Profile → Photo analysis.',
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
  const token = await getGatewayToken();
  try {
    const json = await requestJson(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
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
