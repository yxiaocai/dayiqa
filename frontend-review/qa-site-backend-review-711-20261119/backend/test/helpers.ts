import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { GlobalRole } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { hashPassword } from '../src/common/utils/password';
import { PrismaService } from '../src/prisma/prisma.service';
import { RATE_LIMIT_STORE, RateLimitStore } from '../src/rate-limit/rate-limit.store';
import { CLOCK, Clock } from '../src/common/clock/clock';

/** 可控时钟：默认走真实时间 + 偏移；freeze() 后时间静止，用来精确测边界 */
export class TestClock implements Clock {
  private offsetMs = 0;
  private frozenAt: number | null = null;
  now(): number {
    return this.frozenAt ?? Date.now() + this.offsetMs;
  }
  /** 冻结在当前时刻，返回该时刻 */
  freeze(): number {
    this.frozenAt = this.now();
    return this.frozenAt;
  }
  /** 把时间向后拨 ms 毫秒（冻结时在冻结点上累加） */
  advance(ms: number) {
    if (this.frozenAt !== null) this.frozenAt += ms;
    else this.offsetMs += ms;
  }
  reset() {
    this.offsetMs = 0;
    this.frozenAt = null;
  }
}

export const ORIGIN = 'https://qa.example.com';

export interface TestCtx {
  app: INestApplication;
  prisma: PrismaService;
  store: RateLimitStore;
  clock: TestClock;
  http: () => ReturnType<typeof request>;
}

export async function createTestApp(opts: { logger?: any; controllers?: any[] } = {}): Promise<TestCtx> {
  const clock = new TestClock();
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: opts.controllers ?? [],
  })
    .overrideProvider(CLOCK)
    .useValue(clock)
    .compile();
  const app = moduleRef.createNestApplication({ logger: opts.logger ?? false });
  configureApp(app);
  await app.init();
  return {
    app,
    prisma: app.get(PrismaService),
    store: app.get(RATE_LIMIT_STORE),
    clock,
    http: () => request(app.getHttpServer()),
  };
}

export async function resetDb(ctx: TestCtx) {
  await ctx.prisma.$executeRawUnsafe('TRUNCATE TABLE "users" CASCADE');
  await ctx.store.clear();
  ctx.clock.reset();
}

let ipCounter = 0;
/** 每次返回一个全新的「客户端 IP」（通过 X-Forwarded-For 传入，测试环境 TRUST_PROXY=true） */
export function nextIp(): string {
  ipCounter += 1;
  return `10.${(ipCounter >> 16) & 255}.${(ipCounter >> 8) & 255}.${ipCounter & 255}`;
}

export const STRONG = 'Passw0rd123';

export async function makeUser(
  ctx: TestCtx,
  o: {
    email: string;
    role?: GlobalRole;
    password?: string;
    displayName?: string;
    mustChangePassword?: boolean;
  },
) {
  const passwordHash = await hashPassword(o.password ?? STRONG);
  return ctx.prisma.user.create({
    data: {
      email: o.email.toLowerCase(),
      passwordHash,
      displayName: o.displayName ?? '测试用户',
      role: o.role ?? 'student',
      mustChangePassword: o.mustChangePassword ?? false,
    },
  });
}

export interface Login {
  status: number;
  body: any;
  accessToken: string;
  refreshCookie: string | null;
  setCookie: string[];
}

export function getRefreshCookie(res: request.Response): string | null {
  const arr = ([] as string[]).concat((res.headers['set-cookie'] as unknown as string[]) ?? []);
  const line = arr.find((c) => c.startsWith('refresh_token='));
  if (!line) return null;
  return line.split(';')[0].slice('refresh_token='.length);
}

export function toLogin(res: request.Response): Login {
  return {
    status: res.status,
    body: res.body,
    accessToken: res.body?.data?.accessToken,
    refreshCookie: getRefreshCookie(res),
    setCookie: ([] as string[]).concat((res.headers['set-cookie'] as unknown as string[]) ?? []),
  };
}

/** Web 模式登录（带合法 Origin）。每次默认使用新 IP，避免互相触发 IP 限流。 */
export async function webLogin(ctx: TestCtx, email: string, password = STRONG, ip = nextIp()) {
  const res = await ctx
    .http()
    .post('/api/v1/auth/login')
    .set('Origin', ORIGIN)
    .set('X-Forwarded-For', ip)
    .send({ email, password });
  return toLogin(res);
}

export async function miniLogin(ctx: TestCtx, email: string, password = STRONG, ip = nextIp()) {
  const res = await ctx
    .http()
    .post('/api/v1/auth/login')
    .set('X-Client-Type', 'miniprogram')
    .set('X-Forwarded-For', ip)
    .send({ email, password });
  return res;
}

/** Web 模式 refresh（Cookie + 合法 Origin + 自定义头） */
export function webRefresh(ctx: TestCtx, cookie: string | null, extra: { body?: object } = {}) {
  let r = ctx
    .http()
    .post('/api/v1/auth/refresh')
    .set('Origin', ORIGIN)
    .set('X-Requested-With', 'fetch');
  if (cookie !== null) r = r.set('Cookie', `refresh_token=${cookie}`);
  return r.send(extra.body ?? {});
}

export function webLogout(ctx: TestCtx, cookie: string | null) {
  let r = ctx.http().post('/api/v1/auth/logout').set('Origin', ORIGIN).set('X-Requested-With', 'fetch');
  if (cookie !== null) r = r.set('Cookie', `refresh_token=${cookie}`);
  return r.send({});
}

export function miniRefresh(ctx: TestCtx, refreshToken: string | undefined) {
  return ctx
    .http()
    .post('/api/v1/auth/refresh')
    .set('X-Client-Type', 'miniprogram')
    .send(refreshToken === undefined ? {} : { refreshToken });
}

export function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

export async function adminToken(ctx: TestCtx, email = 'root@example.com') {
  await makeUser(ctx, { email, role: 'admin', displayName: '根管理员' });
  const l = await webLogin(ctx, email);
  return l.accessToken;
}
