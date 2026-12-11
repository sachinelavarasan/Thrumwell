// `@sentry/node` installs global OpenTelemetry HTTP instrumentation on import,
// which we don't want loaded in tests or when no DSN is configured — so it's
// pulled in lazily, only when a DSN is actually present.

type SentryModule = typeof import('@sentry/node');

let sentry: SentryModule | null = null;

/** Initialise Sentry when a DSN is configured. Safe to call when it isn't. */
export async function initSentry(
  dsn: string | undefined,
  environment: string,
): Promise<void> {
  if (!dsn) return;
  sentry = await import('@sentry/node');
  sentry.init({
    dsn,
    environment,
    tracesSampleRate: environment === 'production' ? 0.1 : 1,
  });
}

export function captureException(error: unknown): void {
  sentry?.captureException(error);
}
