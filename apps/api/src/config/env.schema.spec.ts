import { validateEnv } from './env.schema.js';

describe('validateEnv', () => {
  it('applies defaults for local development', () => {
    const env = validateEnv({});
    expect(env).toMatchObject({ NODE_ENV: 'development', PORT: 3000, GEMINI_MODEL: 'gemini-3.5-flash-lite' });
    expect(env.GATEWAY_TOKEN).toBeUndefined();
  });

  it('requires a Gemini key in production', () => {
    expect(() => validateEnv({ NODE_ENV: 'production' })).toThrow(/GEMINI_API_KEY: required in production/);
    expect(validateEnv({ NODE_ENV: 'production', GEMINI_API_KEY: 'x' }).NODE_ENV).toBe('production');
  });

  it('rejects a short access token and treats blank as unset', () => {
    expect(() => validateEnv({ GATEWAY_TOKEN: 'short' })).toThrow(/at least 24/);
    expect(validateEnv({ GATEWAY_TOKEN: '   ' }).GATEWAY_TOKEN).toBeUndefined();
  });
});
