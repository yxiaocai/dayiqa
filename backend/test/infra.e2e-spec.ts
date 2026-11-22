import { Logger } from '@nestjs/common';
import { spawnSync } from 'child_process';
import * as path from 'path';
import { SafeLogger } from '../src/common/logging/safe-logger';
import { redactText } from '../src/common/logging/redact';
import { TEST_DATABASE_URL } from './env';
import {
  ORIGIN, STRONG, TestCtx, adminToken, bearer, createTestApp, getRefreshCookie, makeUser, nextIp, resetDb, webLogin,
  webRefresh,
} from './helpers';

describe('基础设施：响应 / 异常 / CORS / 日志脱敏 / 数据库 / 种子', () => {
  let ctx: TestCtx;
  beforeAll(async () => { ctx = await createTestApp(); });
  afterAll(async () => { await ctx.app.close(); });
  beforeEach(async () => { await resetDb(ctx); });

  describe('统一响应与异常', () => {
    it('成功响应 { success, data }；未知路径 404 NOT_FOUND 同样的错误结构', async () => {
      await makeUser(ctx, { email: 'a@example.com' });
      const l = await webLogin(ctx, 'a@example.com');
      const ok = await ctx.http().get('/api/v1/users/me').set(bearer(l.accessToken));
      expect(Object.keys(ok.body).sort()).toEqual(['data', 'success']);
      const nf = await ctx.http().get('/api/v1/nope');
      expect(nf.status).toBe(404);
      expect(nf.body).toEqual({ success: false, error: { code: 'NOT_FOUND', message: '资源不存在', details: null } });
      // 没有 /api/v1 前缀的路径不存在
      expect((await ctx.http().post('/auth/login').send({})).status).toBe(404);
    });

    it('畸形 JSON → 400 VALIDATION_ERROR，不泄露解析器细节', async () => {
      const res = await ctx.http().post('/api/v1/auth/login').set('Content-Type', 'application/json').send('{"email": ');
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(JSON.stringify(res.body)).not.toMatch(/SyntaxError|Unexpected|JSON\.parse|at /);
    });

    it('请求体过大 → 413 PAYLOAD_TOO_LARGE', async () => {
      const res = await ctx.http().post('/api/v1/auth/login').set('Content-Type', 'application/json')
        .send(JSON.stringify({ email: 'a@b.com', password: 'x'.repeat(1_200_000) }));
      expect(res.status).toBe(413);
      expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    });

    it('未预期错误 → 500 INTERNAL_ERROR 固定文案，不泄露堆栈 / SQL / 内部信息', async () => {
      const spy = jest.spyOn(ctx.prisma.user, 'findFirst').mockRejectedValueOnce(
        new Error('Invalid `prisma.user.findFirst()`: SELECT "password_hash" FROM "users" WHERE email = \'a@example.com\' at /srv/app/src/x.ts:1:1'),
      );
      const res = await ctx.http().post('/api/v1/auth/login').set('X-Forwarded-For', nextIp())
        .send({ email: 'a@example.com', password: STRONG });
      spy.mockRestore();
      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: '服务器开小差了，请稍后再试', details: null },
      });
      expect(JSON.stringify(res.body)).not.toMatch(/SELECT|prisma|password_hash|\/srv|stack/i);
    });

    it('安全响应头：helmet、禁用 X-Powered-By、no-store', async () => {
      const res = await ctx.http().get('/api/v1/nope');
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['cache-control']).toBe('no-store');
    });
  });

  describe('CORS 白名单 + credentials', () => {
    it('白名单 Origin 的预检：回显该 Origin，Allow-Credentials=true，允许 Authorization / X-Requested-With / X-Client-Type', async () => {
      const res = await ctx.http().options('/api/v1/auth/refresh').set('Origin', ORIGIN)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'x-requested-with,content-type,authorization,x-client-type');
      expect(res.status).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe(ORIGIN);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
      const allow = String(res.headers['access-control-allow-headers']).toLowerCase();
      for (const h of ['authorization', 'content-type', 'x-requested-with', 'x-client-type']) expect(allow).toContain(h);
    });

    it('非白名单 Origin：不返回任何 CORS 允许头；永不使用 *', async () => {
      const res = await ctx.http().options('/api/v1/auth/refresh').set('Origin', 'https://evil.example.org')
        .set('Access-Control-Request-Method', 'POST');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
      const actual = await ctx.http().get('/api/v1/nope').set('Origin', 'https://evil.example.org');
      expect(actual.headers['access-control-allow-origin']).toBeUndefined();
      const good = await ctx.http().get('/api/v1/nope').set('Origin', ORIGIN);
      expect(good.headers['access-control-allow-origin']).toBe(ORIGIN);
    });
  });

  describe('日志脱敏', () => {
    it('redactText：密码 / token / JWT / 哈希 / 邮箱被打码', () => {
      const out = redactText(
        'body={"email":"alice@example.com","password":"Sup3rSecret","temporaryPassword":"Tmp12345abc"} ' +
        'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcdefghijk refresh_token=abc123def456 ' +
        '$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA',
      );
      expect(out).not.toMatch(/Sup3rSecret|Tmp12345abc|eyJhbGci|abc123def456|\$argon2id|alice@/);
      expect(out).toContain('a***@example.com');
    });

    it('完整走一遍注册 / 登录失败 / 刷新 / 改密 / 重置密码 / 500 错误，日志里没有密码、临时密码、token、完整邮箱', async () => {
      const lines: string[] = [];
      const outSpy = jest.spyOn(process.stdout, 'write').mockImplementation((c: any) => { lines.push(String(c)); return true; });
      const errSpy = jest.spyOn(process.stderr, 'write').mockImplementation((c: any) => { lines.push(String(c)); return true; });
      const logged = await createTestApp({ logger: new SafeLogger(['log', 'warn', 'error', 'debug', 'verbose']) });
      const secrets: string[] = [];
      try {
        await resetDb(logged);
        const pw = 'LogCheck-Pass123';
        const reg = await logged.http().post('/api/v1/auth/register').set('Origin', ORIGIN).set('X-Forwarded-For', nextIp())
          .send({ email: 'logcheck.user@example.com', password: pw, displayName: '日志检查' });
        secrets.push(pw, reg.body.data.accessToken, getRefreshCookie(reg)!);
        await logged.http().post('/api/v1/auth/login').set('Origin', ORIGIN).set('X-Forwarded-For', nextIp())
          .send({ email: 'logcheck.user@example.com', password: 'WrongPass-Logs9' });
        secrets.push('WrongPass-Logs9');
        const rf = await webRefresh(logged, getRefreshCookie(reg));
        secrets.push(rf.body.data.accessToken, getRefreshCookie(rf)!);
        // 超过 10 秒宽限后重放才是复用检测（宽限内是 409 REFRESH_SUPERSEDED）
        logged.clock.advance(11_000);
        await webRefresh(logged, getRefreshCookie(reg)); // 复用检测 → warn 日志
        const l = await webLogin(logged, 'logcheck.user@example.com', pw);
        const ch = await logged.http().post('/api/v1/auth/change-password').set(bearer(l.accessToken))
          .send({ oldPassword: pw, newPassword: 'ChangedPass-777' });
        secrets.push(l.accessToken, 'ChangedPass-777', ch.body.data.accessToken);
        const adm = await adminToken(logged, 'log.admin@example.com');
        const u = await logged.prisma.user.findFirstOrThrow({ where: { email: 'logcheck.user@example.com' } });
        const rs = await logged.http().post(`/api/v1/admin/users/${u.id}/reset-password`).set(bearer(adm)).send({});
        secrets.push(rs.body.data.temporaryPassword, adm);
        const tc = await logged.http().post('/api/v1/admin/teachers').set(bearer(adm))
          .send({ email: 'log.teacher@example.com', displayName: '日志老师' });
        secrets.push(tc.body.data.temporaryPassword);
        // 触发 500，异常对象里带 SQL / 密码字样
        const spy = jest.spyOn(logged.prisma.user, 'findFirst').mockRejectedValueOnce(
          new Error('db exploded password=Boom-Secret-999 for logcheck.user@example.com'));
        secrets.push('Boom-Secret-999');
        await logged.http().post('/api/v1/auth/login').set('X-Forwarded-For', nextIp())
          .send({ email: 'logcheck.user@example.com', password: pw });
        spy.mockRestore();
      } finally {
        await logged.app.close();
        Logger.overrideLogger(false); // 恢复全局静态 logger，避免影响其它用例
        outSpy.mockRestore();
        errSpy.mockRestore();
      }
      const all = lines.join('');
      expect(all.length).toBeGreaterThan(100); // 日志确实在输出
      expect(all).toContain('POST /api/v1/auth/login');
      for (const s of secrets) expect([s.slice(0, 8), all.includes(s)]).toEqual([s.slice(0, 8), false]);
      expect(all).not.toMatch(/logcheck\.user@example\.com|log\.teacher@example\.com|log\.admin@example\.com/);
      expect(all).not.toMatch(/\$argon2/);
      expect(all).toMatch(/复用/); // 复用检测告警在日志里，但没有 token 内容
    });
  });

  describe('数据库迁移（手写 SQL 与 Prisma 同一份迁移）', () => {
    it('部分唯一索引、CHECK、教师队列索引、pg_trgm GIN 索引、pg_trgm 扩展均存在', async () => {
      const idx: Array<{ indexname: string; indexdef: string }> = await ctx.prisma.$queryRawUnsafe(
        `SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public'`);
      const by = Object.fromEntries(idx.map((i) => [i.indexname, i.indexdef]));
      for (const name of [
        'uq_users_email_active', 'uq_courses_join_code_active', 'uq_course_members_course_user_active',
        'uq_classes_course_name_active', 'uq_tags_course_slug_active',
      ]) {
        expect(by[name]).toMatch(/UNIQUE/);
        expect(by[name]).toMatch(/WHERE \(?\(?deleted_at IS NULL/);
      }
      expect(by['uq_questions_accepted_answer_id']).toMatch(/UNIQUE.*WHERE \(accepted_answer_id IS NOT NULL\)/);
      expect(by['idx_questions_teacher_queue']).toMatch(/status = 'open'/);
      expect(by['idx_questions_title_trgm']).toMatch(/gin.*gin_trgm_ops/);
      expect(by['idx_questions_body_trgm']).toMatch(/gin.*gin_trgm_ops/);
      // Prisma 生成的全列唯一已被替换掉
      for (const gone of ['users_email_key', 'courses_join_code_key', 'course_members_course_id_user_id_key',
        'classes_course_id_name_key', 'tags_course_id_slug_key', 'questions_accepted_answer_id_key']) {
        expect(by[gone]).toBeUndefined();
      }
      const ext: Array<{ extname: string }> = await ctx.prisma.$queryRawUnsafe(`SELECT extname FROM pg_extension WHERE extname='pg_trgm'`);
      expect(ext).toHaveLength(1);
      const checks: Array<{ conname: string }> = await ctx.prisma.$queryRawUnsafe(
        `SELECT conname FROM pg_constraint WHERE contype='c' AND connamespace='public'::regnamespace`);
      expect(checks.map((c) => c.conname)).toEqual(expect.arrayContaining([
        'comments_target_xor', 'users_email_lowercase', 'courses_join_code_format', 'questions_counts_nonneg',
      ]));
    });

    it('部分唯一的行为：在籍邮箱不能重复；软删后邮箱可重新注册；邀请码格式 CHECK 生效', async () => {
      const a = await makeUser(ctx, { email: 'reuse@example.com' });
      await expect(makeUser(ctx, { email: 'reuse@example.com' })).rejects.toBeDefined();
      await ctx.prisma.user.update({ where: { id: a.id }, data: { deletedAt: new Date() } });
      await expect(makeUser(ctx, { email: 'reuse@example.com' })).resolves.toBeDefined(); // 软删后可重用
      const owner = await makeUser(ctx, { email: 'owner@example.com', role: 'teacher' });
      const base = { name: '课', joinCodeExpiresAt: new Date(), ownerId: owner.id, createdById: owner.id };
      await expect(ctx.prisma.course.create({ data: { ...base, joinCode: 'abcdefghjk' } })).rejects.toBeDefined(); // 小写
      await expect(ctx.prisma.course.create({ data: { ...base, joinCode: 'ABCDEFGH01' } })).rejects.toBeDefined(); // 含 0/1
      await expect(ctx.prisma.course.create({ data: { ...base, joinCode: 'ABCDEFGHJ' } })).rejects.toBeDefined(); // 9 位
      await expect(ctx.prisma.course.create({ data: { ...base, joinCode: 'ABCDEFGHJK' } })).resolves.toBeDefined();
      await expect(ctx.prisma.course.create({ data: { ...base, joinCode: 'ABCDEFGHJK' } })).rejects.toBeDefined(); // 在籍重复
    });

    it('邮箱必须为小写（CHECK）', async () => {
      await expect(
        ctx.prisma.$executeRawUnsafe(
          `INSERT INTO users (email, password_hash, display_name, updated_at) VALUES ('Upper@Example.com','x','名字',now())`),
      ).rejects.toBeDefined();
    });
  });

  describe('种子脚本 prisma/seed.ts', () => {
    const root = path.resolve(__dirname, '..');
    const run = (env: Record<string, string | undefined>) =>
      spawnSync(path.join(root, 'node_modules/.bin/ts-node'), ['prisma/seed.ts'], {
        cwd: root,
        env: { PATH: process.env.PATH, HOME: process.env.HOME, DATABASE_URL: TEST_DATABASE_URL, DOTENV_CONFIG_PATH: '/nonexistent/.env', ...env } as any,
        encoding: 'utf8',
      });

    it('从环境变量创建首位管理员（argon2id）；幂等；缺少 / 弱密码时拒绝；可用该账号登录', async () => {
      const bad1 = run({});
      expect(bad1.status).toBe(1);
      const bad2 = run({ ADMIN_EMAIL: 'seed.admin@example.com', ADMIN_PASSWORD: 'weak' });
      expect(bad2.status).toBe(1);
      expect(await ctx.prisma.user.count()).toBe(0);

      const env = { ADMIN_EMAIL: 'Seed.Admin@Example.com', ADMIN_PASSWORD: 'SeedAdmin-Pass42', ADMIN_DISPLAY_NAME: '种子管理员' };
      const first = run(env);
      expect(first.status).toBe(0);
      expect(first.stdout + first.stderr).not.toContain('SeedAdmin-Pass42');
      const u = await ctx.prisma.user.findFirstOrThrow({ where: { email: 'seed.admin@example.com' } });
      expect(u.role).toBe('admin');
      expect(u.displayName).toBe('种子管理员');
      expect(u.passwordHash.startsWith('$argon2id$')).toBe(true);

      const second = run({ ...env, ADMIN_PASSWORD: 'Different-Pass99' });
      expect(second.status).toBe(0);
      expect(await ctx.prisma.user.count()).toBe(1);
      const l = await webLogin(ctx, 'seed.admin@example.com', 'SeedAdmin-Pass42'); // 未被覆盖
      expect(l.status).toBe(200);
      expect(l.body.data.user.role).toBe('admin');
    }, 60000);
  });
});
