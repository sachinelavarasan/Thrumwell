import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './bootstrap.js';
import { AppConfigService } from './config/app-config.service.js';
import { initSentry } from './observability/sentry.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Play Integrity tokens are tied to a hash of the exact bytes received.
    rawBody: true,
    logger: process.env.NODE_ENV === 'production' ? ['error', 'warn', 'log'] : ['error', 'warn', 'log', 'debug'],
  });
  const config = app.get(AppConfigService);
  await initSentry(config.get('SENTRY_DSN'), config.get('NODE_ENV'));
  configureApp(app, config);
  app.enableShutdownHooks();

  const port = config.get('PORT');
  await app.listen(port);
  new Logger('Bootstrap').log(
    `AI gateway on http://localhost:${port} · model ${config.get('GEMINI_MODEL')} · token ${config.get('GATEWAY_TOKEN') ? 'required' : 'not required'}`,
  );
}

// No top-level await: Vercel's runtime loads this module and takes over listen(),
// so awaiting bootstrap here makes the module load wait on itself and every request hang.
bootstrap().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
