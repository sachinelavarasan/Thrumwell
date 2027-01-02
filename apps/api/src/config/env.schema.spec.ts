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

  it('reads the app tokens as a list and rejects short ones', () => {
    const t = 'a'.repeat(24);
    expect(validateEnv({ GATEWAY_APP_TOKENS: ` ${t} , ${t}b,` }).GATEWAY_APP_TOKENS).toEqual([t, `${t}b`]);
    expect(validateEnv({}).GATEWAY_APP_TOKENS).toEqual([]);
    expect(() => validateEnv({ GATEWAY_APP_TOKENS: `${t},short` })).toThrow(/at least 24/);
  });

  it('needs a valid service account once Play Integrity is on', () => {
    const json = JSON.stringify({ client_email: 'x@y.iam.gserviceaccount.com', private_key: 'k', other: 1 });
    expect(() => validateEnv({ PLAY_INTEGRITY_MODE: 'monitor' })).toThrow(/PLAY_SERVICE_ACCOUNT_JSON: required/);
    expect(() => validateEnv({ PLAY_SERVICE_ACCOUNT_JSON: '{"oops"' })).toThrow(/service-account key/);
    expect(validateEnv({ PLAY_INTEGRITY_MODE: 'enforce', PLAY_SERVICE_ACCOUNT_JSON: json }).PLAY_SERVICE_ACCOUNT_JSON).toEqual({
      client_email: 'x@y.iam.gserviceaccount.com',
      private_key: 'k',
    });
  });
});
