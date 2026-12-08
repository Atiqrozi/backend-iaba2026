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
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const mongoError = exception && typeof exception === 'object'
      ? exception as { name?: string; code?: number; keyPattern?: Record<string, unknown> }
      : null;
    const isDuplicateKeyError = mongoError?.code === 11000;
    if (isDuplicateKeyError) {
      const indexFields = Object.keys(mongoError.keyPattern ?? {}).join(', ') || 'unknown';
      this.logger.error(`MongoDB duplicate key for ${request.method} ${request.url}; index fields: ${indexFields}`);
    }
    const status = exception instanceof HttpException
      ? exception.getStatus()
      : isDuplicateKeyError
        ? HttpStatus.CONFLICT
        : mongoError?.name === 'CastError' || mongoError?.name === 'ValidationError'
          ? HttpStatus.BAD_REQUEST
          : HttpStatus.INTERNAL_SERVER_ERROR;
    if (status === HttpStatus.INTERNAL_SERVER_ERROR) {
      const errorName = exception instanceof Error ? exception.name : typeof exception;
      const errorMessage = exception instanceof Error ? exception.message : 'Unknown exception';
      this.logger.error(
        `Unhandled exception for ${request.method} ${request.url}: ${errorName}: ${errorMessage}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }
    const exceptionResponse = exception instanceof HttpException ? exception.getResponse() : null;
    const body = typeof exceptionResponse === 'object' && exceptionResponse !== null
      ? exceptionResponse as Record<string, unknown>
      : null;
    const message = status === HttpStatus.INTERNAL_SERVER_ERROR
      ? 'Internal server error'
      : body && 'message' in body
        ? body.message
        : isDuplicateKeyError
          ? 'A record with the same unique key already exists'
          : exception instanceof HttpException ? exception.message : 'Request failed';
    if (body?.success === false) {
      response.status(status).json({ ...body, path: request.url, timestamp: new Date().toISOString() });
      return;
    }

    response.status(status).json({
      success: false,
      message: Array.isArray(message) ? 'Validation failed' : message,
      error: {
        code: typeof body?.code === 'string'
          ? body.code
          : isDuplicateKeyError
            ? 'DUPLICATE_KEY'
            : status === HttpStatus.INTERNAL_SERVER_ERROR ? 'INTERNAL_SERVER_ERROR' : `HTTP_${status}`,
        details: Array.isArray(message) ? message : Array.isArray(body?.details) ? body.details : [],
      },
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }
}
