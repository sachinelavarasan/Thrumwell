import { z } from 'zod';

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

    SENTRY_DSN: z.string().url().optional(),
  })
  .superRefine((env, ctx) => {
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
