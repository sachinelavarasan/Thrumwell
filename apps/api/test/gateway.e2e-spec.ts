import { ServiceUnavailableException, UnprocessableEntityException, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { aiItemResponseSchema, aiPhotoResponseSchema } from '@thrumwell/shared';
import request from 'supertest';
import { vi } from 'vitest';
import { GeminiService } from '../src/ai/gemini.service.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap.js';
import { AppConfigService } from '../src/config/app-config.service.js';

const TOKEN = process.env.GATEWAY_TOKEN!;
const auth = { Authorization: `Bearer ${TOKEN}` };

const analysis = {
  items: [
    { name: 'Idli', portion: '3 pieces', grams: 120, confidence: 0.85, description: '', calories: 160, proteinG: 5.4, carbsG: 33.6, fatG: 0.6, fiberG: 1.8 },
  ],
  warnings: ['No reference object for scale; portions are rough.'],
  lowConfidence: false,
  noFoodDetected: false,
  notes: '',
};

const gemini = {
  model: 'gemini-test',
  analyzePhoto: vi.fn(),
  estimateItem: vi.fn(),
};

async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(GeminiService)
    .useValue(gemini)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app, app.get(AppConfigService));
  await app.init();
  return app;
}

describe('AI gateway', () => {
  let app: INestApplication;

  beforeEach(async () => {
    vi.clearAllMocks();
    app = await createApp(); // fresh throttler storage per test
  });
  afterEach(() => app.close());

  it('serves health and privacy without a token', async () => {
    await request(app.getHttpServer()).get('/health').expect(200).expect((r) => expect(r.body.status).toBe('ok'));
    await request(app.getHttpServer()).get('/privacy').expect(200).expect('Content-Type', /html/);
    await request(app.getHttpServer()).get('/').expect(200).expect('Content-Type', /html/).expect(/Operational/);
  });

  it('requires the access token on AI routes', async () => {
    const res = await request(app.getHttpServer()).post('/api/ai/photo').send({ imageBase64: 'aGVsbG8=' }).expect(401);
    expect(res.body).toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED' });
    await request(app.getHttpServer()).post('/api/ai/photo').set('Authorization', 'Bearer wrong').send({ imageBase64: 'aGVsbG8=' }).expect(401);
    expect(gemini.analyzePhoto).not.toHaveBeenCalled();
  });

  it('analyses a photo and returns the shared contract', async () => {
    gemini.analyzePhoto.mockResolvedValueOnce(analysis);
    const res = await request(app.getHttpServer())
      .post('/api/ai/photo')
      .set(auth)
      .send({ imageBase64: 'aGVsbG8=', mimeType: 'image/jpeg', hint: 'homemade' })
      .expect(200);
    expect(aiPhotoResponseSchema.parse(res.body)).toEqual({ analysis, model: 'gemini-test' });
    expect(gemini.analyzePhoto).toHaveBeenCalledWith('aGVsbG8=', 'image/jpeg', 'homemade');
  });

  it('rejects invalid requests with VALIDATION_FAILED', async () => {
    const res = await request(app.getHttpServer()).post('/api/ai/photo').set(auth).send({ imageBase64: '', mimeType: 'image/gif' }).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    await request(app.getHttpServer()).post('/api/ai/item').set(auth).send({ name: 'Dosa', grams: 0 }).expect(400);
  });

  it('passes through stable error codes', async () => {
    gemini.analyzePhoto.mockRejectedValueOnce(new UnprocessableEntityException({ code: 'ANALYSIS_FAILED', message: 'x' }));
    expect((await request(app.getHttpServer()).post('/api/ai/photo').set(auth).send({ imageBase64: 'aGVsbG8=' }).expect(422)).body.code).toBe(
      'ANALYSIS_FAILED',
    );
    gemini.estimateItem.mockRejectedValueOnce(new ServiceUnavailableException({ code: 'AI_UNAVAILABLE', message: 'x' }));
    expect((await request(app.getHttpServer()).post('/api/ai/item').set(auth).send({ name: 'Dosa', grams: 80 }).expect(503)).body.code).toBe(
      'AI_UNAVAILABLE',
    );
  });

  it('estimates a single item', async () => {
    const estimate = { calories: 168, proteinG: 4, carbsG: 26, fatG: 5, fiberG: 1, confidence: 0.7, unknownFood: false };
    gemini.estimateItem.mockResolvedValueOnce(estimate);
    const res = await request(app.getHttpServer()).post('/api/ai/item').set(auth).send({ name: ' Dosa ', grams: 80 }).expect(200);
    expect(aiItemResponseSchema.parse(res.body).estimate).toEqual(estimate);
    expect(gemini.estimateItem).toHaveBeenCalledWith('Dosa', 80);
  });

  it('rate-limits photo analysis per client', async () => {
    gemini.analyzePhoto.mockResolvedValue(analysis);
    for (let i = 0; i < 6; i++) {
      await request(app.getHttpServer()).post('/api/ai/photo').set(auth).send({ imageBase64: 'aGVsbG8=' }).expect(200);
    }
    const res = await request(app.getHttpServer()).post('/api/ai/photo').set(auth).send({ imageBase64: 'aGVsbG8=' }).expect(429);
    expect(res.body.code).toBe('TOO_MANY_REQUESTS');
  });
});
