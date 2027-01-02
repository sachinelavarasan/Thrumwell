import { vi } from 'vitest';

const generateContent = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
  createUserContent: (parts: unknown) => parts,
  createPartFromBase64: (data: string, mimeType: string) => ({ inlineData: { data, mimeType } }),
  Type: { OBJECT: 'OBJECT', ARRAY: 'ARRAY', STRING: 'STRING', NUMBER: 'NUMBER', BOOLEAN: 'BOOLEAN' },
}));

const { GeminiService, normalizeAnalysis } = await import('./gemini.service.js');

const configWith = (env: Record<string, unknown>) =>
  ({ get: (k: string) => ({ GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-test', GEMINI_TIMEOUT_MS: 30_000, ...env })[k] }) as never;

const item = {
  name: 'Idli',
  portion: '3 pieces',
  grams: 120,
  confidence: 0.85,
  description: 'Three steamed idlis',
  calories: 160,
  proteinG: 5.4,
  carbsG: 33.6,
  fatG: 0.6,
  fiberG: 1.8,
};
const analysis = { items: [item], warnings: [], lowConfidence: false, noFoodDetected: false, notes: '' };
const reply = (text: string) => generateContent.mockResolvedValueOnce({ text, usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 2 } });

beforeEach(() => generateContent.mockReset());

describe('GeminiService.analyzePhoto', () => {
  const service = new GeminiService(configWith({}));

  it('returns a validated analysis and sends the image inline', async () => {
    reply(JSON.stringify(analysis));
    const result = await service.analyzePhoto('aGVs\nbG8=', 'image/jpeg', 'homemade');
    expect(result.items[0]!.name).toBe('Idli');
    const call = generateContent.mock.calls[0]![0];
    expect(call.model).toBe('gemini-test');
    expect(call.contents[0]).toContain('homemade');
    expect(call.contents[1]).toEqual({ inlineData: { data: 'aGVsbG8=', mimeType: 'image/jpeg' } });
    expect(call.config.responseMimeType).toBe('application/json');
  });

  it('strips markdown fences', async () => {
    reply('```json\n' + JSON.stringify(analysis) + '\n```');
    expect((await service.analyzePhoto('aGVsbG8=', 'image/jpeg')).items).toHaveLength(1);
  });

  it('retries once with a stricter prompt, then gives up with 422', async () => {
    reply('nope');
    reply(JSON.stringify(analysis));
    await expect(service.analyzePhoto('aGVsbG8=', 'image/jpeg')).resolves.toBeTruthy();
    expect(generateContent.mock.calls[1]![0].contents[0]).toMatch(/not valid JSON/);

    reply('nope');
    reply(JSON.stringify({ ...analysis, items: [{ ...item, confidence: 7 }] }));
    await expect(service.analyzePhoto('aGVsbG8=', 'image/jpeg')).rejects.toMatchObject({ status: 422 });
  });

  it('maps Gemini failures to 503 and a missing key to 503', async () => {
    generateContent.mockRejectedValueOnce(new Error('quota'));
    await expect(service.analyzePhoto('aGVsbG8=', 'image/jpeg')).rejects.toMatchObject({ status: 503 });
    await expect(new GeminiService(configWith({ GEMINI_API_KEY: '' })).estimateItem('Dosa', 80)).rejects.toMatchObject({ status: 503 });
    expect(generateContent).toHaveBeenCalledTimes(1);
  });
});

describe('when Gemini is overloaded', () => {
  const service = new GeminiService(configWith({}));
  const failWith = (status: number) => generateContent.mockRejectedValueOnce(Object.assign(new Error('x'), { status }));
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('tries again and answers', async () => {
    failWith(503);
    failWith(503);
    reply(JSON.stringify(analysis));
    const result = service.analyzePhoto('aGVsbG8=', 'image/jpeg');
    await vi.runAllTimersAsync();
    expect((await result).items).toHaveLength(1);
    expect(generateContent).toHaveBeenCalledTimes(3);
  });

  it('gives up after three tries', async () => {
    failWith(503);
    failWith(503);
    failWith(503);
    const result = expect(service.analyzePhoto('aGVsbG8=', 'image/jpeg')).rejects.toMatchObject({ status: 503 });
    await vi.runAllTimersAsync();
    await result;
    expect(generateContent).toHaveBeenCalledTimes(3);
  });

  it.each([400, 403, 404, 429])('does not repeat a %i, which another try would not fix', async (status) => {
    failWith(status);
    await expect(service.analyzePhoto('aGVsbG8=', 'image/jpeg')).rejects.toMatchObject({ status: 503 });
    expect(generateContent).toHaveBeenCalledTimes(1);
  });
});

describe('GeminiService.estimateItem', () => {
  it('validates the estimate', async () => {
    const service = new GeminiService(configWith({}));
    reply(JSON.stringify({ calories: 168, proteinG: 4, carbsG: 26, fatG: 5, fiberG: 1, confidence: 0.7, unknownFood: false }));
    expect(await service.estimateItem('Dosa', 80)).toMatchObject({ calories: 168, unknownFood: false });
    expect(generateContent.mock.calls[0]![0].contents[0]).toBe('Food: Dosa\nPortion: 80 g');
  });
});

describe('normalizeAnalysis', () => {
  it('empties items when no food is detected, and vice versa', () => {
    expect(normalizeAnalysis({ ...analysis, noFoodDetected: true })).toMatchObject({ items: [], noFoodDetected: true });
    expect(normalizeAnalysis({ ...analysis, items: [] })).toMatchObject({ noFoodDetected: true });
  });

  it('flags low confidence when any item is uncertain', () => {
    expect(normalizeAnalysis({ ...analysis, items: [{ ...item, confidence: 0.3 }] }).lowConfidence).toBe(true);
    expect(normalizeAnalysis(analysis).lowConfidence).toBe(false);
  });
});
