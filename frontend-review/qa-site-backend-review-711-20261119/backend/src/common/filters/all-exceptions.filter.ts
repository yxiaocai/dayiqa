import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { AppException, ErrorCode } from '../errors/app-exception';
import { redactAny } from '../logging/redact';

const STATUS_TO_CODE: Record<number, ErrorCode> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  429: 'RATE_LIMITED',
  501: 'NOT_IMPLEMENTED',
};

/**
 * 全局异常过滤器：统一输出 { success:false, error:{ code, message, details } }。
 * 5xx 与未知异常只返回固定文案，堆栈 / SQL / Prisma 报错细节只写（脱敏后的）服务端日志，不返回客户端。
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (res.headersSent) return;

    let status = 500;
    let code: ErrorCode = 'INTERNAL_ERROR';
    let message = '服务器开小差了，请稍后再试';
    let details: unknown = null;

    if (exception instanceof AppException) {
      status = exception.getStatus();
      code = exception.code;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      // Nest 内置异常（路由不存在等）
      status = exception.getStatus();
      code = STATUS_TO_CODE[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'FORBIDDEN');
      message = status === 404 ? '资源不存在' : status >= 500 ? message : '请求不合法';
    } else if (this.isBodyParserError(exception)) {
      // body-parser：JSON 格式错误 / 请求体过大
      const e = exception as { status: number; type?: string };
      status = e.status;
      if (e.type === 'entity.too.large') {
        code = 'PAYLOAD_TOO_LARGE';
        message = '请求体过大';
      } else {
        code = 'VALIDATION_ERROR';
        message = '请求体格式不正确';
      }
    }

    if (status >= 500) {
      // 服务端日志保留脱敏后的堆栈，便于排查；绝不回传客户端
      this.logger.error(redactAny(exception));
    }

    res.status(status).json({ success: false, error: { code, message, details } });
  }

  private isBodyParserError(e: unknown): boolean {
    return (
      typeof e === 'object' &&
      e !== null &&
      typeof (e as { status?: unknown }).status === 'number' &&
      (e as { status: number }).status >= 400 &&
      (e as { status: number }).status < 500 &&
      typeof (e as { type?: unknown }).type === 'string'
    );
  }
}
