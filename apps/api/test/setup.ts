// Deterministic env for every spec: no real Gemini key, a known access token.
// The Gemini client is always mocked or overridden in tests.
process.env.NODE_ENV = 'test';
process.env.GEMINI_API_KEY = 'test-key';
process.env.GEMINI_MODEL = 'gemini-test';
process.env.GATEWAY_TOKEN = 'test-gateway-token-0123456789abcdef';
process.env.GATEWAY_APP_TOKENS = 'test-app-token-old-0123456789abcdef, test-app-token-new-0123456789abcdef';
