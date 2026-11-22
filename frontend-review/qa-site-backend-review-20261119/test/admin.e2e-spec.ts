import {
  STRONG, TestCtx, adminToken, bearer, createTestApp, getRefreshCookie, makeUser, miniLogin, miniRefresh,
  nextIp, resetDb, webLogin, webRefresh,
} from './helpers';

describe('管理员账号接口（admin）', () => {
  let ctx: TestCtx;
  beforeAll(async () => { ctx = await createTestApp(); });
  afterAll(async () => { await ctx.app.close(); });
  beforeEach(async () => { await resetDb(ctx); });

  describe('权限边界', () => {
    it('未登录 → 401；学生 / 老师访问后台 → 404（不暴露入口）', async () => {
      expect((await ctx.http().get('/api/v1/admin/users')).status).toBe(401);
      expect((await ctx.http().post('/api/v1/admin/teachers').send({})).status).toBe(401);
      expect((await ctx.http().post('/api/v1/admin/users/x/reset-password').send({})).status).toBe(401);

      await makeUser(ctx, { email: 's@example.com' });
      await makeUser(ctx, { email: 't@example.com', role: 'teacher' });
      for (const email of ['s@example.com', 't@example.com']) {
        const tk = (await webLogin(ctx, email)).accessToken;
        for (const [method, path] of [
          ['get', '/api/v1/admin/users'], ['post', '/api/v1/admin/teachers'],
          ['post', '/api/v1/admin/admins'], ['post', '/api/v1/admin/users/00000000-0000-0000-0000-000000000000/reset-password'],
        ] as const) {
          const res = await (ctx.http() as any)[method](path).set(bearer(tk)).send({});
          expect(res.status).toBe(404);
          expect(res.body.error.code).toBe('NOT_FOUND');
        }
      }
    });
  });

  describe('POST /admin/teachers', () => {
    it('成功：201，返回 user 与一次性临时密码；老师需强制改密；临时密码可登录且符合密码规则', async () => {
      const tk = await adminToken(ctx);
      const res = await ctx.http().post('/api/v1/admin/teachers').set(bearer(tk))
        .send({ email: ' New.Teacher@Example.com ', displayName: '王老师' });
      expect(res.status).toBe(201);
      const { user, temporaryPassword } = res.body.data;
      expect(user).toMatchObject({ email: 'new.teacher@example.com', displayName: '王老师', role: 'teacher', mustChangePassword: true });
      expect(temporaryPassword).toMatch(/^(?=.*[A-Za-z])(?=.*\d).{8,64}$/);

      const login = await webLogin(ctx, 'new.teacher@example.com', temporaryPassword);
      expect(login.status).toBe(200);
      expect(login.body.data.user.mustChangePassword).toBe(true);

      // 库里只有 argon2id 哈希，没有明文
      const row = await ctx.prisma.user.findFirst({ where: { email: 'new.teacher@example.com' } });
      expect(row!.passwordHash.startsWith('$argon2id$')).toBe(true);
      expect(row!.passwordHash).not.toContain(temporaryPassword);
    });

    it('每次生成的临时密码不同', async () => {
      const tk = await adminToken(ctx);
      const a = await ctx.http().post('/api/v1/admin/teachers').set(bearer(tk)).send({ email: 'a1@example.com', displayName: '老师甲' });
      const b = await ctx.http().post('/api/v1/admin/teachers').set(bearer(tk)).send({ email: 'a2@example.com', displayName: '老师乙' });
      expect(a.body.data.temporaryPassword).not.toBe(b.body.data.temporaryPassword);
    });

    it('邮箱重复 → 409 EMAIL_TAKEN；参数不合法 → 400 VALIDATION_ERROR', async () => {
      const tk = await adminToken(ctx);
      await makeUser(ctx, { email: 'taken@example.com' });
      const dup = await ctx.http().post('/api/v1/admin/teachers').set(bearer(tk)).send({ email: 'TAKEN@example.com', displayName: '老师丙' });
      expect(dup.status).toBe(409);
      expect(dup.body.error.code).toBe('EMAIL_TAKEN');
      const bad = await ctx.http().post('/api/v1/admin/teachers').set(bearer(tk)).send({ email: 'nope', displayName: '老' });
      expect(bad.status).toBe(400);
      expect(bad.body.error.details.map((d: any) => d.field).sort()).toEqual(['displayName', 'email']);
    });
  });

  describe('POST /admin/admins', () => {
    it('管理员可新建后续管理员，临时密码一次性返回，需强制改密', async () => {
      const tk = await adminToken(ctx);
      const res = await ctx.http().post('/api/v1/admin/admins').set(bearer(tk)).send({ email: 'admin2@example.com', displayName: '管理员二' });
      expect(res.status).toBe(201);
      expect(res.body.data.user).toMatchObject({ role: 'admin', mustChangePassword: true });
      expect(res.body.data.temporaryPassword).toEqual(expect.any(String));
    });
  });

  describe('GET /admin/users', () => {
    it('分页、meta、按 role / q 过滤；含 lastLoginAt；不含密码相关字段；不含已注销用户', async () => {
      const tk = await adminToken(ctx);
      for (let i = 0; i < 25; i++) await makeUser(ctx, { email: `stu${String(i).padStart(2, '0')}@example.com`, displayName: `学生${i}` });
      await makeUser(ctx, { email: 'teach@example.com', role: 'teacher', displayName: '张老师' });
      const gone = await makeUser(ctx, { email: 'gone@example.com' });
      await ctx.prisma.user.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });

      const p1 = await ctx.http().get('/api/v1/admin/users').set(bearer(tk));
      expect(p1.status).toBe(200);
      expect(p1.body.meta).toEqual({ page: 1, pageSize: 20, total: 27 }); // 1 管理员 + 25 学生 + 1 老师
      expect(p1.body.data).toHaveLength(20);
      expect(Object.keys(p1.body.data[0]).sort()).toEqual(
        ['createdAt', 'displayName', 'email', 'id', 'lastLoginAt', 'mustChangePassword', 'role'].sort());

      const p2 = await ctx.http().get('/api/v1/admin/users?page=2').set(bearer(tk));
      expect(p2.body.data).toHaveLength(7);

      const onlyT = await ctx.http().get('/api/v1/admin/users?role=teacher').set(bearer(tk));
      expect(onlyT.body.meta.total).toBe(1);
      expect(onlyT.body.data[0].email).toBe('teach@example.com');

      const byQ = await ctx.http().get('/api/v1/admin/users?q=STU07').set(bearer(tk));
      expect(byQ.body.data.map((u: any) => u.email)).toEqual(['stu07@example.com']);
      const byName = await ctx.http().get(`/api/v1/admin/users?q=${encodeURIComponent('张')}`).set(bearer(tk));
      expect(byName.body.data).toHaveLength(1);

      const small = await ctx.http().get('/api/v1/admin/users?pageSize=5&page=2').set(bearer(tk));
      expect(small.body.meta).toMatchObject({ page: 2, pageSize: 5 });
      expect(small.body.data).toHaveLength(5);
    });

    it('非法参数 → 400（pageSize>50、role 不合法、page<1）', async () => {
      const tk = await adminToken(ctx);
      for (const q of ['pageSize=51', 'role=boss', 'page=0', 'page=abc']) {
        const r = await ctx.http().get(`/api/v1/admin/users?${q}`).set(bearer(tk));
        expect(r.status).toBe(400);
        expect(r.body.error.code).toBe('VALIDATION_ERROR');
      }
    });

    it('lastLoginAt 反映登录时间', async () => {
      const tk = await adminToken(ctx);
      await makeUser(ctx, { email: 'seen@example.com' });
      await webLogin(ctx, 'seen@example.com');
      const r = await ctx.http().get('/api/v1/admin/users?q=seen@').set(bearer(tk));
      expect(r.body.data[0].lastLoginAt).toEqual(expect.any(String));
    });
  });

  describe('POST /admin/users/:id/reset-password', () => {
    it('临时密码只在响应中出现一次；作废该账号全部会话（Web/小程序 refresh、旧 access）；旧密码失效；强制改密', async () => {
      const tk = await adminToken(ctx);
      const u = await makeUser(ctx, { email: 'forgot@example.com', displayName: '忘记密码的人' });
      const web = await webLogin(ctx, u.email);
      const web2 = await webLogin(ctx, u.email);
      const mini = await miniLogin(ctx, u.email);

      const res = await ctx.http().post(`/api/v1/admin/users/${u.id}/reset-password`).set(bearer(tk)).send({});
      expect(res.status).toBe(200);
      const tmp = res.body.data.temporaryPassword;
      expect(tmp).toMatch(/^(?=.*[A-Za-z])(?=.*\d).{8,64}$/);
      expect(res.body.data.user).toMatchObject({ id: u.id, mustChangePassword: true });

      // 全部会话失效
      expect((await webRefresh(ctx, web.refreshCookie)).status).toBe(401);
      expect((await webRefresh(ctx, web2.refreshCookie)).status).toBe(401);
      expect((await miniRefresh(ctx, mini.body.data.refreshToken)).status).toBe(401);
      expect((await ctx.http().get('/api/v1/users/me').set(bearer(web.accessToken))).status).toBe(401);
      expect((await ctx.http().get('/api/v1/users/me').set(bearer(mini.body.data.accessToken))).status).toBe(401);
      const active = await ctx.prisma.refreshToken.count({ where: { userId: u.id, revokedAt: null } });
      expect(active).toBe(0);

      // 旧密码失效，临时密码可登录且被强制改密拦截
      expect((await webLogin(ctx, u.email, STRONG)).status).toBe(401);
      const l = await webLogin(ctx, u.email, tmp);
      expect(l.status).toBe(200);
      expect(l.body.data.user.mustChangePassword).toBe(true);
      const blocked = await webRefresh(ctx, l.refreshCookie);
      expect(blocked.status).toBe(403);
      expect(blocked.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
      const change = await ctx.http().post('/api/v1/auth/change-password').set(bearer(l.accessToken))
        .send({ oldPassword: tmp, newPassword: 'FreshPassw0rd1' });
      expect(change.status).toBe(200);
      expect((await webRefresh(ctx, getRefreshCookie(change))).status).toBe(200);
    });

    it('同一用户再次重置得到新的临时密码，旧临时密码失效', async () => {
      const tk = await adminToken(ctx);
      const u = await makeUser(ctx, { email: 'again@example.com' });
      const a = await ctx.http().post(`/api/v1/admin/users/${u.id}/reset-password`).set(bearer(tk)).send({});
      const b = await ctx.http().post(`/api/v1/admin/users/${u.id}/reset-password`).set(bearer(tk)).send({});
      expect(a.body.data.temporaryPassword).not.toBe(b.body.data.temporaryPassword);
      expect((await webLogin(ctx, u.email, a.body.data.temporaryPassword)).status).toBe(401);
      expect((await webLogin(ctx, u.email, b.body.data.temporaryPassword)).status).toBe(200);
    });

    it('同时解除该账号的登录冷却', async () => {
      const tk = await adminToken(ctx);
      const u = await makeUser(ctx, { email: 'locked@example.com' });
      for (let i = 0; i < 5; i++) await webLogin(ctx, u.email, 'WrongPass123');
      expect((await webLogin(ctx, u.email, STRONG)).status).toBe(429);
      const r = await ctx.http().post(`/api/v1/admin/users/${u.id}/reset-password`).set(bearer(tk)).send({});
      expect((await webLogin(ctx, u.email, r.body.data.temporaryPassword)).status).toBe(200);
    });

    it('目标不存在 / id 格式不对 / 已注销 → 404', async () => {
      const tk = await adminToken(ctx);
      const gone = await makeUser(ctx, { email: 'gone2@example.com' });
      await ctx.prisma.user.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });
      for (const id of ['00000000-0000-0000-0000-000000000000', 'not-a-uuid', gone.id]) {
        const r = await ctx.http().post(`/api/v1/admin/users/${id}/reset-password`).set(bearer(tk)).send({});
        expect(r.status).toBe(404);
        expect(r.body.error.code).toBe('NOT_FOUND');
      }
    });

    it('响应不被缓存（Cache-Control: no-store）', async () => {
      const tk = await adminToken(ctx);
      const u = await makeUser(ctx, { email: 'nocache@example.com' });
      const r = await ctx.http().post(`/api/v1/admin/users/${u.id}/reset-password`).set(bearer(tk)).send({});
      expect(r.headers['cache-control']).toBe('no-store');
    });
  });
});
