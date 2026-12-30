import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { HttpExceptionFilter } from './http-exception.filter';

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;
  let mockJson: jest.Mock;
  let mockStatus: jest.Mock;
  let host: any;

  beforeEach(() => {
    filter = new HttpExceptionFilter();
    mockJson = jest.fn();
    mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    host = {
      switchToHttp: () => ({
        getResponse: () => ({ status: mockStatus }),
        getRequest: () => ({ method: 'GET', url: '/test' }),
      }),
    };
  });

  it('returns proper status and message for HttpException', () => {
    const exception = new HttpException('Not found', HttpStatus.NOT_FOUND);

    filter.catch(exception, host);

    expect(mockStatus).toHaveBeenCalledWith(404);
    expect(mockJson).toHaveBeenCalledWith({ error: 'Not found' });
  });

  it('joins array messages from ValidationPipe', () => {
    const exception = new HttpException(
      { statusCode: 400, message: ['field1 required', 'field2 invalid'], error: 'Bad Request' },
      HttpStatus.BAD_REQUEST,
    );

    filter.catch(exception, host);

    expect(mockStatus).toHaveBeenCalledWith(400);
    expect(mockJson).toHaveBeenCalledWith({ error: 'field1 required, field2 invalid' });
  });

  it('returns 400 for SyntaxError with status 400 (malformed JSON)', () => {
    const err = new SyntaxError('Unexpected token');
    (err as any).status = 400;

    filter.catch(err, host);

    expect(mockStatus).toHaveBeenCalledWith(400);
    expect(mockJson).toHaveBeenCalledWith({ error: 'Format request body tidak valid' });
  });

  it('returns 413 for PayloadTooLargeError (body limit exceeded)', () => {
    const err = new Error('request entity too large');
    (err as any).status = 413;
    (err as any).type = 'entity.too.large';

    filter.catch(err, host);

    expect(mockStatus).toHaveBeenCalledWith(413);
    expect(mockJson).toHaveBeenCalledWith({ error: 'Ukuran request body terlalu besar' });
  });

  it('returns 500 with generic message for unknown errors', () => {
    filter.catch(new Error('kaboom'), host);

    expect(mockStatus).toHaveBeenCalledWith(500);
    expect(mockJson).toHaveBeenCalledWith({ error: 'Terjadi kesalahan pada server' });
  });

  it('returns generic message for HttpException with 500 status', () => {
    const exception = new HttpException('secret DB info', HttpStatus.INTERNAL_SERVER_ERROR);

    filter.catch(exception, host);

    expect(mockStatus).toHaveBeenCalledWith(500);
    expect(mockJson).toHaveBeenCalledWith({ error: 'Terjadi kesalahan pada server' });
  });

  it('does NOT leak stack traces in response', () => {
    const err = new Error('sensitive stack');
    err.stack = 'Error: sensitive stack\n    at Object.<anonymous> (/app/src/secret.ts:42:13)';

    filter.catch(err, host);

    const responseBody = mockJson.mock.calls[0][0];
    expect(responseBody.error).not.toContain('stack');
    expect(responseBody.error).not.toContain('/app/src');
    expect(responseBody.error).toBe('Terjadi kesalahan pada server');
  });

  it('handles non-Error unknown exceptions and logs them', () => {
    const loggerSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation();

    filter.catch('random string', host);

    expect(mockStatus).toHaveBeenCalledWith(500);
    expect(mockJson).toHaveBeenCalledWith({ error: 'Terjadi kesalahan pada server' });
    expect(loggerSpy).toHaveBeenCalledWith('[GET /test] 500 - random string');

    loggerSpy.mockRestore();
  });

  it('logs plain non-Error database error objects while returning generic 500', () => {
    const loggerSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const dbErr = { message: 'relation not found', code: '42P01', details: 'missing table' };

    filter.catch(dbErr, host);

    expect(mockStatus).toHaveBeenCalledWith(500);
    expect(mockJson).toHaveBeenCalledWith({ error: 'Terjadi kesalahan pada server' });
    expect(loggerSpy).toHaveBeenCalledWith(expect.stringContaining('42P01'));

    loggerSpy.mockRestore();
  });

  it('handles HttpException with object response containing message string', () => {
    const exception = new HttpException({ message: 'Custom msg', statusCode: 403 }, HttpStatus.FORBIDDEN);

    filter.catch(exception, host);

    expect(mockStatus).toHaveBeenCalledWith(403);
    expect(mockJson).toHaveBeenCalledWith({ error: 'Custom msg' });
  });

  it('returns early without writing response when response.headersSent is true', () => {
    const sentHost = {
      switchToHttp: () => ({
        getResponse: () => ({ headersSent: true, status: mockStatus }),
        getRequest: () => ({ method: 'GET', url: '/events/orders' }),
      }),
    } as any;

    filter.catch(new Error('late error'), sentHost);

    expect(mockStatus).not.toHaveBeenCalled();
    expect(mockJson).not.toHaveBeenCalled();
  });

  it('maps PrismaClientInitializationError to 503 Service Unavailable', () => {
    const err = new Prisma.PrismaClientInitializationError('DB unreachable', '6.19.0', 'P1001');

    filter.catch(err, host);

    expect(mockStatus).toHaveBeenCalledWith(503);
    expect(mockJson).toHaveBeenCalledWith({
      error: 'Database lokal SQLite tidak dapat diakses. Pastikan migrasi Prisma sudah dijalankan.',
    });
  });

  it('maps PrismaClientValidationError to 400 Bad Request', () => {
    const err = new Prisma.PrismaClientValidationError('Invalid field', { clientVersion: '6.19.0' });

    filter.catch(err, host);

    expect(mockStatus).toHaveBeenCalledWith(400);
    expect(mockJson).toHaveBeenCalledWith({ error: 'Format atau parameter data tidak valid' });
  });

  it('maps PrismaClientKnownRequestError codes P2000, P2002, P2003, and P2025 accurately', () => {
    const p2000 = new Prisma.PrismaClientKnownRequestError('Too long', {
      code: 'P2000',
      clientVersion: '6.19.0',
    });
    filter.catch(p2000, host);
    expect(mockStatus).toHaveBeenLastCalledWith(400);

    const p2002 = new Prisma.PrismaClientKnownRequestError('Unique', {
      code: 'P2002',
      clientVersion: '6.19.0',
    });
    filter.catch(p2002, host);
    expect(mockStatus).toHaveBeenLastCalledWith(409);

    const p2003 = new Prisma.PrismaClientKnownRequestError('FK', {
      code: 'P2003',
      clientVersion: '6.19.0',
    });
    filter.catch(p2003, host);
    expect(mockStatus).toHaveBeenLastCalledWith(400);

    const p2025 = new Prisma.PrismaClientKnownRequestError('Not found', {
      code: 'P2025',
      clientVersion: '6.19.0',
    });
    filter.catch(p2025, host);
    expect(mockStatus).toHaveBeenLastCalledWith(404);
  });
});
