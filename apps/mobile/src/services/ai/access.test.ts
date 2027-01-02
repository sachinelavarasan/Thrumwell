import { beforeEach, expect, it, jest } from '@jest/globals';

import { mockFetch, mockNet, resetNet } from '@/test/network-mocks';

import { checkGateway, estimateItem } from './gateway';
import { integrityToken } from './integrity';

jest.mock('@/services/network/connectivity', () => require('@/test/network-mocks').connectivityMock);
jest.mock('@/services/ai/token', () => require('@/test/network-mocks').tokenMock);
const mockNative = {
  prepareIntegrityTokenProviderAsync: jest.fn(async (_project: string) => {}),
  requestIntegrityCheckAsync: jest.fn(async (hash: string) => `proof-of-${hash}`),
};
let mockInstalled = true;
jest.mock('expo', () => ({
  ...(jest.requireActual('expo') as object),
  requireOptionalNativeModule: () => (mockInstalled ? mockNative : null),
}));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_a: string, s: string) =>
    (require('node:crypto') as typeof import('node:crypto')).createHash('sha256').update(s).digest('hex'),
}));

const OURS = 'https://ours.test';
const sha = (s: string) => (require('node:crypto') as typeof import('node:crypto')).createHash('sha256').update(s).digest('hex');
const estimate = { calories: 168, proteinG: 4, carbsG: 26, fatG: 5, fiberG: 1, confidence: 0.7, unknownFood: false };
const answer = () => mockFetch(() => ({ status: 200, body: { estimate, model: 'm' } }));
const headers = (c: { init: RequestInit }) => c.init.headers as Record<string, string>;

beforeEach(() => {
  resetNet();
  mockInstalled = true;
  jest.clearAllMocks();
  process.env.EXPO_PUBLIC_AI_GATEWAY_URL = OURS;
  process.env.EXPO_PUBLIC_AI_APP_TOKEN = 'built-in';
  process.env.EXPO_PUBLIC_PLAY_CLOUD_PROJECT = '123';
});

it('sends the built-in token, the app name and a proof tied to the request', async () => {
  const calls = answer();
  await estimateItem(OURS, { name: 'Dosa', grams: 80 });
  expect(headers(calls[0]!)).toMatchObject({
    Authorization: 'Bearer built-in',
    'X-Thrumwell-Client': expect.stringMatching(/^android\/[\d.]+$/),
    'X-Integrity-Token': `proof-of-${sha(calls[0]!.init.body as string)}`,
  });
});

it('never gives the built-in token or a proof to another address', async () => {
  const calls = answer();
  await estimateItem('https://someone-else.test', { name: 'Dosa', grams: 80 });
  expect(headers(calls[0]!)).not.toHaveProperty('Authorization');
  expect(headers(calls[0]!)).not.toHaveProperty('X-Integrity-Token');
});

it('prefers a token typed in settings, which needs no proof', async () => {
  mockNet.token = 'mine';
  const calls = answer();
  await estimateItem(OURS, { name: 'Dosa', grams: 80 });
  expect(headers(calls[0]!).Authorization).toBe('Bearer mine');
  expect(mockNative.requestIntegrityCheckAsync).not.toHaveBeenCalled();
});

it('still sends the request when no proof can be made', async () => {
  const calls = answer();
  mockInstalled = false; // a build from before the native module
  await estimateItem(OURS, { name: 'Dosa', grams: 80 });
  mockInstalled = true;
  mockNative.requestIntegrityCheckAsync.mockRejectedValueOnce(new Error('no Play')).mockRejectedValueOnce(new Error('no Play'));
  await estimateItem(OURS, { name: 'Dosa', grams: 80 });
  expect(calls).toHaveLength(2);
  for (const c of calls) expect(headers(c)).not.toHaveProperty('X-Integrity-Token');
});

it('starts over once when the token provider has expired', async () => {
  await integrityToken('a', '123');
  mockNative.prepareIntegrityTokenProviderAsync.mockClear();
  mockNative.requestIntegrityCheckAsync.mockRejectedValueOnce(new Error('ERR_APP_INTEGRITY_PROVIDER_INVALID'));
  expect(await integrityToken('b', '123')).toBe(`proof-of-${sha('b')}`);
  expect(mockNative.prepareIntegrityTokenProviderAsync).toHaveBeenCalledTimes(1);
});

it('tests the connection with the token, and explains a refused app', async () => {
  const calls = mockFetch(() => ({ status: 401, body: {} }));
  await expect(checkGateway(OURS, 'typed')).rejects.toMatchObject({ kind: 'unauthorized' });
  expect(calls[0]!.url).toBe(`${OURS}/api/ai/check`);
  expect(headers(calls[0]!).Authorization).toBe('Bearer typed');
  mockFetch(() => ({ status: 403, body: {} }));
  await expect(estimateItem(OURS, { name: 'Dosa', grams: 80 })).rejects.toMatchObject({ kind: 'not_verified' });
});
