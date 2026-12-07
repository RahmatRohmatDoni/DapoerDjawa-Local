import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const method = request?.method || 'UNKNOWN';
    const url = request?.url || 'UNKNOWN';
    const fallback = 'Terjadi kesalahan pada server';

    if (exception instanceof SyntaxError && 'status' in exception && (exception as SyntaxError & { status: number }).status === 400) {
      this.logger.error(`[${method} ${url}] 400 - Format request body tidak valid`);
      return response.status(HttpStatus.BAD_REQUEST).json({ error: 'Format request body tidak valid' });
    }

    if (
      exception instanceof Error &&
      (('status' in exception && (exception as Error & { status?: number }).status === HttpStatus.PAYLOAD_TOO_LARGE) ||
        ('type' in exception && (exception as Error & { type?: string }).type === 'entity.too.large'))
    ) {
      this.logger.error(`[${method} ${url}] 413 - Ukuran request body terlalu besar`);
      return response.status(HttpStatus.PAYLOAD_TOO_LARGE).json({ error: 'Ukuran request body terlalu besar' });
    }

    if (!(exception instanceof HttpException)) {
      if (exception instanceof Error) {
        this.logger.error(`[${method} ${url}] 500 - ${exception.message}`, exception.stack);
      } else {
        let serialized: string;
        try {
          serialized = typeof exception === 'string' ? exception : JSON.stringify(exception);
        } catch {
          serialized = String(exception);
        }
        this.logger.error(`[${method} ${url}] 500 - ${serialized}`);
      }
      return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error: fallback });
    }
    const status = exception.getStatus();
    const res = exception.getResponse();
    const raw = typeof res === 'string'
      ? res
      : (res as Record<string, unknown>).message;
    const message = Array.isArray(raw) ? raw.join(', ') : (typeof raw === 'string' ? raw : fallback);

    this.logger.error(`[${method} ${url}] ${status} - ${message}`);

    if (status === HttpStatus.INTERNAL_SERVER_ERROR) {
      return response.status(status).json({ error: fallback });
    }
    response.status(status).json({ error: message });
  }
}
