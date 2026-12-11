import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { AppConfigService } from '../config/app-config.service.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';

const digest = (s: string) => createHash('sha256').update(s).digest();

/**
 * When GATEWAY_TOKEN is configured, require `Authorization: Bearer <token>`
 * on every non-public route. Constant-time comparison (hash first so lengths
 * match). Without a token configured the gateway is open (local dev).
 */
@Injectable()
export class GatewayTokenGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: AppConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get('GATEWAY_TOKEN');
    if (!expected) return true;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;

    const header = context.switchToHttp().getRequest<Request>().headers.authorization ?? '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (match && timingSafeEqual(digest(match[1]!.trim()), digest(expected))) return true;
    throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Missing or invalid gateway access token.' });
  }
}
