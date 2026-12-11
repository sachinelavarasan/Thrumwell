import type { NestExpressApplication } from '@nestjs/platform-express';
import type { RequestHandler } from 'express';
import * as helmetModule from 'helmet';
import type { AppConfigService } from './config/app-config.service.js';

// Vercel's builder resolves helmet's CommonJS types, where the default import is the
// module object, not the function; unwrap it so both type resolutions compile.
const helmet = ((helmetModule as { default?: unknown }).default ?? helmetModule) as () => RequestHandler;

/** HTTP-level setup shared by main.ts and the e2e tests. */
export function configureApp(app: NestExpressApplication, config: AppConfigService): void {
  app.use(helmet());
  // Base64 photo inline: the app sends ~1024 px JPEGs (a few hundred KB).
  app.useBodyParser('json', { limit: '6mb' });
  // Behind one reverse proxy (Render/Fly/Cloud Run): use the client IP for rate limits.
  app.set('trust proxy', 1);
  const origins = config.corsOrigins;
  if (origins.length) app.enableCors({ origin: origins });
  app.setGlobalPrefix('api', { exclude: ['/', 'health', 'privacy'] });
}
