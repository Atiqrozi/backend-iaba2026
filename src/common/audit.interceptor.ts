import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Request } from 'express';
import { Types } from 'mongoose';
import { catchError, concatMap, Observable, throwError } from 'rxjs';
import { AuditLogsService } from '../modules/audit-logs/audit-logs.service';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly audit: AuditLogsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request & { user?: { id?: string } }>();
    const method = request.method.toUpperCase();
    const routePath = request.route?.path?.toString();
    const path = routePath ? `${request.baseUrl}${routePath}` : request.path;
    const action = `${method} ${path}`;
    const shouldLog = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method) ||
      path.endsWith('/auth/login') || path.endsWith('/auth/logout');
    if (!shouldLog) return next.handle();

    return next.handle().pipe(
      concatMap(async (result) => {
        await this.audit.record({
          userId: request.user?.id ? new Types.ObjectId(request.user.id) : undefined,
          action,
          module: path.split('/')[1] ?? 'api',
          description: `${method} ${path} completed`,
          targetId: typeof request.params?.id === 'string' ? request.params.id : undefined,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        });
        return result;
      }),
      catchError((error: unknown) => {
        if (path.includes('/attendance/')) {
          return this.audit.record({
            userId: request.user?.id ? new Types.ObjectId(request.user.id) : undefined,
            action: 'CHECK_IN_REJECTED',
            module: 'attendance',
            description: 'Check-in request was rejected',
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
          }).then(() => { throw error; });
        }
        return throwError(() => error);
      }),
    );
  }
}
