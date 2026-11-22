import { CallHandler, CanActivate, ExecutionContext, Inject, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import { Observable, catchError, throwError } from 'rxjs';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { AppException, Errors } from '../common/errors/app-exception';
import { RATE_LIMIT_STORE, RateLimitStore } from '../rate-limit/rate-limit.store';

const HOUR_MS = 60 * 60_000;
const key = (ip: string) => `register:fail:ip:${ip}`;

/**
 * 注册限流之「检查」（PRD v1.0.4 第 1 条）：该 IP 本小时失败注册已达上限 → 429 RATE_LIMITED。
 * Guard 先于校验管道执行，所以被限流后即使请求本身合法也一律拒绝。
 */
@Injectable()
export class RegisterThrottleGuard implements CanActivate {
  constructor(
    @Inject(RATE_LIMIT_STORE) private readonly store: RateLimitStore,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const s = await this.store.peek(key(req.ip ?? 'unknown'));
    if (s && s.count >= this.cfg.registerMaxPerHour) throw Errors.rateLimited();
    return true;
  }
}

/**
 * 注册限流之「计数」：只计失败的注册——参数校验失败（400 VALIDATION_ERROR）与邮箱已占用（409 EMAIL_TAKEN）；
 * 成功注册不计数，避免开学时同一教室 / 校园出口 IP 下集体注册被误拦。
 * 拦截器包住校验管道，所以管道抛出的校验错误也会被计到。
 */
@Injectable()
export class RegisterFailureInterceptor implements NestInterceptor {
  constructor(@Inject(RATE_LIMIT_STORE) private readonly store: RateLimitStore) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request>();
    return next.handle().pipe(
      catchError((e: unknown) => {
        const counted = e instanceof AppException && (e.code === 'VALIDATION_ERROR' || e.code === 'EMAIL_TAKEN');
        if (!counted) return throwError(() => e);
        return new Observable<never>((sub) => {
          this.store
            .increment(key(req.ip ?? 'unknown'), HOUR_MS)
            .catch(() => undefined)
            .finally(() => sub.error(e));
        });
      }),
    );
  }
}
