import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ZodError } from 'zod';
import { captureException } from '../observability/sentry.js';

interface ErrorBody {
  statusCode: number;
  code: string;
  message: string;
  /** Field-level issues, present only for validation failures. */
  details?: { path: string; message: string }[];
}

const CODE_BY_STATUS: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'TOO_MANY_REQUESTS',
};

/**
 * Every error leaves the API as `{ statusCode, code, message, details? }`.
 * `code` is a stable, machine-readable string the mobile app switches on
 * (e.g. `ANALYSIS_FAILED`); throw `new ForbiddenException({ code, message })`
 * to set it explicitly, otherwise it is derived from the status.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpException');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    const body = this.toBody(exception);

    if (body.statusCode >= 500) {
      this.logger.error(
        `${req.method} ${req.url} -> ${body.statusCode}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
      captureException(exception);
    }

    res.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown): ErrorBody {
    if (exception instanceof ZodError) {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        details: exception.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();

      if (typeof response === 'string') {
        return {
          statusCode: status,
          code: CODE_BY_STATUS[status] ?? 'ERROR',
          message: response,
        };
      }

      const r = response as Record<string, unknown>;
      const rawMessage = r.message;
      const message = Array.isArray(rawMessage)
        ? rawMessage.join(', ')
        : typeof rawMessage === 'string'
          ? rawMessage
          : exception.message;

      return {
        statusCode: status,
        code:
          typeof r.code === 'string'
            ? r.code
            : status === HttpStatus.BAD_REQUEST && Array.isArray(r.errors)
              ? 'VALIDATION_FAILED' // nestjs-zod's ZodValidationException
              : (CODE_BY_STATUS[status] ?? 'ERROR'),
        message,
        details: Array.isArray(r.errors)
          ? (r.errors as { path: (string | number)[]; message: string }[]).map(
              (e) => ({ path: e.path?.join('.') ?? '', message: e.message }),
            )
          : undefined,
      };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
    };
  }
}
