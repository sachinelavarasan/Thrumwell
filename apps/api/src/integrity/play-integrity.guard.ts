import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash } from 'node:crypto';
import type { GatewayRequest } from '../common/gateway-token.guard.js';
import { AppConfigService } from '../config/app-config.service.js';
import { PlayIntegrityService, verdictProblem } from './play-integrity.service.js';

const GENUINE_APP_KEY = 'genuineApp';

/** Routes that cost money: the public app must prove it is the real one. */
export const GenuineAppOnly = () => SetMetadata(GENUINE_APP_KEY, true);

/**
 * Checks the `X-Integrity-Token` header on `@GenuineAppOnly()` routes. The
 * token is tied to a hash of the exact request body, so it can't be moved to
 * another request. Callers with the owner's private token skip this.
 *
 * PLAY_INTEGRITY_MODE: `off` does nothing, `monitor` only logs the result
 * (to see how many installs would be refused), `enforce` refuses.
 */
@Injectable()
export class PlayIntegrityGuard implements CanActivate {
  private readonly logger = new Logger('PlayIntegrity');

  constructor(
    private readonly reflector: Reflector,
    private readonly config: AppConfigService,
    private readonly integrity: PlayIntegrityService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const mode = this.config.get('PLAY_INTEGRITY_MODE');
    if (mode === 'off') return true;
    if (!this.reflector.getAllAndOverride<boolean>(GENUINE_APP_KEY, [context.getHandler(), context.getClass()])) return true;
    const request = context.switchToHttp().getRequest<GatewayRequest>();
    if (request.access !== 'app') return true;

    const problem = await this.check(request);
    if (mode === 'monitor' || problem === null) {
      this.logger.log(`${mode} ${problem ?? 'ok'}`);
      return true;
    }
    this.logger.warn(`${mode} ${problem}`);
    if (problem === 'google_unavailable') {
      throw new ServiceUnavailableException({ code: 'AI_UNAVAILABLE', message: 'Could not verify the app right now.' });
    }
    throw new ForbiddenException({ code: 'APP_NOT_VERIFIED', message: 'This app could not be verified with Google Play.' });
  }

  private async check(request: GatewayRequest): Promise<string | null> {
    const token = request.headers['x-integrity-token'];
    if (typeof token !== 'string' || !token) return 'missing';
    try {
      const verdict = await this.integrity.decode(token);
      if (!verdict) return 'invalid_token';
      return verdictProblem(verdict, {
        packageName: this.config.get('ANDROID_PACKAGE_NAME'),
        requestHash: createHash('sha256').update(request.rawBody ?? '').digest('hex'),
        now: Date.now(),
      });
    } catch (e) {
      // The message only: request details would include the token.
      this.logger.error(`Google check failed: ${e instanceof Error ? e.message : 'unknown error'}`);
      return 'google_unavailable';
    }
  }
}
