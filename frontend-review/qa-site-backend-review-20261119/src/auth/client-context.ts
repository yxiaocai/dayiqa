import type { ClientType } from '@prisma/client';
import type { Request } from 'express';
import { AppConfig, normalizeOrigin } from '../config/app-config';
import { Errors } from '../common/errors/app-exception';

export const REFRESH_COOKIE = 'refresh_token';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

/**
 * 客户端模式（api.md 2.2 / 2.3）：
 *  - 未带 X-Client-Type 或为 web → Web 模式（refresh 只走 HttpOnly Cookie）；
 *  - miniprogram → refresh 只走请求体，不设 Cookie；
 *  - app 预留，MVP 不开放；其它值 400。
 */
export function resolveClientType(req: Request): ClientType {
  const raw = req.headers['x-client-type'];
  const v = (Array.isArray(raw) ? raw[0] : raw)?.trim().toLowerCase();
  if (!v || v === 'web') return 'web';
  if (v === 'miniprogram') return 'miniprogram';
  throw Errors.validation([{ field: 'X-Client-Type', message: '不支持的客户端类型' }], '不支持的客户端类型');
}

function originOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return normalizeOrigin(new URL(value).origin);
  } catch {
    return null;
  }
}

/** 请求来源：Origin 优先，缺失时回退 Referer 的 origin */
export function requestOrigin(req: Request): string | null {
  const o = req.headers.origin;
  if (typeof o === 'string' && o.length > 0) {
    return o === 'null' ? 'null' : normalizeOrigin(o);
  }
  const ref = req.headers.referer;
  return originOf(typeof ref === 'string' ? ref : undefined);
}

/**
 * Web 模式 refresh / logout 的 CSRF 校验：
 *  1. Origin（或 Referer）必须落在白名单内；
 *  2. 必须带自定义头 X-Requested-With: fetch（跨站简单表单无法带上，且会触发 CORS 预检）。
 * 任一不满足 → 403 CSRF_REJECTED。
 */
export function assertWebCsrf(req: Request, cfg: AppConfig): void {
  const origin = requestOrigin(req);
  if (!origin || !cfg.corsOrigins.includes(origin)) throw Errors.csrfRejected();
  const xrw = req.headers['x-requested-with'];
  const v = (Array.isArray(xrw) ? xrw[0] : xrw)?.trim().toLowerCase();
  if (v !== 'fetch') throw Errors.csrfRejected();
}

/**
 * Web 模式下 login / register 会写入 refresh Cookie。为防登录 CSRF（攻击者诱导浏览器以攻击者账号登录），
 * 若请求带了 Origin 且不在白名单内则拒绝；没有 Origin 的非浏览器调用不受影响。
 */
export function assertWebOriginIfPresent(req: Request, cfg: AppConfig): void {
  const o = req.headers.origin;
  if (typeof o === 'string' && o.length > 0 && !cfg.corsOrigins.includes(normalizeOrigin(o))) {
    throw Errors.csrfRejected();
  }
}
