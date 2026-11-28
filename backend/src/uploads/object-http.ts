import type { INestApplication } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { raw } from 'express';
import { AppException } from '../common/errors/app-exception';
import { AttachmentsService } from './attachments.service';
import { MAX_IMAGE_BYTES } from './sniff';

function sendError(res: Response, e: unknown): void {
  if (e instanceof AppException) {
    const body = e.getResponse() as { code?: string; message?: string; details?: unknown };
    res.status(e.getStatus()).json({
      success: false,
      error: { code: body.code ?? 'INTERNAL_ERROR', message: body.message ?? e.message, details: body.details ?? null },
    });
    return;
  }
  res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: '服务器开小差了，请稍后再试', details: null },
  });
}

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function asciiName(name: string): string {
  const cleaned = name.replace(/[^\w.\-]+/g, '_').replace(/^\.+/, '').slice(0, 80);
  return cleaned || 'image';
}

/**
 * 预签名 PUT / 签名 GET 不走 JSON 包装，也不依赖 Bearer（api.md 2.6）。
 * 在 Nest 路由注册之前挂上，避免被全局前缀和响应拦截器改写。
 */
export function mountObjectRoutes(app: INestApplication): void {
  const express = app.getHttpAdapter().getInstance();
  const limit = MAX_IMAGE_BYTES + 1024;

  express.put(
    '/api/v1/uploads/:id/object',
    (req: Request, res: Response, next: NextFunction) => {
      raw({ type: () => true, limit })(req, res, (err: unknown) => {
        if (err) {
          res.status(413).json({
            success: false,
            error: { code: 'FILE_TOO_LARGE', message: '单张图片不能超过 5 MB', details: null },
          });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      try {
        const svc = app.get(AttachmentsService);
        const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        await svc.receivePut(one(req.params.id) ?? '', req.query.token, one(req.headers['content-type']), body);
        res.status(204).end();
      } catch (e) {
        sendError(res, e);
      }
    },
  );

  express.get('/api/v1/uploads/:id/object', async (req: Request, res: Response) => {
    try {
      const svc = app.get(AttachmentsService);
      const file = await svc.readObject(one(req.params.id) ?? '', req.query.token);
      res.status(200);
      res.setHeader('Content-Type', file.contentType);
      res.setHeader('Content-Length', String(file.body.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=60');
      res.setHeader('Content-Disposition', `inline; filename="${asciiName(file.filename)}"`);
      res.end(file.body);
    } catch (e) {
      sendError(res, e);
    }
  });
}
