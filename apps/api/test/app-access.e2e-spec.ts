import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { vi } from 'vitest';
import { GeminiService } from '../src/ai/gemini.service.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap.js';
import { AppConfigService } from '../src/config/app-config.service.js';
import { PlayIntegrityService } from '../src/integrity/play-integrity.service.js';

const OWNER = process.env.GATEWAY_TOKEN!;
const [OLD_APP, NEW_APP] = process.env.GATEWAY_APP_TOKENS!.split(',').map((t) => t.trim()) as [string, string];
const body = JSON.stringify({ name: 'Dosa', grams: 80 });
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

const gemini = { model: 'gemini-test', analyzePhoto: vi.fn(), estimateItem: vi.fn() };
const integrity = { decode: vi.fn() };
const verdict = (over: { hash?: string; at?: number; app?: string; device?: string[] } = {}) => ({
  requestDetails: {
    requestPackageName: 'com.thrumwell.app',
    requestHash: over.hash ?? sha(body),
    timestampMillis: over.at ?? Date.now(),
  },
  appIntegrity: { appRecognitionVerdict: over.app ?? 'PLAY_RECOGNIZED' },
  deviceIntegrity: { deviceRecognitionVerdict: over.device ?? ['MEETS_DEVICE_INTEGRITY'] },
});

describe('access for the public app', () => {
  let app: INestApplication;

  async function start(mode: 'off' | 'monitor' | 'enforce') {
    const ref = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GeminiService)
      .useValue(gemini)
      .overrideProvider(PlayIntegrityService)
      .useValue(integrity)
      .compile();
    const nest = ref.createNestApplication<NestExpressApplication>({ rawBody: true });
    const config = nest.get(AppConfigService);
    const get = config.get.bind(config);
    vi.spyOn(config, 'get').mockImplementation(((key: never) => (key === 'PLAY_INTEGRITY_MODE' ? mode : get(key))) as never);
    configureApp(nest, config);
    await nest.init();
    app = nest;
  }

  const ask = (token: string, proof?: string) => {
    const r = request(app.getHttpServer())
      .post('/api/ai/item')
      .set('Content-Type', 'application/json')
      .set('Authorization', `Bearer ${token}`);
    return (proof ? r.set('X-Integrity-Token', proof) : r).send(body);
  };

  beforeEach(() => {
    vi.resetAllMocks();
    gemini.estimateItem.mockResolvedValue({
      calories: 168, proteinG: 4, carbsG: 26, fatG: 5, fiberG: 1, confidence: 0.7, unknownFood: false,
    });
  });
  afterEach(() => app.close());

  it('accepts the app tokens, old and new, and lets the app test its token', async () => {
    await start('off');
    await ask(OLD_APP).expect(200);
    await ask(NEW_APP).expect(200);
    await ask('something-else').expect(401);
    const check = () => request(app.getHttpServer()).get('/api/ai/check');
    await check().expect(401);
    await check().set('Authorization', `Bearer ${NEW_APP}`).expect(200, { ok: true });
    expect(integrity.decode).not.toHaveBeenCalled();
  });

  it('monitor mode never refuses', async () => {
    await start('monitor');
    await ask(NEW_APP).expect(200);
    integrity.decode.mockResolvedValueOnce(verdict({ app: 'UNRECOGNIZED_VERSION' }));
    await ask(NEW_APP, 'proof').expect(200);
    integrity.decode.mockRejectedValueOnce(new Error('down'));
    await ask(NEW_APP, 'proof').expect(200);
  });

  it('enforce mode lets in the real app, and the owner without proof', async () => {
    await start('enforce');
    integrity.decode.mockResolvedValueOnce(verdict());
    await ask(NEW_APP, 'proof').expect(200);
    expect(integrity.decode).toHaveBeenCalledWith('proof');
    await ask(OWNER).expect(200);
  });

  it('enforce mode refuses everything else before Gemini is called', async () => {
    await start('enforce');
    expect((await ask(NEW_APP).expect(403)).body.code).toBe('APP_NOT_VERIFIED');
    for (const bad of [
      null,
      verdict({ hash: sha('another request') }),
      verdict({ at: Date.now() - 10 * 60_000 }),
      verdict({ app: 'UNRECOGNIZED_VERSION' }),
      verdict({ device: [] }),
      // What Google returns for a token used too often.
      { requestDetails: {}, appIntegrity: { appRecognitionVerdict: 'UNEVALUATED' }, deviceIntegrity: {} },
    ]) {
      integrity.decode.mockResolvedValueOnce(bad);
      await ask(NEW_APP, 'proof').expect(403);
    }
    integrity.decode.mockRejectedValueOnce(new Error('down'));
    expect((await ask(NEW_APP, 'proof').expect(503)).body.code).toBe('AI_UNAVAILABLE');
    expect(gemini.estimateItem).not.toHaveBeenCalled();
  });
});
