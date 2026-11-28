import { createHmac, timingSafeEqual } from 'crypto';
import { mkdir, readFile, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import path from 'path';
import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../common/clock/clock';
import { APP_CONFIG, AppConfig } from '../config/app-config';

export interface SignedLink {
  url: string;
  expiresAt: string;
}

const GET_TTL_SECONDS = 3600;

/**
 * 本地对象存储。对象不公共读：PUT / GET 都靠 HMAC 签名，密钥用 JWT access secret。
 * 对象键只含课程 id 与附件 id，不包含用户给的文件名，避免路径穿越。
 */
@Injectable()
export class ObjectStorage {
  private readonly root: string;

  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {
    this.root = cfg.uploadDir || path.join(tmpdir(), 'dayiqa-uploads');
  }

  objectKey(courseId: string, attachmentId: string): string {
    return `c/${courseId}/${attachmentId}`;
  }

  private abs(key: string): string {
    if (!/^c\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/i.test(key)) {
      throw new Error('非法对象键');
    }
    const root = path.resolve(this.root);
    const full = path.resolve(root, key);
    if (full !== root && !full.startsWith(root + path.sep)) throw new Error('非法对象键');
    return full;
  }

  async put(key: string, body: Buffer): Promise<void> {
    const full = this.abs(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, body);
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      return await readFile(this.abs(key));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }

  async remove(key: string): Promise<void> {
    try {
      await rm(this.abs(key), { force: true });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw e;
    }
  }

  sign(id: string, op: 'put' | 'get', ttlSeconds = op === 'get' ? GET_TTL_SECONDS : this.cfg.uploadPutTtlSeconds): SignedLink {
    const exp = Math.floor(this.clock.now() / 1000) + ttlSeconds;
    const body = Buffer.from(JSON.stringify({ id, op, exp })).toString('base64url');
    const sig = createHmac('sha256', this.cfg.jwtAccessSecret).update(body).digest('base64url');
    const token = `${body}.${sig}`;
    const rel = `/api/v1/uploads/${id}/object?token=${encodeURIComponent(token)}`;
    return {
      url: this.cfg.uploadPublicBase ? `${this.cfg.uploadPublicBase}${rel}` : rel,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  verify(id: string, token: unknown, op: 'put' | 'get'): boolean {
    if (typeof token !== 'string' || token.length > 4096) return false;
    const dot = token.indexOf('.');
    if (dot <= 0 || dot === token.length - 1) return false;
    const body = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    const expect = createHmac('sha256', this.cfg.jwtAccessSecret).update(body).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expect);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
    let payload: { id?: unknown; op?: unknown; exp?: unknown };
    try {
      payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as typeof payload;
    } catch {
      return false;
    }
    if (payload.id !== id || payload.op !== op || typeof payload.exp !== 'number') return false;
    if (!Number.isFinite(payload.exp) || payload.exp * 1000 < this.clock.now()) return false;
    return true;
  }
}
