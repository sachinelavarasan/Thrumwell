import type { ProductRecord, ProductRepository } from '@thrumwell/db';
import { isValidBarcode, normalizeOffProduct, offProductUrl } from '@thrumwell/shared';

import { isNetworkError, requestJson } from '@/services/network/http';

/**
 * Barcode → product. Local cache first (works offline); Open Food Facts only
 * when online and the product isn't cached. Only the barcode number is sent.
 */
export type BarcodeLookup =
  | { status: 'found'; product: ProductRecord; fromCache: boolean }
  | { status: 'invalid' }
  | { status: 'not_found' }
  | { status: 'no_nutrition' }
  | { status: 'offline' }
  | { status: 'unavailable' };

// Open Food Facts asks clients to identify themselves (no personal data).
const USER_AGENT = 'Thrumwell/2.0 (Android; local-first nutrition tracker)';

export async function lookupBarcode(raw: string, products: ProductRepository): Promise<BarcodeLookup> {
  const code = raw.trim();
  if (!isValidBarcode(code)) return { status: 'invalid' };

  const cached = products.byBarcode(code);
  if (cached) return { status: 'found', product: cached, fromCache: true };

  let body: unknown;
  try {
    body = await requestJson(offProductUrl(code), {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      timeoutMs: 10_000,
      dedupeKey: `off:${code}`,
    });
  } catch (e) {
    if (isNetworkError(e)) {
      if (e.kind === 'offline') return { status: 'offline' };
      // OFF answers unknown codes with 404 + a JSON body.
      if (e.status === 404) return { status: 'not_found' };
    }
    return { status: 'unavailable' };
  }

  const result = normalizeOffProduct(code, body);
  if (!result.ok) return { status: result.reason === 'invalid_response' ? 'unavailable' : result.reason };
  return { status: 'found', product: products.saveLookup(result.product), fromCache: false };
}
