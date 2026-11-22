import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Response } from 'express';
import { Observable, map } from 'rxjs';

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  /** 通知列表附带的未读总数（不受 unread 过滤影响） */
  unreadCount?: number;
}

/** 控制器返回 new Paged(items, meta) 即可得到 { success, data: items, meta } */
export class Paged<T> {
  constructor(
    public readonly items: T[],
    public readonly meta: PageMeta,
  ) {}
}

/** 统一成功响应 { success: true, data, meta }；204 不带响应体。 */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const res = ctx.switchToHttp().getResponse<Response>();
    return next.handle().pipe(
      map((value) => {
        if (res.statusCode === 204) return undefined;
        if (value instanceof Paged) {
          return { success: true, data: value.items, meta: value.meta };
        }
        return { success: true, data: value === undefined ? null : value };
      }),
    );
  }
}
