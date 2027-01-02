import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/**
 * What the app calls itself, e.g. `android/2.0.0`. Useful for reading logs, but
 * anyone can send it, so never decide access on it. Other values aren't logged.
 */
export function clientName(header: unknown): string {
  return typeof header === 'string' && /^android\/[\d.]{1,16}$/.test(header) ? header : 'other';
}

/** One line per request: `METHOD /url STATUS (Nms) client`, via the Nest logger. */
@Injectable()
export class LoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(request: Request, response: Response, next: NextFunction): void {
    const { method, originalUrl } = request;
    const start = Date.now();

    response.on('finish', () => {
      const { statusCode } = response;
      const ms = Date.now() - start;
      const line = `${method} ${originalUrl} ${statusCode} (${ms}ms) ${clientName(request.headers['x-thrumwell-client'])}`;
      if (statusCode >= 500) {
        this.logger.error(line);
      } else if (statusCode >= 400) {
        this.logger.warn(line);
      } else {
        this.logger.log(line);
      }
    });

    next();
  }
}
