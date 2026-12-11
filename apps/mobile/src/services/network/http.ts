import { refreshConnectivity } from './connectivity';

/**
 * Typed failure for every online-only request, so screens can render one
 * consistent message per kind instead of parsing raw errors.
 */
export type NetworkErrorKind =
  | 'offline' // no internet — show the "Internet connection required" state
  | 'timeout'
  | 'server' // 5xx / unexpected response
  | 'rejected' // 4xx — request refused (bad input, rate limited, …)
  | 'invalid_response'; // response failed validation

export class NetworkError extends Error {
  constructor(
    readonly kind: NetworkErrorKind,
    message: string,
    readonly status?: number,
    /** Parsed JSON error body, when the server sent one (validate before use). */
    readonly body?: unknown,
  ) {
    super(message);
    this.name = 'NetworkError';
  }
}

export function isNetworkError(e: unknown): e is NetworkError {
  return e instanceof NetworkError;
}

export interface RequestOptions extends Omit<RequestInit, 'signal'> {
  /** Abort after this many ms. Default 20 s. */
  timeoutMs?: number;
  /** Retries for timeout / 5xx (never for 4xx or offline). Default 1. */
  retries?: number;
  /** Requests sharing a key while one is in flight share its result. */
  dedupeKey?: string;
}

const inflight = new Map<string, Promise<unknown>>();

async function once(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch {
    if (controller.signal.aborted) throw new NetworkError('timeout', 'The request timed out.');
    // fetch rejects with TypeError on DNS/connection failure.
    const status = await refreshConnectivity();
    throw new NetworkError(
      status === 'offline' ? 'offline' : 'server',
      status === 'offline' ? 'No internet connection.' : 'Could not reach the server.',
    );
  } finally {
    clearTimeout(timer);
  }
}

async function run<T>(url: string, opts: RequestOptions): Promise<T> {
  const { timeoutMs = 20_000, retries = 1, dedupeKey: _k, ...init } = opts;
  if ((await refreshConnectivity()) === 'offline') {
    throw new NetworkError('offline', 'No internet connection.');
  }
  let attempt = 0;
  for (;;) {
    try {
      const res = await once(url, init, timeoutMs);
      if (!res.ok) {
        const body: unknown = await res.json().catch(() => undefined);
        if (res.status >= 500) throw new NetworkError('server', `Server error (${res.status}).`, res.status, body);
        throw new NetworkError('rejected', `Request refused (${res.status}).`, res.status, body);
      }
      try {
        return (await res.json()) as T;
      } catch {
        throw new NetworkError('invalid_response', 'The server sent an unreadable response.');
      }
    } catch (e) {
      const retryable = isNetworkError(e) && (e.kind === 'timeout' || e.kind === 'server');
      if (!retryable || attempt >= retries) throw e;
      attempt += 1;
      await new Promise((r) => setTimeout(r, 500 * 2 ** (attempt - 1)));
    }
  }
}

/**
 * fetch + JSON with offline pre-check, timeout, bounded retry with backoff,
 * in-flight de-duplication and typed `NetworkError`s. Callers must validate
 * the returned JSON (zod) — it is `unknown` by default on purpose.
 */
export function requestJson<T = unknown>(url: string, opts: RequestOptions = {}): Promise<T> {
  const key = opts.dedupeKey;
  if (key) {
    const existing = inflight.get(key);
    if (existing) return existing as Promise<T>;
  }
  const p = run<T>(url, opts);
  if (key) {
    inflight.set(key, p);
    void p.finally(() => inflight.delete(key)).catch(() => {});
  }
  return p;
}
