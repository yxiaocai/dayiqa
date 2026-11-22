import { INestApplication } from '@nestjs/common';
import {
  ORIGIN, STRONG, TestCtx, adminToken, bearer, createTestApp, getRefreshCookie, makeUser, miniLogin,
  miniRefresh, nextIp, resetDb, toLogin, webLogin, webLogout, webRefresh,
} from './helpers';

describe('账号与会话（auth）', () => {
  let ctx: TestCtx;
  beforeAll(async () => { ctx = await createTestApp(); });
  afterAll(async () => { await ctx.app.close(); });
  beforeEach(async () => { await resetDb(ctx); });

  const register = (body: object, ip = nextIp(), headers: Record<string, string> = {}) => {
    let r = ctx.http().post('/api/v1/auth/register').set('X-Forwarded-For', ip);
    for (const [k, v] of Object.entries(headers)) r = r.set(k, v);
    return r.send(body);
  };

  /** 把可注入时钟向后拨 sec 秒，模拟宽限期过去（不真等） */
  const backdateRotated = async (sec: number) => ctx.clock.advance(sec * 1000);

  // ---------------------------------------------------------------- 注册
  describe('POST /auth/register', () => {
    it('成功：201，只能是学生，邮箱转小写，Web 模式只下发 HttpOnly Cookie', async () => {
      const res = await register(
        { email: '  Stu.One@Example.COM ', password: STRONG, displayName: ' 小李 ', role: 'admin' },
        nextIp(),
        { Origin: ORIGIN },
      );
      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      const d = res.body.data;
      expect(d.user).toMatchObject({
        email: 'stu.one@example.com', displayName: '小李', role: 'student', mustChangePassword: false,
      });
      expect(d.user.passwordHash).toBeUndefined();
      expect(d.accessToken).toEqual(expect.any(String));
      expect(d.expiresIn).toBe(900);
      expect(d.refreshToken).toBeUndefined();

      const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('refresh_token='))!;
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/Secure/i);
      expect(cookie).toMatch(/SameSite=Strict/i);
      expect(cookie).toMatch(/Path=\/api\/v1\/auth(;|$)/);
      expect(cookie).toMatch(/Max-Age=604800/);

      const db = await ctx.prisma.user.findFirst({ where: { email: 'stu.one@example.com' } });
      expect(db?.role).toBe('student');
      expect(db?.passwordHash.startsWith('$argon2id$')).toBe(true);
    });

    it('小程序模式：refreshToken 在响应体，不设 Cookie', async () => {
      const res = await register(
        { email: 'mini@example.com', password: STRONG, displayName: '小程序用户' },
        nextIp(),
        { 'X-Client-Type': 'miniprogram' },
      );
      expect(res.status).toBe(201);
      expect(res.body.data.refreshToken).toEqual(expect.any(String));
      expect(res.headers['set-cookie']).toBeUndefined();
    });

    it('邮箱已存在（大小写不敏感）→ 409 EMAIL_TAKEN', async () => {
      await makeUser(ctx, { email: 'dup@example.com' });
      const res = await register({ email: 'DUP@example.com', password: STRONG, displayName: '重复' });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EMAIL_TAKEN');
    });

    it.each([
      ['昵称 1 字', { displayName: '李' }, 'displayName'],
      ['昵称 21 字', { displayName: '一二三四五六七八九十一二三四五六七八九十一' }, 'displayName'],
      ['昵称全空白', { displayName: '    ' }, 'displayName'],
      ['密码 7 位', { password: 'Abcde12' }, 'password'],
      ['密码无数字', { password: 'Abcdefghij' }, 'password'],
      ['密码无字母', { password: '1234567890' }, 'password'],
      ['密码 65 位', { password: 'a1'.repeat(32) + 'b' }, 'password'],
      ['邮箱格式错误', { email: 'not-an-email' }, 'email'],
    ])('校验失败：%s → 400 VALIDATION_ERROR 且 details 指向字段', async (_n, patch, field) => {
      const res = await register({ email: 'v@example.com', password: STRONG, displayName: '合法名', ...patch });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details.map((x: any) => x.field)).toContain(field);
    });

    it('昵称 2 字和 20 字（含中文按码点计）均合法；密码 8 位 / 64 位合法', async () => {
      const a = await register({ email: 'a1@example.com', password: 'Abcdef12', displayName: '李四' });
      const b = await register({
        email: 'a2@example.com', password: ('Ab1' + 'x'.repeat(61)), displayName: '一二三四五六七八九十一二三四五六七八九十',
      });
      expect(a.status).toBe(201);
      expect(b.status).toBe(201);
    });

    it('限流只计失败：成功注册不计数；失败（EMAIL_TAKEN 与校验失败）每 IP 每小时 20 次，之后 429', async () => {
      const ip = nextIp();
      // 25 次成功注册都不计数
      for (let i = 0; i < 25; i++) {
        const r = await register({ email: `ok${i}@example.com`, password: STRONG, displayName: '注册者' }, ip);
        expect(r.status).toBe(201);
      }
      // 10 次 EMAIL_TAKEN + 10 次校验失败 = 20 次失败
      for (let i = 0; i < 10; i++) {
        const r = await register({ email: 'ok0@example.com', password: STRONG, displayName: '注册者' }, ip);
        expect(r.status).toBe(409);
        expect(r.body.error.code).toBe('EMAIL_TAKEN');
      }
      for (let i = 0; i < 10; i++) {
        const r = await register({ email: `bad${i}@example.com`, password: 'short', displayName: '注册者' }, ip);
        expect(r.status).toBe(400);
        expect(r.body.error.code).toBe('VALIDATION_ERROR');
      }
      // 第 21 次：即使请求本身合法也 429
      const blocked = await register({ email: 'late@example.com', password: STRONG, displayName: '注册者' }, ip);
      expect(blocked.status).toBe(429);
      expect(blocked.body.error.code).toBe('RATE_LIMITED');
      // 换 IP 不受影响
      const other = await register({ email: 'other@example.com', password: STRONG, displayName: '注册者' }, nextIp());
      expect(other.status).toBe(201);
    });

    it('19 次失败后第 20 次失败仍按原错误码返回，之后才 429；非白名单 Origin 的 403 不计数', async () => {
      const ip = nextIp();
      await makeUser(ctx, { email: 'taken@example.com' });
      for (let i = 0; i < 19; i++) {
        expect((await register({ email: 'taken@example.com', password: STRONG, displayName: '注册者' }, ip)).status).toBe(409);
      }
      const csrf = await register({ email: 'x@example.com', password: STRONG, displayName: '某某' }, ip, { Origin: 'https://evil.example.org' });
      expect(csrf.status).toBe(403);
      const twentieth = await register({ email: 'taken@example.com', password: STRONG, displayName: '注册者' }, ip);
      expect(twentieth.status).toBe(409);
      const next = await register({ email: 'new@example.com', password: STRONG, displayName: '注册者' }, ip);
      expect(next.status).toBe(429);
    });

    it('Web 模式带了不在白名单的 Origin → 403 CSRF_REJECTED（防登录 CSRF）', async () => {
      const res = await register(
        { email: 'x@example.com', password: STRONG, displayName: '某某' },
        nextIp(),
        { Origin: 'https://evil.example.org' },
      );
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('CSRF_REJECTED');
    });

    it('不支持的 X-Client-Type → 400', async () => {
      const res = await register({ email: 'x@example.com', password: STRONG, displayName: '某某' }, nextIp(), {
        'X-Client-Type': 'app',
      });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  // ---------------------------------------------------------------- 登录与限流
  describe('POST /auth/login', () => {
    it('成功：200，返回 user / accessToken / expiresIn，写 lastLoginAt，Web 不返回 refreshToken', async () => {
      await makeUser(ctx, { email: 'ok@example.com', displayName: '登录者' });
      const l = await webLogin(ctx, 'OK@Example.com');
      expect(l.status).toBe(200);
      expect(l.body.data.user.email).toBe('ok@example.com');
      expect(l.body.data.refreshToken).toBeUndefined();
      expect(l.refreshCookie).toEqual(expect.any(String));
      const u = await ctx.prisma.user.findFirst({ where: { email: 'ok@example.com' } });
      expect(u?.lastLoginAt).not.toBeNull();
    });

    it('refresh token 只存 SHA-256（库里查不到明文）', async () => {
      const u = await makeUser(ctx, { email: 'hash@example.com' });
      const l = await webLogin(ctx, u.email);
      const rows = await ctx.prisma.refreshToken.findMany({ where: { userId: u.id } });
      expect(rows).toHaveLength(1);
      expect(rows[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
      expect(rows[0].tokenHash).not.toBe(l.refreshCookie);
      expect(rows[0].clientType).toBe('web');
    });

    it('账号存在与不存在：错误响应完全同口径（401 INVALID_CREDENTIALS，文案一致）', async () => {
      await makeUser(ctx, { email: 'exists@example.com' });
      const wrongPw = await webLogin(ctx, 'exists@example.com', 'WrongPass123');
      const noUser = await webLogin(ctx, 'nobody@example.com', 'WrongPass123');
      expect(wrongPw.status).toBe(401);
      expect(noUser.status).toBe(401);
      expect(wrongPw.body).toEqual(noUser.body);
      expect(wrongPw.body.error.code).toBe('INVALID_CREDENTIALS');
      expect(wrongPw.body.error.message).toBe('账号或密码错误');
    });

    it('缺少字段 → 400 VALIDATION_ERROR；格式不对的邮箱按「账号或密码错误」处理', async () => {
      const miss = await ctx.http().post('/api/v1/auth/login').set('X-Forwarded-For', nextIp()).send({ email: 'a@b.com' });
      expect(miss.status).toBe(400);
      expect(miss.body.error.code).toBe('VALIDATION_ERROR');
      const bad = await webLogin(ctx, 'not-an-email', 'whatever1');
      expect(bad.status).toBe(401);
      expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('邮箱格式不合法：401 INVALID_CREDENTIALS「账号或密码错误」，并计入 IP 限流（第 6 次 429）', async () => {
      const ip = nextIp();
      for (let i = 0; i < 5; i++) {
        const r = await webLogin(ctx, `not-an-email-${i}`, 'whatever1', ip);
        expect(r.status).toBe(401);
        expect(r.body.error.code).toBe('INVALID_CREDENTIALS');
        expect(r.body.error.message).toBe('账号或密码错误');
      }
      const r6 = await webLogin(ctx, 'still-bad', 'whatever1', ip);
      expect(r6.status).toBe(429);
      expect(r6.body.error.code).toBe('RATE_LIMITED');
    });

    it('按账号计数：连续失败 5 次后冷却，换 IP 也不能清零，正确密码同样 429', async () => {
      await makeUser(ctx, { email: 'victim@example.com' });
      for (let i = 0; i < 5; i++) {
        const r = await webLogin(ctx, 'victim@example.com', 'WrongPass123', nextIp()); // 每次换 IP
        expect(r.status).toBe(401);
      }
      const locked = await webLogin(ctx, 'victim@example.com', STRONG, nextIp());
      expect(locked.status).toBe(429);
      expect(locked.body.error.code).toBe('RATE_LIMITED');
      expect(locked.body.error.message).toBe('尝试次数过多，请稍后再试');
    });

    it('不存在的账号同样 5 次后冷却，且 429 响应与真实账号完全一致', async () => {
      await makeUser(ctx, { email: 'real@example.com' });
      for (let i = 0; i < 5; i++) {
        await webLogin(ctx, 'real@example.com', 'WrongPass123', nextIp());
        await webLogin(ctx, 'ghost@example.com', 'WrongPass123', nextIp());
      }
      const a = await webLogin(ctx, 'real@example.com', 'WrongPass123', nextIp());
      const b = await webLogin(ctx, 'ghost@example.com', 'WrongPass123', nextIp());
      expect(a.status).toBe(429);
      expect(b.status).toBe(429);
      expect(a.body).toEqual(b.body);
    });

    it('按 IP 计数：同一 IP 对不同账号连续失败 5 次后冷却，其它 IP 不受影响', async () => {
      await makeUser(ctx, { email: 'good@example.com' });
      const badIp = nextIp();
      for (let i = 0; i < 5; i++) {
        const r = await webLogin(ctx, `spray${i}@example.com`, 'WrongPass123', badIp);
        expect(r.status).toBe(401);
      }
      const blocked = await webLogin(ctx, 'good@example.com', STRONG, badIp);
      expect(blocked.status).toBe(429);
      const elsewhere = await webLogin(ctx, 'good@example.com', STRONG, nextIp());
      expect(elsewhere.status).toBe(200);
    });

    it('成功登录会清零该账号的失败计数（连续失败才计数）', async () => {
      await makeUser(ctx, { email: 'streak@example.com' });
      for (let round = 0; round < 3; round++) {
        for (let i = 0; i < 4; i++) {
          expect((await webLogin(ctx, 'streak@example.com', 'WrongPass123', nextIp())).status).toBe(401);
        }
        expect((await webLogin(ctx, 'streak@example.com', STRONG, nextIp())).status).toBe(200);
      }
    });

    it('成功登录不清零 IP 维度计数（防止穿插自己的账号绕过按 IP 限制）', async () => {
      await makeUser(ctx, { email: 'mine@example.com' });
      const ip = nextIp();
      for (let i = 0; i < 4; i++) await webLogin(ctx, `t${i}@example.com`, 'WrongPass123', ip);
      expect((await webLogin(ctx, 'mine@example.com', STRONG, ip)).status).toBe(200);
      await webLogin(ctx, 't9@example.com', 'WrongPass123', ip); // 第 5 次失败
      expect((await webLogin(ctx, 'mine@example.com', STRONG, ip)).status).toBe(429);
    });

    it('已注销账号不能登录', async () => {
      const u = await makeUser(ctx, { email: 'gone@example.com' });
      await ctx.prisma.user.update({ where: { id: u.id }, data: { deletedAt: new Date() } });
      const l = await webLogin(ctx, 'gone@example.com');
      expect(l.status).toBe(401);
      expect(l.body.error.code).toBe('INVALID_CREDENTIALS');
    });
  });

  // ---------------------------------------------------------------- GET /users/me
  describe('GET /users/me 与 Bearer 鉴权', () => {
    it('成功返回 user 对象；不含密码哈希', async () => {
      await makeUser(ctx, { email: 'me@example.com', displayName: '我自己' });
      const l = await webLogin(ctx, 'me@example.com');
      const res = await ctx.http().get('/api/v1/users/me').set(bearer(l.accessToken));
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ email: 'me@example.com', displayName: '我自己', role: 'student' });
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2/);
    });

    it('未登录 / 坏 token / 篡改 token → 401 UNAUTHORIZED', async () => {
      expect((await ctx.http().get('/api/v1/users/me')).status).toBe(401);
      const bad = await ctx.http().get('/api/v1/users/me').set(bearer('garbage.token.value'));
      expect(bad.status).toBe(401);
      expect(bad.body.error.code).toBe('UNAUTHORIZED');
      await makeUser(ctx, { email: 'tamper@example.com' });
      const l = await webLogin(ctx, 'tamper@example.com');
      const tampered = l.accessToken.slice(0, -3) + (l.accessToken.endsWith('aaa') ? 'bbb' : 'aaa');
      expect((await ctx.http().get('/api/v1/users/me').set(bearer(tampered))).status).toBe(401);
    });

    it('业务接口不读 Cookie：只带 refresh Cookie 没有 Bearer → 401', async () => {
      await makeUser(ctx, { email: 'cookieonly@example.com' });
      const l = await webLogin(ctx, 'cookieonly@example.com');
      const res = await ctx.http().get('/api/v1/users/me').set('Cookie', `refresh_token=${l.refreshCookie}`);
      expect(res.status).toBe(401);
    });

    it('refresh token 不能当 access 用；账号被注销后 access 立即 401', async () => {
      const u = await makeUser(ctx, { email: 'x@example.com' });
      const l = await webLogin(ctx, 'x@example.com');
      expect((await ctx.http().get('/api/v1/users/me').set(bearer(l.refreshCookie!))).status).toBe(401);
      await ctx.prisma.user.update({ where: { id: u.id }, data: { deletedAt: new Date() } });
      expect((await ctx.http().get('/api/v1/users/me').set(bearer(l.accessToken))).status).toBe(401);
    });
  });

  // ---------------------------------------------------------------- refresh 宽限（PRD v1.0.4 第 5 条）
  describe('refresh 并发宽限 10 秒 → 409 REFRESH_SUPERSEDED', () => {
    const me = (token: string) => ctx.http().get('/api/v1/users/me').set(bearer(token));
    const clearsCookie = (res: any) => {
      const c = ([] as string[]).concat((res.headers['set-cookie'] as unknown as string[]) ?? [])
        .find((x) => x.startsWith('refresh_token='));
      return c !== undefined && /Max-Age=0|Expires=Thu, 01 Jan 1970/.test(c) && /^refresh_token=;/.test(c);
    };

    it('Web 边界 10.000 秒（含）：409 REFRESH_SUPERSEDED、不吊销、不清 Cookie；新 token 与其它会话仍有效', async () => {
      await makeUser(ctx, { email: 'grace-w@example.com' });
      const a = await webLogin(ctx, 'grace-w@example.com');
      const other = await webLogin(ctx, 'grace-w@example.com'); // 另一设备
      ctx.clock.freeze();
      const r2 = await webRefresh(ctx, a.refreshCookie); // 旋转时刻 = 冻结时刻 T
      expect(r2.status).toBe(200);
      const t2 = getRefreshCookie(r2);

      ctx.clock.advance(10_000); // 正好 10.000 秒
      const dup = await webRefresh(ctx, a.refreshCookie);
      expect(dup.status).toBe(409);
      expect(dup.body.error.code).toBe('REFRESH_SUPERSEDED');
      expect(([] as string[]).concat((dup.headers['set-cookie'] as unknown as string[]) ?? [])
        .find((c) => c.startsWith('refresh_token='))).toBeUndefined();

      expect((await me(other.accessToken)).status).toBe(200);
      expect((await webRefresh(ctx, t2)).status).toBe(200);
      expect((await webRefresh(ctx, other.refreshCookie)).status).toBe(200);
      expect(await ctx.prisma.refreshToken.count({ where: { revokedReason: 'reuse' } })).toBe(0);
    });

    it('Web 边界 10.001 秒：401 INVALID_REFRESH_TOKEN + 清 Cookie；该用户全部会话被吊销，各端 access 立即 401', async () => {
      await makeUser(ctx, { email: 'grace-w2@example.com' });
      const a = await webLogin(ctx, 'grace-w2@example.com');
      const other = await webLogin(ctx, 'grace-w2@example.com');
      const mini = await miniLogin(ctx, 'grace-w2@example.com');
      expect((await me(other.accessToken)).status).toBe(200);
      ctx.clock.freeze();
      const r2 = await webRefresh(ctx, a.refreshCookie);
      const t2 = getRefreshCookie(r2);
      expect((await me(r2.body.data.accessToken)).status).toBe(200);

      ctx.clock.advance(10_001);
      const replay = await webRefresh(ctx, a.refreshCookie);
      expect(replay.status).toBe(401);
      expect(replay.body.error.code).toBe('INVALID_REFRESH_TOKEN');
      expect(clearsCookie(replay)).toBe(true);

      for (const tok of [other.accessToken, r2.body.data.accessToken, mini.body.data.accessToken]) {
        expect((await me(tok)).status).toBe(401);
      }
      expect((await webRefresh(ctx, t2)).status).toBe(401);
      expect((await webRefresh(ctx, other.refreshCookie)).status).toBe(401);
      expect((await miniRefresh(ctx, mini.body.data.refreshToken)).status).toBe(401);
      expect(await ctx.prisma.refreshToken.count({ where: { userId: (await ctx.prisma.user.findFirstOrThrow({ where: { email: 'grace-w2@example.com' } })).id, revokedAt: null } })).toBe(0);
    });

    it('小程序边界 10.000 秒（含）：409 REFRESH_SUPERSEDED，无 Set-Cookie，新 token 与其它会话有效', async () => {
      await makeUser(ctx, { email: 'grace-m@example.com' });
      const l1 = await miniLogin(ctx, 'grace-m@example.com');
      const l2 = await miniLogin(ctx, 'grace-m@example.com');
      const t1 = l1.body.data.refreshToken;
      ctx.clock.freeze();
      const r2 = await miniRefresh(ctx, t1);
      expect(r2.status).toBe(200);

      ctx.clock.advance(10_000);
      const dup = await miniRefresh(ctx, t1);
      expect(dup.status).toBe(409);
      expect(dup.body.error.code).toBe('REFRESH_SUPERSEDED');
      expect(dup.headers['set-cookie']).toBeUndefined();
      expect((await me(l2.body.data.accessToken)).status).toBe(200);
      expect((await miniRefresh(ctx, r2.body.data.refreshToken)).status).toBe(200);
      expect((await miniRefresh(ctx, l2.body.data.refreshToken)).status).toBe(200);
    });

    it('小程序边界 10.001 秒：401 INVALID_REFRESH_TOKEN，全部会话吊销、各端 access 立即 401', async () => {
      await makeUser(ctx, { email: 'grace-m2@example.com' });
      const l1 = await miniLogin(ctx, 'grace-m2@example.com');
      const l2 = await miniLogin(ctx, 'grace-m2@example.com');
      const web = await webLogin(ctx, 'grace-m2@example.com');
      const t1 = l1.body.data.refreshToken;
      ctx.clock.freeze();
      const r2 = await miniRefresh(ctx, t1);
      expect(r2.status).toBe(200);

      ctx.clock.advance(10_001);
      const replay = await miniRefresh(ctx, t1);
      expect(replay.status).toBe(401);
      expect(replay.body.error.code).toBe('INVALID_REFRESH_TOKEN');
      for (const tok of [l2.body.data.accessToken, r2.body.data.accessToken, web.accessToken]) {
        expect((await me(tok)).status).toBe(401);
      }
      expect((await miniRefresh(ctx, r2.body.data.refreshToken)).status).toBe(401);
      expect((await miniRefresh(ctx, l2.body.data.refreshToken)).status).toBe(401);
      expect((await webRefresh(ctx, web.refreshCookie)).status).toBe(401);
    });

    it('只对 rotated 给宽限：登出 / 改密吊销的 token 立刻重提不会得到 409（改密旧会话）', async () => {
      await makeUser(ctx, { email: 'grace-x@example.com' });
      const a = await webLogin(ctx, 'grace-x@example.com');
      const b = await webLogin(ctx, 'grace-x@example.com');
      expect((await webLogout(ctx, a.refreshCookie)).status).toBe(204);
      const afterLogout = await webRefresh(ctx, a.refreshCookie);
      expect(afterLogout.status).toBe(401);
      expect(afterLogout.body.error.code).toBe('INVALID_REFRESH_TOKEN');
      // b 改密后，a/b 以外的其它会话（此处用第三个会话）被 password 吊销，立刻重提 → 401 而非 409
      const c = await webLogin(ctx, 'grace-x@example.com');
      const chg = await ctx.http().post('/api/v1/auth/change-password').set(bearer(b.accessToken))
        .set('Origin', ORIGIN).send({ oldPassword: STRONG, newPassword: 'NewPassw0rd9' });
      expect(chg.status).toBe(200);
      const stale = await webRefresh(ctx, c.refreshCookie);
      expect(stale.status).toBe(401);
      expect(stale.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    });

    it('宽限秒数与注册限流阈值可配置（REFRESH_GRACE_SECONDS 默认 10，REGISTER_MAX_PER_HOUR 默认 20）', async () => {
      const { loadConfig } = await import('../src/config/app-config');
      const cfg = loadConfig({ ...process.env, REFRESH_GRACE_SECONDS: '0' });
      expect(cfg.refreshGraceSeconds).toBe(0);
      expect(loadConfig(process.env).refreshGraceSeconds).toBe(10);
      expect(loadConfig(process.env).registerMaxPerHour).toBe(20);
    });
  });

  // ---------------------------------------------------------------- refresh
  describe('POST /auth/refresh（Web 模式）', () => {
    it('成功：旋转（新 Cookie ≠ 旧 Cookie），响应含 user / accessToken，不含 refreshToken', async () => {
      await makeUser(ctx, { email: 'r@example.com', displayName: '刷新者' });
      const l = await webLogin(ctx, 'r@example.com');
      const res = await webRefresh(ctx, l.refreshCookie);
      expect(res.status).toBe(200);
      expect(res.body.data.user.email).toBe('r@example.com');
      expect(res.body.data.accessToken).toEqual(expect.any(String));
      expect(res.body.data.refreshToken).toBeUndefined();
      const next = getRefreshCookie(res);
      expect(next).toEqual(expect.any(String));
      expect(next).not.toBe(l.refreshCookie);
      // 新 access 可用
      expect((await ctx.http().get('/api/v1/users/me').set(bearer(res.body.data.accessToken))).status).toBe(200);
    });

    it('CSRF：缺 X-Requested-With → 403 CSRF_REJECTED，且不消耗 token', async () => {
      await makeUser(ctx, { email: 'c@example.com' });
      const l = await webLogin(ctx, 'c@example.com');
      const res = await ctx.http().post('/api/v1/auth/refresh').set('Origin', ORIGIN)
        .set('Cookie', `refresh_token=${l.refreshCookie}`).send({});
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('CSRF_REJECTED');
      expect((await webRefresh(ctx, l.refreshCookie)).status).toBe(200); // token 仍然有效
    });

    it('CSRF：X-Requested-With 值不对 → 403', async () => {
      await makeUser(ctx, { email: 'c2@example.com' });
      const l = await webLogin(ctx, 'c2@example.com');
      const res = await ctx.http().post('/api/v1/auth/refresh').set('Origin', ORIGIN)
        .set('X-Requested-With', 'XMLHttpRequest-not').set('Cookie', `refresh_token=${l.refreshCookie}`).send({});
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('CSRF_REJECTED');
    });

    it('CSRF：Origin 不在白名单 / 缺失 / null → 403 CSRF_REJECTED', async () => {
      await makeUser(ctx, { email: 'c3@example.com' });
      const l = await webLogin(ctx, 'c3@example.com');
      const cookie = `refresh_token=${l.refreshCookie}`;
      for (const origin of ['https://evil.example.org', 'null', 'https://qa.example.com.evil.org']) {
        const res = await ctx.http().post('/api/v1/auth/refresh').set('Origin', origin)
          .set('X-Requested-With', 'fetch').set('Cookie', cookie).send({});
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe('CSRF_REJECTED');
      }
      const noOrigin = await ctx.http().post('/api/v1/auth/refresh')
        .set('X-Requested-With', 'fetch').set('Cookie', cookie).send({});
      expect(noOrigin.status).toBe(403);
      expect(noOrigin.body.error.code).toBe('CSRF_REJECTED');
    });

    it('Origin 缺失时回退 Referer（白名单内放行，不在白名单拒绝）', async () => {
      await makeUser(ctx, { email: 'c4@example.com' });
      const l = await webLogin(ctx, 'c4@example.com');
      const bad = await ctx.http().post('/api/v1/auth/refresh').set('Referer', 'https://evil.example.org/page')
        .set('X-Requested-With', 'fetch').set('Cookie', `refresh_token=${l.refreshCookie}`).send({});
      expect(bad.status).toBe(403);
      const ok = await ctx.http().post('/api/v1/auth/refresh').set('Referer', `${ORIGIN}/some/page`)
        .set('X-Requested-With', 'fetch').set('Cookie', `refresh_token=${l.refreshCookie}`).send({});
      expect(ok.status).toBe(200);
    });

    it('无 Cookie / 乱写 Cookie → 401 INVALID_REFRESH_TOKEN，并清掉失效 Cookie', async () => {
      const none = await webRefresh(ctx, null);
      expect(none.status).toBe(401);
      expect(none.body.error.code).toBe('INVALID_REFRESH_TOKEN');
      const junk = await webRefresh(ctx, 'totally-made-up');
      expect(junk.status).toBe(401);
      expect(junk.body.error.code).toBe('INVALID_REFRESH_TOKEN');
      const cleared = (junk.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('refresh_token='))!;
      expect(cleared).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/);
    });

    it('复用检测：旧 token 被再次使用 → 401，并且该用户全部会话（含新 token、其它设备）被吊销', async () => {
      await makeUser(ctx, { email: 'reuse@example.com' });
      const web = await webLogin(ctx, 'reuse@example.com');
      const miniRes = await miniLogin(ctx, 'reuse@example.com');
      const t1 = web.refreshCookie;
      const r2 = await webRefresh(ctx, t1);
      expect(r2.status).toBe(200);
      const t2 = getRefreshCookie(r2);

      await backdateRotated(11); // 超过 10 秒宽限
      const replay = await webRefresh(ctx, t1); // 攻击者重放已被轮换的 t1
      expect(replay.status).toBe(401);
      expect(replay.body.error.code).toBe('INVALID_REFRESH_TOKEN');

      expect((await webRefresh(ctx, t2)).status).toBe(401); // 合法持有者的新 token 也被一并吊销
      expect((await miniRefresh(ctx, miniRes.body.data.refreshToken)).status).toBe(401); // 其它设备同样
    });

    it('并发使用同一个 refresh token：只有一个成功', async () => {
      await makeUser(ctx, { email: 'race@example.com' });
      const l = await webLogin(ctx, 'race@example.com');
      const results = await Promise.all([webRefresh(ctx, l.refreshCookie), webRefresh(ctx, l.refreshCookie)]);
      const statuses = results.map((r) => r.status).sort();
      expect(statuses.filter((s) => s === 200).length).toBeLessThanOrEqual(1);
      // 另一个落在 10 秒宽限内：409 REFRESH_SUPERSEDED（不吊销会话），或顺序到达时也是 409
      expect(results.some((r) => r.status === 409 && r.body.error.code === 'REFRESH_SUPERSEDED')).toBe(true);
    });

    it('过期的 refresh → 401', async () => {
      const u = await makeUser(ctx, { email: 'exp@example.com' });
      const l = await webLogin(ctx, 'exp@example.com');
      await ctx.prisma.refreshToken.updateMany({ where: { userId: u.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      const res = await webRefresh(ctx, l.refreshCookie);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    });

    it('账号被注销后 refresh → 401', async () => {
      const u = await makeUser(ctx, { email: 'del@example.com' });
      const l = await webLogin(ctx, 'del@example.com');
      await ctx.prisma.user.update({ where: { id: u.id }, data: { deletedAt: new Date() } });
      expect((await webRefresh(ctx, l.refreshCookie)).status).toBe(401);
    });
  });

  describe('小程序模式与 Cookie 模式不可混用', () => {
    it('小程序：登录无 Cookie；refresh 走请求体，旋转并返回新 refreshToken，旧的失效（复用检测）', async () => {
      await makeUser(ctx, { email: 'mp@example.com' });
      const login = await miniLogin(ctx, 'mp@example.com');
      expect(login.status).toBe(200);
      expect(login.headers['set-cookie']).toBeUndefined();
      const t1 = login.body.data.refreshToken;
      expect(t1).toEqual(expect.any(String));

      const r = await miniRefresh(ctx, t1);
      expect(r.status).toBe(200);
      expect(r.headers['set-cookie']).toBeUndefined();
      expect(r.body.data.user.email).toBe('mp@example.com');
      const t2 = r.body.data.refreshToken;
      expect(t2).toEqual(expect.any(String));
      expect(t2).not.toBe(t1);

      expect((await miniRefresh(ctx, t1)).status).toBe(409); // 10 秒宽限内：REFRESH_SUPERSEDED
      await backdateRotated(11);
      expect((await miniRefresh(ctx, t1)).status).toBe(401);
      expect((await miniRefresh(ctx, t2)).status).toBe(401); // 复用检测连带吊销
    });

    it('小程序 token 通过 Cookie 走 Web 模式 → 401，且该 token 未被消耗，仍可在小程序模式使用', async () => {
      await makeUser(ctx, { email: 'mix1@example.com' });
      const login = await miniLogin(ctx, 'mix1@example.com');
      const t = login.body.data.refreshToken;
      const viaCookie = await webRefresh(ctx, t);
      expect(viaCookie.status).toBe(401);
      expect(viaCookie.body.error.code).toBe('INVALID_REFRESH_TOKEN');
      expect((await miniRefresh(ctx, t)).status).toBe(200);
    });

    it('Web 会话 token 放进请求体走小程序模式 → 401，且未被消耗，仍可用 Cookie 刷新', async () => {
      await makeUser(ctx, { email: 'mix2@example.com' });
      const l = await webLogin(ctx, 'mix2@example.com');
      const viaBody = await miniRefresh(ctx, l.refreshCookie!);
      expect(viaBody.status).toBe(401);
      expect(viaBody.body.error.code).toBe('INVALID_REFRESH_TOKEN');
      expect((await webRefresh(ctx, l.refreshCookie)).status).toBe(200);
    });

    it('Web 模式请求体里多带 refreshToken → 拒绝 401；小程序模式只带 Cookie 不带请求体 → 401', async () => {
      await makeUser(ctx, { email: 'mix3@example.com' });
      const l = await webLogin(ctx, 'mix3@example.com');
      const withBody = await webRefresh(ctx, l.refreshCookie, { body: { refreshToken: l.refreshCookie } });
      expect(withBody.status).toBe(401);
      expect(withBody.body.error.code).toBe('INVALID_REFRESH_TOKEN');

      const cookieOnly = await ctx.http().post('/api/v1/auth/refresh').set('X-Client-Type', 'miniprogram')
        .set('Cookie', `refresh_token=${l.refreshCookie}`).send({});
      expect(cookieOnly.status).toBe(401);
      expect(cookieOnly.body.error.code).toBe('INVALID_REFRESH_TOKEN');
      expect((await webRefresh(ctx, l.refreshCookie)).status).toBe(200); // 仍然有效
    });

    it('小程序 refresh 缺少请求体 token → 401', async () => {
      const res = await miniRefresh(ctx, undefined);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    });
  });

  // ---------------------------------------------------------------- logout
  describe('POST /auth/logout', () => {
    it('Web：204，清 Cookie（Max-Age=0，Path 一致），只结束当前这一端', async () => {
      await makeUser(ctx, { email: 'lo@example.com' });
      const a = await webLogin(ctx, 'lo@example.com');
      const b = await webLogin(ctx, 'lo@example.com');
      const out = await webLogout(ctx, a.refreshCookie);
      expect(out.status).toBe(204);
      expect(out.text).toBe('');
      const sc = (out.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('refresh_token='))!;
      expect(sc).toMatch(/Max-Age=0/);
      expect(sc).toMatch(/Path=\/api\/v1\/auth/);

      expect((await webRefresh(ctx, a.refreshCookie)).status).toBe(401);
      expect((await webRefresh(ctx, b.refreshCookie)).status).toBe(200); // 另一端不受影响
    });

    it('登出是幂等的：已登出 / 无 Cookie 再登出仍 204；登出后重放旧 token 只是失效（不株连其它会话）', async () => {
      await makeUser(ctx, { email: 'lo2@example.com' });
      const a = await webLogin(ctx, 'lo2@example.com');
      const b = await webLogin(ctx, 'lo2@example.com');
      expect((await webLogout(ctx, a.refreshCookie)).status).toBe(204);
      expect((await webLogout(ctx, a.refreshCookie)).status).toBe(204);
      expect((await webLogout(ctx, null)).status).toBe(204);
      expect((await webRefresh(ctx, a.refreshCookie)).status).toBe(401);
      expect((await webRefresh(ctx, b.refreshCookie)).status).toBe(200);
    });

    it('Web 登出缺 X-Requested-With 或 Origin 非法 → 403 CSRF_REJECTED，会话不受影响', async () => {
      await makeUser(ctx, { email: 'lo3@example.com' });
      const l = await webLogin(ctx, 'lo3@example.com');
      const noHdr = await ctx.http().post('/api/v1/auth/logout').set('Origin', ORIGIN)
        .set('Cookie', `refresh_token=${l.refreshCookie}`).send({});
      expect(noHdr.status).toBe(403);
      expect(noHdr.body.error.code).toBe('CSRF_REJECTED');
      const badOrigin = await ctx.http().post('/api/v1/auth/logout').set('Origin', 'https://evil.example.org')
        .set('X-Requested-With', 'fetch').set('Cookie', `refresh_token=${l.refreshCookie}`).send({});
      expect(badOrigin.status).toBe(403);
      expect((await webRefresh(ctx, l.refreshCookie)).status).toBe(200);
    });

    it('小程序：请求体带 refreshToken 登出 → 204，之后 refresh 失效', async () => {
      await makeUser(ctx, { email: 'lo4@example.com' });
      const l = await miniLogin(ctx, 'lo4@example.com');
      const t = l.body.data.refreshToken;
      const out = await ctx.http().post('/api/v1/auth/logout').set('X-Client-Type', 'miniprogram').send({ refreshToken: t });
      expect(out.status).toBe(204);
      expect((await miniRefresh(ctx, t)).status).toBe(401);
    });

    it('跨模式登出无效：用 Web token 走小程序登出不会吊销它', async () => {
      await makeUser(ctx, { email: 'lo5@example.com' });
      const l = await webLogin(ctx, 'lo5@example.com');
      await ctx.http().post('/api/v1/auth/logout').set('X-Client-Type', 'miniprogram').send({ refreshToken: l.refreshCookie });
      expect((await webRefresh(ctx, l.refreshCookie)).status).toBe(200);
    });
  });

  // ---------------------------------------------------------------- 改密
  describe('POST /auth/change-password', () => {
    const change = (token: string, body: object, headers: Record<string, string> = {}) => {
      let r = ctx.http().post('/api/v1/auth/change-password').set(bearer(token));
      for (const [k, v] of Object.entries(headers)) r = r.set(k, v);
      return r.send(body);
    };

    it('成功：新密码可登录、旧密码不可；其它会话（Web/小程序）refresh 与 access 全部失效，当前会话继续可用', async () => {
      const u = await makeUser(ctx, { email: 'cp@example.com' });
      const a = await webLogin(ctx, u.email); // 发起改密的会话
      const b = await webLogin(ctx, u.email); // 另一台 Web
      const m = await miniLogin(ctx, u.email); // 小程序

      const res = await change(a.accessToken, { oldPassword: STRONG, newPassword: 'NewPassw0rd9' });
      expect(res.status).toBe(200);
      expect(res.body.data.user.mustChangePassword).toBe(false);
      expect(res.body.data.accessToken).toEqual(expect.any(String));
      expect(res.body.data.refreshToken).toBeUndefined();
      const aNew = getRefreshCookie(res)!;
      expect(aNew).toEqual(expect.any(String));

      // 其它会话：refresh 失效 + 旧 access 失效
      expect((await webRefresh(ctx, b.refreshCookie)).status).toBe(401);
      expect((await miniRefresh(ctx, m.body.data.refreshToken)).status).toBe(401);
      expect((await ctx.http().get('/api/v1/users/me').set(bearer(b.accessToken))).status).toBe(401);
      expect((await ctx.http().get('/api/v1/users/me').set(bearer(m.body.data.accessToken))).status).toBe(401);

      // 当前会话：新 access、新 refresh 可用；改密前的旧 refresh 作废
      expect((await ctx.http().get('/api/v1/users/me').set(bearer(res.body.data.accessToken))).status).toBe(200);
      // 旧的：旋转后 10 秒内 → 409 且不吊销当前会话；超过宽限才是复用检测（连带清会话）
      expect((await webRefresh(ctx, a.refreshCookie)).status).toBe(409);
      await backdateRotated(11);
      expect((await webRefresh(ctx, a.refreshCookie)).status).toBe(401);
    });

    it('当前会话的新 refresh 在改密后可继续刷新', async () => {
      const u = await makeUser(ctx, { email: 'cp2@example.com' });
      const a = await webLogin(ctx, u.email);
      const res = await change(a.accessToken, { oldPassword: STRONG, newPassword: 'NewPassw0rd9' });
      const r = await webRefresh(ctx, getRefreshCookie(res));
      expect(r.status).toBe(200);
    });

    it('改密后旧密码登录失败、新密码登录成功', async () => {
      const u = await makeUser(ctx, { email: 'cp3@example.com' });
      const a = await webLogin(ctx, u.email);
      await change(a.accessToken, { oldPassword: STRONG, newPassword: 'NewPassw0rd9' });
      expect((await webLogin(ctx, u.email, STRONG)).status).toBe(401);
      expect((await webLogin(ctx, u.email, 'NewPassw0rd9')).status).toBe(200);
    });

    it('小程序会话改密：响应体带新 refreshToken（可用），不设 Cookie，其它端失效', async () => {
      const u = await makeUser(ctx, { email: 'cp4@example.com' });
      const m = await miniLogin(ctx, u.email);
      const w = await webLogin(ctx, u.email);
      const res = await change(m.body.data.accessToken, { oldPassword: STRONG, newPassword: 'NewPassw0rd9' },
        { 'X-Client-Type': 'miniprogram' });
      expect(res.status).toBe(200);
      expect(res.headers['set-cookie']).toBeUndefined();
      const newT = res.body.data.refreshToken;
      expect(newT).toEqual(expect.any(String));
      expect((await miniRefresh(ctx, newT)).status).toBe(200);
      expect((await webRefresh(ctx, w.refreshCookie)).status).toBe(401);
    });

    it('原密码错误 → 400 VALIDATION_ERROR（details.field=oldPassword），密码不变', async () => {
      const u = await makeUser(ctx, { email: 'cp5@example.com' });
      const a = await webLogin(ctx, u.email);
      const res = await change(a.accessToken, { oldPassword: 'WrongPass123', newPassword: 'NewPassw0rd9' });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details[0].field).toBe('oldPassword');
      expect((await webLogin(ctx, u.email, STRONG)).status).toBe(200);
    });

    it('新密码不合规 / 与原密码相同 → 400', async () => {
      const u = await makeUser(ctx, { email: 'cp6@example.com' });
      const a = await webLogin(ctx, u.email);
      for (const np of ['short1', 'onlyletters', '123456789', STRONG]) {
        const res = await change(a.accessToken, { oldPassword: STRONG, newPassword: np });
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }
    });

    it('反复猜原密码 5 次后 429（防止拿到 access 后暴力破解）', async () => {
      const u = await makeUser(ctx, { email: 'cp7@example.com' });
      const a = await webLogin(ctx, u.email);
      for (let i = 0; i < 5; i++) {
        expect((await change(a.accessToken, { oldPassword: `Wrong${i}pass1`, newPassword: 'NewPassw0rd9' })).status).toBe(400);
      }
      const res = await change(a.accessToken, { oldPassword: STRONG, newPassword: 'NewPassw0rd9' });
      expect(res.status).toBe(429);
      expect(res.body.error.code).toBe('RATE_LIMITED');
    });

    it('未登录 → 401', async () => {
      const res = await ctx.http().post('/api/v1/auth/change-password').send({ oldPassword: STRONG, newPassword: 'NewPassw0rd9' });
      expect(res.status).toBe(401);
    });
  });

  // ---------------------------------------------------------------- 强制改密
  describe('mustChangePassword 强制改密拦截', () => {
    it('登录成功但标记 mustChangePassword=true；只放行 change-password / logout / users/me，其余（含 refresh）403 PASSWORD_CHANGE_REQUIRED', async () => {
      await makeUser(ctx, { email: 'teacher1@example.com', role: 'teacher', mustChangePassword: true });
      const l = await webLogin(ctx, 'teacher1@example.com');
      expect(l.status).toBe(200);
      expect(l.body.data.user.mustChangePassword).toBe(true);

      // 放行：users/me
      const me = await ctx.http().get('/api/v1/users/me').set(bearer(l.accessToken));
      expect(me.status).toBe(200);
      expect(me.body.data.mustChangePassword).toBe(true);

      // 拦截：业务接口
      const biz = await ctx.http().get('/api/v1/admin/users').set(bearer(l.accessToken));
      expect(biz.status).toBe(403);
      expect(biz.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
      const patch = await ctx.http().get('/api/v1/admin/users?role=student').set(bearer(l.accessToken));
      expect(patch.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

      // 拦截：refresh（含 Web 与小程序）
      const rf = await webRefresh(ctx, l.refreshCookie);
      expect(rf.status).toBe(403);
      expect(rf.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
      const m = await miniLogin(ctx, 'teacher1@example.com');
      const rf2 = await miniRefresh(ctx, m.body.data.refreshToken);
      expect(rf2.status).toBe(403);
      expect(rf2.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
    });

    it('被 403 拒绝的 refresh 不旋转：改密完成后原 refresh 仍随会话有效（改密会把它轮换）', async () => {
      await makeUser(ctx, { email: 'teacher2@example.com', role: 'teacher', mustChangePassword: true });
      const l = await webLogin(ctx, 'teacher2@example.com');
      await webRefresh(ctx, l.refreshCookie); // 403
      const row = await ctx.prisma.refreshToken.findMany({ where: { user: { email: 'teacher2@example.com' } } });
      expect(row.every((r) => r.revokedAt === null)).toBe(true);
    });

    it('强制改密期间可登出（204）；可改密，改密后恢复正常，且 refresh 可用', async () => {
      await makeUser(ctx, { email: 'teacher3@example.com', role: 'teacher', mustChangePassword: true, password: 'Temp0rary99' });
      const l = await webLogin(ctx, 'teacher3@example.com', 'Temp0rary99');
      const res = await ctx.http().post('/api/v1/auth/change-password').set(bearer(l.accessToken))
        .send({ oldPassword: 'Temp0rary99', newPassword: 'MyNewPassw0rd' });
      expect(res.status).toBe(200);
      expect(res.body.data.user.mustChangePassword).toBe(false);
      const biz = await ctx.http().get('/api/v1/users/me').set(bearer(res.body.data.accessToken));
      expect(biz.body.data.mustChangePassword).toBe(false);
      expect((await webRefresh(ctx, getRefreshCookie(res))).status).toBe(200);

      await makeUser(ctx, { email: 'teacher4@example.com', role: 'teacher', mustChangePassword: true });
      const l4 = await webLogin(ctx, 'teacher4@example.com');
      expect((await webLogout(ctx, l4.refreshCookie)).status).toBe(204);
    });
  });

  describe('预留接口', () => {
    it('POST /auth/wechat → 501 NOT_IMPLEMENTED', async () => {
      const res = await ctx.http().post('/api/v1/auth/wechat').send({});
      expect(res.status).toBe(501);
      expect(res.body.error.code).toBe('NOT_IMPLEMENTED');
    });
  });
});
