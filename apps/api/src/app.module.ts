import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ZodValidationPipe } from 'nestjs-zod';
import { AiModule } from './ai/ai.module.js';
import { GatewayTokenGuard } from './common/gateway-token.guard.js';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { ConfigModule } from './config/config.module.js';
import { PlayIntegrityGuard } from './integrity/play-integrity.guard.js';
import { PlayIntegrityService } from './integrity/play-integrity.service.js';
import { HealthModule } from './health/health.module.js';
import { LegalModule } from './legal/legal.module.js';
import { LoggerMiddleware } from './observability/logger.middleware.js';

/**
 * Thrumwell AI gateway: a stateless proxy in front of Gemini so the API key
 * never ships in the app. No database, no accounts, nothing persisted.
 */
@Module({
  imports: [
    ConfigModule,
    // Default ceilings per client IP; the AI routes set tighter ones.
    ThrottlerModule.forRoot({
      throttlers: [
        { name: 'minute', ttl: 60_000, limit: 60 },
        { name: 'hour', ttl: 3_600_000, limit: 600 },
      ],
    }),
    AiModule,
    HealthModule,
    LegalModule,
  ],
  providers: [
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    PlayIntegrityService,
    // Token first (cheap reject), then rate limits, then the check that calls Google.
    { provide: APP_GUARD, useClass: GatewayTokenGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: PlayIntegrityGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggerMiddleware).forRoutes('*');
  }
}
