/**
 * Helpers for tests that touch the network layer. Pair with:
 *
 *   jest.mock('@/services/network/connectivity', () => require('@/test/network-mocks').connectivityMock);
 *   jest.mock('@/services/ai/token', () => require('@/test/network-mocks').tokenMock);
 */
import { jest } from '@jest/globals';

export const mockNet = { status: 'online' as 'online' | 'offline', token: null as string | null };

export const connectivityMock = {
  startConnectivityMonitor: () => {},
  getConnectivity: () => mockNet.status,
  refreshConnectivity: async () => mockNet.status,
  useConnectivity: () => mockNet.status,
  useIsOffline: () => mockNet.status === 'offline',
};

export const tokenMock = {
  getGatewayToken: async () => mockNet.token,
  setGatewayToken: async (t: string | null) => {
    mockNet.token = t?.trim() || null;
  },
};

export interface FetchCall {
  url: string;
  init: RequestInit;
}

type Responder = (url: string, init: RequestInit) => { status: number; body?: unknown } | 'network-error';

/** Install a fetch mock; returns the recorded calls. */
export function mockFetch(responder: Responder): FetchCall[] {
  const calls: FetchCall[] = [];
  globalThis.fetch = jest.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init: init ?? {} });
    const r = responder(url, init ?? {});
    if (r === 'network-error') throw new TypeError('Network request failed');
    return {
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      json: async () => {
        if (r.body === undefined) throw new SyntaxError('no body');
        return r.body;
      },
    } as Response;
  }) as typeof fetch;
  return calls;
}

export function resetNet() {
  mockNet.status = 'online';
  mockNet.token = null;
}
