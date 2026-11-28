import { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { json } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { createValidationPipe } from './common/utils/validation';
import { APP_CONFIG, AppConfig } from './config/app-config';
import { mountObjectRoutes } from './uploads/object-http';

/** main.ts 与 e2e 测试共用：统一挂载前缀、CORS、Cookie、校验、异常过滤与响应包装 */
export function configureApp(app: INestApplication): void {
  const cfg = app.get<AppConfig>(APP_CONFIG);
  const express = app as NestExpressApplication;

  express.set('trust proxy', cfg.trustProxy);
  express.disable('x-powered-by');
  express.use(helmet());
  // 签名上传 / 下载在 JSON 解析之前挂上，响应保持原始字节，不走统一包装。
  mountObjectRoutes(app);
  express.use(json({ limit: '1mb' }));
  express.use(cookieParser());

  // CORS：只放行白名单 Origin，并允许携带 credentials；绝不使用 *
  app.enableCors({
    origin: (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => {
      if (!origin) return cb(null, false); // 非浏览器请求无需 CORS 头
      cb(null, cfg.corsOrigins.includes(origin.replace(/\/+$/, '').toLowerCase()));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Requested-With', 'X-Client-Type'],
    maxAge: 600,
  });

  // 所有响应禁止缓存（含令牌、临时密码的响应）
  express.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());
}
