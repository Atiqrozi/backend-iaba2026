import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common";
import { map, Observable } from "rxjs";

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const response = _context.switchToHttp().getResponse<{ getHeader(name: string): string | number | undefined }>();
    return next.handle().pipe(
      map((result) => {
        if (String(response.getHeader("content-type") ?? "").includes("text/csv")) return result;
        if (result && typeof result === "object" && "success" in result) return result;
        if (result && typeof result === "object" && "items" in result && "meta" in result) {
          const page = result as { items: unknown; meta: unknown };
          return { success: true, message: "Operation successful", data: page.items, meta: page.meta };
        }
        return { success: true, message: "Operation successful", data: result ?? null, meta: null };
      }),
    );
  }
}
