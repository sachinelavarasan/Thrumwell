import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { AppConfigService } from '../config/app-config.service.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';

/** Who is calling: the owner's private token, or the one shipped inside the public app. */
export type Access = 'owner' | 'app';
export type GatewayRequest = Request & { access?: Access; rawBody?: Buffer };

const digest = (s: string) => createHash('sha256').update(s).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

/**
 * Requires `Authorization: Bearer <token>` on every non-public route once
 * GATEWAY_TOKEN or GATEWAY_APP_TOKENS is configured. Constant-time comparison
 * (hash first so lengths match). With neither set the gateway is open (local dev).
 *
 * The app's tokens can be read out of the app, so they only identify it;
 * PlayIntegrityGuard is what proves a request comes from the real app.
 */
@Injectable()
export class GatewayTokenGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: AppConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const owner = this.config.get('GATEWAY_TOKEN');
    const app = this.config.get('GATEWAY_APP_TOKENS');
    const request = context.switchToHttp().getRequest<GatewayRequest>();
    if (!owner && !app.length) {
      request.access = 'owner';
      return true;
    }
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;

    const token = /^Bearer\s+(.+)$/i.exec(request.headers.authorization ?? '')?.[1]?.trim();
    if (token && owner && same(token, owner)) request.access = 'owner';
    else if (token && app.some((t) => same(token, t))) request.access = 'app';
    else throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Missing or invalid gateway access token.' });
    return true;
  }
}
