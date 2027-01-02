import { z } from 'zod';

/** A comma-separated list of access tokens. */
const tokenList = z
  .string()
  .default('')
  .transform((v) => v.split(',').map((t) => t.trim()).filter(Boolean))
  .refine((list) => list.every((t) => t.length >= 24), 'each token must be at least 24 characters');

/** A Google service-account key file, pasted as one line of JSON. */
const serviceAccount = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v?.trim()) return undefined;
    try {
      return z.object({ client_email: z.string().email(), private_key: z.string().min(1) }).parse(JSON.parse(v));
    } catch {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'must be the full JSON of a Google service-account key' });
      return z.NEVER;
    }
  });

/**
 * Every environment variable the AI gateway reads. Validated at boot so a
 * misconfigured deploy fails fast with a readable error.
 *
 * The gateway is stateless: no database, no user accounts, nothing stored.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    /** Comma-separated CORS origins. The Android app doesn't need CORS; leave empty in production. */
    CORS_ORIGINS: z.string().default(''),

    /** Google AI Studio key. Lives only on the server, never in the app. */
    GEMINI_API_KEY: z.string().default(''),
    GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
    /** Upper bound for one Gemini call, ms. */
    GEMINI_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(120_000).default(45_000),

    /**
     * Optional shared access token. When set, every /api route requires
     * `Authorization: Bearer <token>`; the user enters it once in the app's
     * AI settings (stored in the device keystore, not in the app bundle).
     */
    GATEWAY_TOKEN: z
      .string()
      .optional()
      .transform((v) => (v?.trim() ? v.trim() : undefined))
      .refine((v) => v === undefined || v.length >= 24, 'GATEWAY_TOKEN must be at least 24 characters'),

    /**
     * Tokens shipped inside the public app, separate from GATEWAY_TOKEN so they
     * can be replaced. Keep the old one in the list until its app versions are gone.
     */
    GATEWAY_APP_TOKENS: tokenList,

    /** Proof that a request comes from the real app: `off`, `monitor` (log only) or `enforce`. */
    PLAY_INTEGRITY_MODE: z.enum(['off', 'monitor', 'enforce']).default('off'),
    PLAY_SERVICE_ACCOUNT_JSON: serviceAccount,
    ANDROID_PACKAGE_NAME: z.string().default('com.thrumwell.app'),

    SENTRY_DSN: z.string().url().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.PLAY_INTEGRITY_MODE !== 'off' && !env.PLAY_SERVICE_ACCOUNT_JSON) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PLAY_SERVICE_ACCOUNT_JSON'],
        message: 'required unless PLAY_INTEGRITY_MODE is off',
      });
    }
    if (env.NODE_ENV === 'production' && !env.GEMINI_API_KEY) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['GEMINI_API_KEY'], message: 'required in production' });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment variables:\n${issues}`);
  }
  return parsed.data;
}
