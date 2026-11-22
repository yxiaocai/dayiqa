import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { maskIp } from '../utils/misc';

/**
 * 访问日志：只记录方法、路径（不含查询串）、状态码、耗时、脱敏后的 IP。
 * 绝不记录请求头（Authorization / Cookie）、请求体或响应体。
 */
@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction) {
    const start = Date.now();
    res.on('finish', () => {
      const path = (req.originalUrl || req.url).split('?')[0];
      this.logger.log(
        `${req.method} ${path} ${res.statusCode} ${Date.now() - start}ms ip=${maskIp(req.ip)}`,
      );
    });
    next();
  }
}
