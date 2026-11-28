import { TestCtx, createTestApp, makeUser, nextIp, resetDb } from './helpers';
import { Api, INVITE_RE, Scene, addMember, insertCourse, randomCode, scene, seedReadyAttachment, tokenOf } from './course-helpers';

  // 规则第 15 条第 8 款：课程状态只允许 draft→active、active→archived、archived→active；其余 409 INVALID_STATE（同状态视为无迁移）
  const FROM_TO: Array<[string, string, boolean]> = [
    ['draft', 'active', true], ['active', 'archived', true], ['archived', 'active', true],
    ['active', 'draft', false], ['archived', 'draft', false], ['draft', 'archived', false],
    ['draft', 'draft', true], ['active', 'active', true], ['archived', 'archived', false],
  ];
describe('课程：创建 / 列表 / 详情 / 更新 / 删除 / 邀请码 / 加入 / 后台', () => {
  let ctx: TestCtx;
  let api: Api;
  beforeAll(async () => { ctx = await createTestApp(); api = new Api(ctx); });
  afterAll(async () => { await ctx.app.close(); });
  beforeEach(async () => { await resetDb(ctx); });

  const IMG_CASES: Array<[string, string]> = [
    ['外链图片', '介绍 ![x](https://evil.example/a.png)'],
    ['data: 图片', '![x](data:image/png;base64,AAAA)'],
    ['裸 HTML <img>', '<img src="https://evil.example/a.png">'],
  ];

  // ================================================================== POST /courses
  describe('POST /courses', () => {
    it('老师创建成功：201，draft，创建者为负责人并写入成员表，带邀请码（≥10 位、字符集、约 7 天）', async () => {
      const t = await makeUser(ctx, { email: 't@example.com', role: 'teacher', displayName: '王老师' });
      const tok = await tokenOf(ctx, 't@example.com');
      const res = await api.post('/courses', tok, { name: '  数据结构  ', description: '课程介绍', term: '2026 秋' });
      expect(res.status).toBe(201);
      const c = res.body.data;
      expect(c).toMatchObject({
        name: '数据结构', description: '课程介绍', term: '2026 秋', status: 'draft', myRole: 'owner',
        owner: { id: t.id, displayName: '王老师' }, studentCount: 0, memberCount: 1, questionCount: 0,
      });
      expect(c.inviteCode.code).toMatch(INVITE_RE);
      expect(c.inviteCode.code.length).toBeGreaterThanOrEqual(10);
      const days = (Date.parse(c.inviteCode.expiresAt) - Date.now()) / 86400000;
      expect(days).toBeGreaterThan(6.99);
      expect(days).toBeLessThan(7.01);
      const m = await ctx.prisma.courseMember.findFirstOrThrow({ where: { courseId: c.id, userId: t.id } });
      expect(m.role).toBe('teacher');
      const row = await ctx.prisma.course.findFirstOrThrow({ where: { id: c.id } });
      expect(row.joinCode).toBe(row.joinCode.toUpperCase());
      expect(row.createdById).toBe(t.id);
    });

    it('学生 403 FORBIDDEN；管理员 403 FORBIDDEN，且不创建课程、管理员不会成为负责人', async () => {
      await makeUser(ctx, { email: 's@example.com' });
      await makeUser(ctx, { email: 'a@example.com', role: 'admin' });
      const s = await api.post('/courses', await tokenOf(ctx, 's@example.com'), { name: '想开课的学生' });
      expect(s.status).toBe(403);
      expect(s.body.error.code).toBe('FORBIDDEN');
      const a = await api.post('/courses', await tokenOf(ctx, 'a@example.com'), { name: '想开课的管理员' });
      expect(a.status).toBe(403);
      expect(a.body.error.code).toBe('FORBIDDEN');
      expect(await ctx.prisma.course.count()).toBe(0);
      expect(await ctx.prisma.courseMember.count()).toBe(0);
    });

    it('未登录 401 UNAUTHORIZED', async () => {
      const r = await api.post('/courses', null, { name: '课程' });
      expect(r.status).toBe(401);
      expect(r.body.error.code).toBe('UNAUTHORIZED');
    });

    it.each([
      ['空名称', ''], ['仅空格', '    '], ['1 个字', '甲'], ['去空格后只剩 1 字', ' 甲 '], ['超过 60 字', '课'.repeat(61)],
    ])('名称不合法（%s）→ 400 VALIDATION_ERROR，不创建', async (_n, name) => {
      await makeUser(ctx, { email: 't@example.com', role: 'teacher' });
      const r = await api.post('/courses', await tokenOf(ctx, 't@example.com'), { name });
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('VALIDATION_ERROR');
      expect(r.body.error.details[0].field).toBe('name');
      expect(await ctx.prisma.course.count()).toBe(0);
    });

    it('名称缺失 400；2 字与 60 字（按码点，含 emoji）边界通过', async () => {
      await makeUser(ctx, { email: 't@example.com', role: 'teacher' });
      const tok = await tokenOf(ctx, 't@example.com');
      expect((await api.post('/courses', tok, {})).status).toBe(400);
      expect((await api.post('/courses', tok, { name: '数据' })).status).toBe(201);
      expect((await api.post('/courses', tok, { name: '课'.repeat(60) })).status).toBe(201);
      expect((await api.post('/courses', tok, { name: '😀'.repeat(60) })).status).toBe(201);
      expect((await api.post('/courses', tok, { name: '😀'.repeat(61) })).status).toBe(400);
    });

    it.each(IMG_CASES)('课程描述含%s → 400 EXTERNAL_IMAGE_NOT_ALLOWED，整单拒绝不部分保存', async (_n, description) => {
      await makeUser(ctx, { email: 't@example.com', role: 'teacher' });
      const r = await api.post('/courses', await tokenOf(ctx, 't@example.com'), { name: '合法名称', description });
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('EXTERNAL_IMAGE_NOT_ALLOWED');
      expect(await ctx.prisma.course.count()).toBe(0);
    });

    it('文字外链允许保存；新建时还没有课程 id，描述里的 attachment:// 整单拒绝且不建课', async () => {
      const t = await makeUser(ctx, { email: 't@example.com', role: 'teacher' });
      const tok = await tokenOf(ctx, 't@example.com');
      const ok = await api.post('/courses', tok, { name: '合法名称', description: '见 [官网](https://example.com)' });
      expect(ok.status).toBe(201);
      const bad = await api.post('/courses', tok, {
        name: '另一门课', description: '![图](attachment://abc123) 见 [官网](https://example.com)',
      });
      expect([bad.status, bad.body.error.code]).toEqual([400, 'ATTACHMENT_INVALID']);
      expect(await ctx.prisma.course.count({ where: { name: '另一门课' } })).toBe(0);
      const id = await seedReadyAttachment(ctx, t.id, ok.body.data.id);
      const patched = await api.patch(`/courses/${ok.body.data.id}`, tok, {
        description: `![图](attachment://${id}) 见 [官网](https://example.com)`,
      });
      expect(patched.status).toBe(200);
      expect(patched.body.data.description).toBe(`![图](attachment://${id}) 见 [官网](https://example.com)`);
    });

    it('请求里多传的 status / ownerId / joinCode 一律忽略', async () => {
      const t = await makeUser(ctx, { email: 't@example.com', role: 'teacher' });
      const other = await makeUser(ctx, { email: 'o@example.com', role: 'teacher' });
      const r = await api.post('/courses', await tokenOf(ctx, 't@example.com'), {
        name: '合法名称', status: 'active', ownerId: other.id, joinCode: 'AAAAAAAAAA',
      });
      expect(r.status).toBe(201);
      expect(r.body.data.status).toBe('draft');
      expect(r.body.data.owner.id).toBe(t.id);
      expect(r.body.data.inviteCode.code).not.toBe('AAAAAAAAAA');
    });
  });

  // ================================================================== GET /courses
  describe('GET /courses（我的课程）', () => {
    it('老师看到自己任教的课，学生看到加入的课，外人与管理员为空；列表不带邀请码', async () => {
      const s = await scene(ctx);
      const mine = await api.get('/courses', s.tok.owner);
      expect(mine.status).toBe(200);
      expect(mine.body.data).toHaveLength(1);
      expect(mine.body.data[0]).toMatchObject({ id: s.course.id, myRole: 'owner', studentCount: 2, memberCount: 4 });
      expect(mine.body.data[0].inviteCode).toBeUndefined();
      expect(mine.body.meta).toEqual({ page: 1, pageSize: 20, total: 1 });
      expect((await api.get('/courses', s.tok.co)).body.data[0].myRole).toBe('teacher');
      expect((await api.get('/courses', s.tok.stu)).body.data[0].myRole).toBe('student');
      for (const t of [s.tok.outsider, s.tok.otherTeacher, s.tok.admin]) {
        const r = await api.get('/courses', t);
        expect(r.status).toBe(200);
        expect(r.body.data).toEqual([]);
        expect(r.body.meta.total).toBe(0);
      }
      expect((await api.get('/courses', null)).status).toBe(401);
    });

    it('被移除 / 主动退出的学生与被取消任教的老师不再看到该课', async () => {
      const s = await scene(ctx);
      await ctx.prisma.courseMember.updateMany({ where: { userId: s.stu.id }, data: { deletedAt: new Date(), removalKind: 'removed' } });
      await ctx.prisma.courseMember.updateMany({ where: { userId: s.stu2.id }, data: { deletedAt: new Date(), removalKind: 'left' } });
      await ctx.prisma.courseMember.updateMany({ where: { userId: s.co.id }, data: { deletedAt: new Date() } });
      for (const t of [s.tok.stu, s.tok.stu2, s.tok.co]) expect((await api.get('/courses', t)).body.data).toEqual([]);
    });

    it('status / term / q 筛选与分页（pageSize 最大 50，超出 400）；软删课程不出现', async () => {
      const t = await makeUser(ctx, { email: 't@example.com', role: 'teacher' });
      const tok = await tokenOf(ctx, 't@example.com');
      await insertCourse(ctx, t.id, { name: 'Alpha 算法', status: 'active', term: '2026 秋' });
      await insertCourse(ctx, t.id, { name: 'Beta 网络', status: 'draft', term: '2026 秋' });
      await insertCourse(ctx, t.id, { name: 'Gamma 数据库', status: 'archived', term: '2025 秋' });
      const gone = await insertCourse(ctx, t.id, { name: 'Deleted 课', status: 'active' });
      await ctx.prisma.course.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });
      const names = async (qs: string) => (await api.get(`/courses${qs}`, tok)).body.data.map((c: any) => c.name).sort();
      expect(await names('')).toEqual(['Alpha 算法', 'Beta 网络', 'Gamma 数据库']);
      expect(await names('?status=archived')).toEqual(['Gamma 数据库']);
      expect(await names('?term=2026%20秋')).toEqual(['Alpha 算法', 'Beta 网络']);
      expect(await names('?q=beta')).toEqual(['Beta 网络']);
      const p = await api.get('/courses?page=2&pageSize=2', tok);
      expect(p.body.data).toHaveLength(1);
      expect(p.body.meta).toEqual({ page: 2, pageSize: 2, total: 3 });
      expect((await api.get('/courses?pageSize=51', tok)).status).toBe(400);
      expect((await api.get('/courses?status=bogus', tok)).status).toBe(400);
    });
  });

  // ================================================================== GET /courses/:id
  describe('GET /courses/:id', () => {
    it('负责人 / 共同授课老师含邀请码；学生不含；myRole、owner、人数与问题数', async () => {
      const s = await scene(ctx);
      for (const [tok, role] of [[s.tok.owner, 'owner'], [s.tok.co, 'teacher']] as const) {
        const r = await api.get(`/courses/${s.course.id}`, tok);
        expect(r.status).toBe(200);
        expect(r.body.data.myRole).toBe(role);
        expect(r.body.data.inviteCode.code).toBe(s.course.joinCode);
        expect(r.body.data.owner.id).toBe(s.owner.id);
        expect(r.body.data.studentCount).toBe(2);
      }
      const st = await api.get(`/courses/${s.course.id}`, s.tok.stu);
      expect(st.status).toBe(200);
      expect(st.body.data.myRole).toBe('student');
      expect(st.body.data.inviteCode).toBeUndefined();
      expect(JSON.stringify(st.body)).not.toContain(s.course.joinCode);
    });

    it('外人 / 其它老师 / 管理员（前台）/ 不存在 / 非 uuid / 已软删 → 404 NOT_FOUND；未登录 401', async () => {
      const s = await scene(ctx);
      for (const t of [s.tok.outsider, s.tok.otherTeacher, s.tok.admin]) {
        const r = await api.get(`/courses/${s.course.id}`, t);
        expect(r.status).toBe(404);
        expect(r.body.error.code).toBe('NOT_FOUND');
      }
      expect((await api.get('/courses/00000000-0000-4000-8000-000000000000', s.tok.owner)).status).toBe(404);
      expect((await api.get('/courses/not-a-uuid', s.tok.owner)).status).toBe(404);
      expect((await api.get(`/courses/${s.course.id}`, null)).status).toBe(401);
      await ctx.prisma.course.update({ where: { id: s.course.id }, data: { deletedAt: new Date() } });
      expect((await api.get(`/courses/${s.course.id}`, s.tok.owner)).status).toBe(404);
    });

    it('统计只算在籍学生与未软删问题', async () => {
      const s = await scene(ctx);
      await ctx.prisma.courseMember.updateMany({ where: { userId: s.stu2.id }, data: { deletedAt: new Date(), removalKind: 'left' } });
      await ctx.prisma.question.create({ data: { courseId: s.course.id, authorId: s.stu.id, title: '问题一二三四', body: 'x' } });
      await ctx.prisma.question.create({ data: { courseId: s.course.id, authorId: s.stu.id, title: '已删问题一二', body: 'x', deletedAt: new Date() } });
      const r = await api.get(`/courses/${s.course.id}`, s.tok.owner);
      expect(r.body.data).toMatchObject({ studentCount: 1, memberCount: 3, questionCount: 1 });
    });
  });

  // ================================================================== PATCH /courses/:id
  describe('PATCH /courses/:id', () => {
    it('负责人可改 name / description / term / status，返回详情；description 与 term 可置空', async () => {
      const s = await scene(ctx, 'draft');
      const r = await api.patch(`/courses/${s.course.id}`, s.tok.owner, {
        name: '新名称', description: '新介绍', term: '2027 春', status: 'active',
      });
      expect(r.status).toBe(200);
      expect(r.body.data).toMatchObject({ name: '新名称', description: '新介绍', term: '2027 春', status: 'active', myRole: 'owner' });
      const c = await api.patch(`/courses/${s.course.id}`, s.tok.owner, { description: null, term: '' });
      expect(c.status).toBe(200);
      expect(c.body.data.description).toBeNull();
      expect(c.body.data.term).toBeNull();
      expect(c.body.data.name).toBe('新名称');
    });

    it('共同授课老师 403 FORBIDDEN；学生 / 外人 / 其它老师 / 管理员（前台）404；未登录 401；数据不变', async () => {
      const s = await scene(ctx);
      const co = await api.patch(`/courses/${s.course.id}`, s.tok.co, { name: '共同授课想改' });
      expect(co.status).toBe(403);
      expect(co.body.error.code).toBe('FORBIDDEN');
      for (const t of [s.tok.stu, s.tok.outsider, s.tok.otherTeacher, s.tok.admin]) {
        const r = await api.patch(`/courses/${s.course.id}`, t, { name: '越权修改' });
        expect(r.status).toBe(404);
        expect(r.body.error.code).toBe('NOT_FOUND');
      }
      expect((await api.patch(`/courses/${s.course.id}`, null, { name: '匿名修改' })).status).toBe(401);
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).name).toBe('数据结构');
    });

    it('归档：active→archived 成功；归档后除「单独的 status:active」外任何修改 409 INVALID_STATE、数据不变；取消归档 archived→active 成功（规则第 15 条第 8 款）', async () => {
      const s = await scene(ctx);
      const ok = await api.patch(`/courses/${s.course.id}`, s.tok.owner, { status: 'archived' });
      expect(ok.status).toBe(200);
      expect(ok.body.data.status).toBe('archived');
      // 归档后：改回 draft、改名、改描述、重复 archived、取消归档同时改别的字段，都 409
      for (const body of [
        { status: 'draft' }, { name: '归档后改名' }, { status: 'archived' }, { description: 'x' }, { term: 't' },
        { status: 'active', name: '取消归档同时改名' },
      ]) {
        const r = await api.patch(`/courses/${s.course.id}`, s.tok.owner, body);
        expect([r.status, r.body.error.code]).toEqual([409, 'INVALID_STATE']);
      }
      const row = await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } });
      expect(row.status).toBe('archived');
      expect(row.name).toBe('数据结构');
      // 单独的 status:active：取消归档
      const un = await api.patch(`/courses/${s.course.id}`, s.tok.owner, { status: 'active' });
      expect([un.status, un.body.data?.status]).toEqual([200, 'active']);
      // 取消归档后恢复可写
      expect((await api.patch(`/courses/${s.course.id}`, s.tok.owner, { name: '取消归档后改名' })).status).toBe(200);
    });

    it.each(FROM_TO)('状态迁移（前台）%s → %s：%s', async (from, to, allowed) => {
      const s = await scene(ctx, from as 'draft');
      const r = await api.patch(`/courses/${s.course.id}`, s.tok.owner, { status: to });
      const row = await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } });
      if (allowed) {
        expect([r.status, r.body.data?.status, row.status]).toEqual([200, to, to]);
      } else {
        expect([r.status, r.body.error.code, row.status]).toEqual([409, 'INVALID_STATE', from]);
      }
    });

    it.each([
      ['空名称', ''], ['仅空格', '     '], ['1 个字', '甲'], ['超过 60 字', '课'.repeat(61)],
    ])('名称不合法（%s）→ 400 VALIDATION_ERROR，数据不变', async (_n, name) => {
      const s = await scene(ctx);
      const r = await api.patch(`/courses/${s.course.id}`, s.tok.owner, { name, term: '不应保存' });
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('VALIDATION_ERROR');
      const row = await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } });
      expect(row.name).toBe('数据结构');
      expect(row.term).toBeNull();
    });

    it('name: null、非法 status、空请求体 → 400 VALIDATION_ERROR', async () => {
      const s = await scene(ctx);
      expect((await api.patch(`/courses/${s.course.id}`, s.tok.owner, { name: null })).status).toBe(400);
      expect((await api.patch(`/courses/${s.course.id}`, s.tok.owner, { status: 'deleted' })).status).toBe(400);
      const empty = await api.patch(`/courses/${s.course.id}`, s.tok.owner, {});
      expect(empty.status).toBe(400);
      expect(empty.body.error.code).toBe('VALIDATION_ERROR');
    });

    it.each(IMG_CASES)('描述含%s → 400 EXTERNAL_IMAGE_NOT_ALLOWED，整单拒绝（名称等其它字段也不保存）', async (_n, description) => {
      const s = await scene(ctx);
      const r = await api.patch(`/courses/${s.course.id}`, s.tok.owner, { name: '不应保存的新名', description });
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('EXTERNAL_IMAGE_NOT_ALLOWED');
      const row = await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } });
      expect(row.name).toBe('数据结构');
      expect(row.description).toBeNull();
    });
  });

  // ================================================================== DELETE /courses/:id
  describe('DELETE /courses/:id', () => {
    it('负责人软删：204，之后各端 404，行还在且 deleted_at 有值，成员行不被硬删', async () => {
      const s = await scene(ctx);
      const r = await api.del(`/courses/${s.course.id}`, s.tok.owner);
      expect(r.status).toBe(204);
      expect(r.text).toBe('');
      expect((await api.get(`/courses/${s.course.id}`, s.tok.owner)).status).toBe(404);
      expect((await api.get(`/courses/${s.course.id}`, s.tok.stu)).status).toBe(404);
      expect((await api.get('/courses', s.tok.stu)).body.data).toEqual([]);
      const row = await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } });
      expect(row.deletedAt).not.toBeNull();
      expect(await ctx.prisma.courseMember.count({ where: { courseId: s.course.id } })).toBe(4);
      expect((await api.del(`/courses/${s.course.id}`, s.tok.owner)).status).toBe(404); // 再删 404
    });

    it('共同授课老师 403；学生 / 外人 / 管理员（前台）404；未登录 401；课程不变', async () => {
      const s = await scene(ctx);
      expect((await api.del(`/courses/${s.course.id}`, s.tok.co)).status).toBe(403);
      for (const t of [s.tok.stu, s.tok.outsider, s.tok.admin]) expect((await api.del(`/courses/${s.course.id}`, t)).status).toBe(404);
      expect((await api.del(`/courses/${s.course.id}`, null)).status).toBe(401);
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).deletedAt).toBeNull();
    });

    it('软删后邀请码不再可用，且码可被新课程重用（部分唯一索引）', async () => {
      const s = await scene(ctx);
      await api.del(`/courses/${s.course.id}`, s.tok.owner);
      const j = await api.post('/courses/join', s.tok.outsider, { inviteCode: s.course.joinCode });
      expect(j.status).toBe(400);
      expect(j.body.error.code).toBe('INVITE_CODE_INVALID');
      await expect(insertCourse(ctx, s.otherTeacher.id, { code: s.course.joinCode })).resolves.toBeDefined();
    });
  });

  // ================================================================== 邀请码
  describe('邀请码：GET /courses/:id/invite-code、POST …/reset', () => {
    it('负责人与共同授课老师可读；学生 / 外人 / 管理员前台 404；未登录 401', async () => {
      const s = await scene(ctx);
      for (const t of [s.tok.owner, s.tok.co]) {
        const r = await api.get(`/courses/${s.course.id}/invite-code`, t);
        expect(r.status).toBe(200);
        expect(r.body.data.code).toBe(s.course.joinCode);
        expect(typeof r.body.data.expiresAt).toBe('string');
      }
      for (const t of [s.tok.stu, s.tok.outsider, s.tok.otherTeacher, s.tok.admin]) {
        expect((await api.get(`/courses/${s.course.id}/invite-code`, t)).status).toBe(404);
      }
      expect((await api.get(`/courses/${s.course.id}/invite-code`, null)).status).toBe(401);
    });

    it('重置：生成新码（字符集、≥10 位、大写），旧码立即作废；默认 7 天，可指定天数；共同授课老师也可重置', async () => {
      const s = await scene(ctx);
      const old = s.course.joinCode;
      const r = await api.post(`/courses/${s.course.id}/invite-code/reset`, s.tok.owner, {});
      expect(r.status).toBe(200);
      expect(r.body.data.code).toMatch(INVITE_RE);
      expect(r.body.data.code).not.toBe(old);
      const d = (Date.parse(r.body.data.expiresAt) - Date.now()) / 86400000;
      expect(d).toBeGreaterThan(6.99);
      expect(d).toBeLessThan(7.01);
      expect((await api.post('/courses/join', s.tok.outsider, { inviteCode: old })).status).toBe(400); // 旧码作废（INVITE_CODE_INVALID）
      expect((await api.get(`/courses/${s.course.id}/invite-code`, s.tok.co)).body.data.code).toBe(r.body.data.code);

      const r3 = await api.post(`/courses/${s.course.id}/invite-code/reset`, s.tok.co, { expiresInDays: 3 });
      expect(r3.status).toBe(200);
      const d3 = (Date.parse(r3.body.data.expiresAt) - Date.now()) / 86400000;
      expect(d3).toBeGreaterThan(2.99);
      expect(d3).toBeLessThan(3.01);
    });

    it.each([[0], [-1], [1.5], ['abc'], [366]])('expiresInDays=%p 不是 1–365 的正整数 → 400 VALIDATION_ERROR，码不变', async (v) => {
      const s = await scene(ctx);
      const r = await api.post(`/courses/${s.course.id}/invite-code/reset`, s.tok.owner, { expiresInDays: v });
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('VALIDATION_ERROR');
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).joinCode).toBe(s.course.joinCode);
    });

    it('重置：学生 / 外人 / 管理员前台 404；未登录 401；码不变', async () => {
      const s = await scene(ctx);
      for (const t of [s.tok.stu, s.tok.outsider, s.tok.admin]) {
        expect((await api.post(`/courses/${s.course.id}/invite-code/reset`, t, {})).status).toBe(404);
      }
      expect((await api.post(`/courses/${s.course.id}/invite-code/reset`, null, {})).status).toBe(401);
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).joinCode).toBe(s.course.joinCode);
    });

    it('并发同时重置：最终只剩数据库里的那一个码有效，其余返回过的码全部作废', async () => {
      const s = await scene(ctx);
      const rs = await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          api.post(`/courses/${s.course.id}/invite-code/reset`, i % 2 ? s.tok.owner : s.tok.co, {})),
      );
      expect(rs.every((r) => r.status === 200)).toBe(true);
      const codes = rs.map((r) => r.body.data.code as string);
      expect(new Set(codes).size).toBe(6);
      const stored = (await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).joinCode;
      expect(codes).toContain(stored);
      let valid = 0;
      for (const c of codes) {
        const u = await makeUser(ctx, { email: `j${valid}-${c}@example.com` });
        const tok = await tokenOf(ctx, u.email);
        // 每次换一个来源 IP：加入失败按 IP 计数（15 分钟 5 次），共用一个 IP 时第 6 次尝试会被 429，有效码恰好排在最后就误判（曾是随机失败的根因）
        const j = await api.post('/courses/join', tok, { inviteCode: c }, { 'X-Forwarded-For': nextIp() });
        if (j.status === 201) valid++;
        else {
          expect(j.status).toBe(400);
          expect(j.body.error.code).toBe('INVITE_CODE_INVALID');
        }
      }
      expect(valid).toBe(1);
    });
  });

  // ================================================================== POST /courses/join
  describe('POST /courses/join', () => {
    it('学生用有效码加入：201，课内角色 student，classId 为空，返回学生视角详情（不含邀请码）', async () => {
      const s = await scene(ctx);
      const r = await api.post('/courses/join', s.tok.outsider, { inviteCode: s.course.joinCode });
      expect(r.status).toBe(201);
      expect(r.body.data).toMatchObject({ id: s.course.id, myRole: 'student' });
      expect(r.body.data.inviteCode).toBeUndefined();
      const m = await ctx.prisma.courseMember.findFirstOrThrow({ where: { courseId: s.course.id, userId: s.outsider.id } });
      expect(m).toMatchObject({ role: 'student', classId: null, deletedAt: null, removalKind: null });
      expect((await api.get(`/courses/${s.course.id}`, s.tok.outsider)).status).toBe(200);
    });

    it('邀请码比对不区分大小写，并忽略首尾空白', async () => {
      const s = await scene(ctx);
      const r = await api.post('/courses/join', s.tok.outsider, { inviteCode: `  ${s.course.joinCode.toLowerCase()} ` });
      expect(r.status).toBe(201);
    });

    it('已在籍 409 ALREADY_MEMBER（不新增成员行）', async () => {
      const s = await scene(ctx);
      const r = await api.post('/courses/join', s.tok.stu, { inviteCode: s.course.joinCode });
      expect(r.status).toBe(409);
      expect(r.body.error.code).toBe('ALREADY_MEMBER');
      expect(await ctx.prisma.courseMember.count({ where: { courseId: s.course.id, userId: s.stu.id } })).toBe(1);
    });

    it('被老师移除的学生凭有效码 → 403 MEMBER_REMOVED，仍是被移除状态', async () => {
      const s = await scene(ctx);
      await ctx.prisma.courseMember.updateMany({ where: { userId: s.stu.id }, data: { deletedAt: new Date(), removalKind: 'removed' } });
      const r = await api.post('/courses/join', s.tok.stu, { inviteCode: s.course.joinCode });
      expect(r.status).toBe(403);
      expect(r.body.error.code).toBe('MEMBER_REMOVED');
      // 码重置后用当前码也一样
      const fresh = (await api.post(`/courses/${s.course.id}/invite-code/reset`, s.tok.owner, {})).body.data.code;
      const r2 = await api.post('/courses/join', s.tok.stu, { inviteCode: fresh });
      expect(r2.status).toBe(403);
      expect(r2.body.error.code).toBe('MEMBER_REMOVED');
      expect((await api.get(`/courses/${s.course.id}`, s.tok.stu)).status).toBe(404);
    });

    it('主动退出的学生可凭当前有效码再加入（恢复同一行，班级清空）；用已失效的旧码不行', async () => {
      const s = await scene(ctx);
      const cls = await ctx.prisma.class.create({ data: { courseId: s.course.id, name: '一班' } });
      await ctx.prisma.courseMember.updateMany({ where: { userId: s.stu.id }, data: { classId: cls.id } });
      expect((await api.del(`/courses/${s.course.id}/members/${s.stu.id}`, s.tok.stu)).status).toBe(204);
      const old = s.course.joinCode;
      const fresh = (await api.post(`/courses/${s.course.id}/invite-code/reset`, s.tok.owner, {})).body.data.code;
      expect((await api.post('/courses/join', s.tok.stu, { inviteCode: old })).status).toBe(400);
      const r = await api.post('/courses/join', s.tok.stu, { inviteCode: fresh });
      expect(r.status).toBe(201);
      const rows = await ctx.prisma.courseMember.findMany({ where: { courseId: s.course.id, userId: s.stu.id } });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ deletedAt: null, removalKind: null, classId: null, role: 'student' });
    });

    it('老师（任教 / 非任教）与管理员不能加入：403 FORBIDDEN，不成为成员', async () => {
      const s = await scene(ctx);
      for (const [t, id] of [[s.tok.otherTeacher, s.otherTeacher.id], [s.tok.admin, s.admin.id], [s.tok.co, s.co.id]] as const) {
        const r = await api.post('/courses/join', t, { inviteCode: s.course.joinCode });
        expect(r.status).toBe(403);
        expect(r.body.error.code).toBe('FORBIDDEN');
        const rows = await ctx.prisma.courseMember.findMany({ where: { courseId: s.course.id, userId: id } });
        expect(rows.every((m) => m.role === 'teacher' || id !== s.otherTeacher.id)).toBe(true);
      }
      expect(await ctx.prisma.courseMember.count({ where: { userId: s.otherTeacher.id } })).toBe(0);
      expect(await ctx.prisma.courseMember.count({ where: { userId: s.admin.id } })).toBe(0);
      expect((await api.get(`/courses/${s.course.id}`, s.tok.admin)).status).toBe(404);
    });

    it('未登录 401；缺 inviteCode 400', async () => {
      const s = await scene(ctx);
      expect((await api.post('/courses/join', null, { inviteCode: s.course.joinCode })).status).toBe(401);
      expect((await api.post('/courses/join', s.tok.outsider, {})).status).toBe(400);
    });

    it('无效码统一响应：不存在 / 格式不对 / 已过期 / 课程是草稿或已归档 / 已软删，状态码与文案完全一致，不泄露课程信息', async () => {
      const s = await scene(ctx);
      const t = await makeUser(ctx, { email: 'ownerx@example.com', role: 'teacher' });
      const expired = await insertCourse(ctx, t.id, { name: '过期课', expiresInMs: -1000 });
      const draft = await insertCourse(ctx, t.id, { name: '草稿课', status: 'draft' });
      const archived = await insertCourse(ctx, t.id, { name: '归档课', status: 'archived' });
      const deleted = await insertCourse(ctx, t.id, { name: '已删课' });
      await ctx.prisma.course.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });
      const codes = [randomCode(), 'short', '0O1IL0O1IL01', expired.joinCode, draft.joinCode, archived.joinCode, deleted.joinCode];
      const bodies: string[] = [];
      for (let i = 0; i < codes.length; i++) {
        const u = await makeUser(ctx, { email: `probe${i}@example.com` }); // 每个探测用独立账号，避免触发限流
        const r = await api.post('/courses/join', await tokenOf(ctx, u.email), { inviteCode: codes[i] }, { 'X-Forwarded-For': nextIp() });
        expect(r.status).toBe(400);
        expect(r.body.error.code).toBe('INVITE_CODE_INVALID');
        expect(r.body.error.message).toBe('邀请码无效或已过期');
        bodies.push(JSON.stringify(r.body));
      }
      expect(new Set(bodies).size).toBe(1);
      for (const name of ['过期课', '草稿课', '归档课', '已删课', '数据结构']) expect(bodies[0]).not.toContain(name);
    });

    it('失败限流：同一账号 15 分钟内 5 次失败后 429（换 IP 也不行）；成功加入不受影响的其它账号', async () => {
      const s = await scene(ctx);
      for (let i = 0; i < 5; i++) {
        const r = await api.post('/courses/join', s.tok.outsider, { inviteCode: randomCode() }, { 'X-Forwarded-For': nextIp() });
        expect(r.status).toBe(400);
      }
      // 第 6 次即使码是对的也被限流（账号维度）
      const blocked = await api.post('/courses/join', s.tok.outsider, { inviteCode: s.course.joinCode }, { 'X-Forwarded-For': nextIp() });
      expect(blocked.status).toBe(429);
      expect(blocked.body.error.code).toBe('RATE_LIMITED');
      expect(await ctx.prisma.courseMember.count({ where: { userId: s.outsider.id } })).toBe(0);
      // 另一个账号、另一个 IP 不受影响
      const other = await makeUser(ctx, { email: 'fresh@example.com' });
      const ok = await api.post('/courses/join', await tokenOf(ctx, other.email), { inviteCode: s.course.joinCode }, { 'X-Forwarded-For': nextIp() });
      expect(ok.status).toBe(201);
    });

    it('失败限流：同一 IP 上不同账号累计 5 次失败后 429（按 IP 单独计数）', async () => {
      const s = await scene(ctx);
      const ip = nextIp();
      for (let i = 0; i < 5; i++) {
        const u = await makeUser(ctx, { email: `ipx${i}@example.com` });
        const r = await api.post('/courses/join', await tokenOf(ctx, u.email), { inviteCode: randomCode() }, { 'X-Forwarded-For': ip });
        expect(r.status).toBe(400);
      }
      const victim = await makeUser(ctx, { email: 'ipvictim@example.com' });
      const vt = await tokenOf(ctx, victim.email);
      const blocked = await api.post('/courses/join', vt, { inviteCode: s.course.joinCode }, { 'X-Forwarded-For': ip });
      expect(blocked.status).toBe(429);
      const elsewhere = await api.post('/courses/join', vt, { inviteCode: s.course.joinCode }, { 'X-Forwarded-For': nextIp() });
      expect(elsewhere.status).toBe(201);
    });

    it('限流只计失败：成功加入多门课、已在籍 / 被移除等「码有效」的结果都不消耗失败次数', async () => {
      const s = await scene(ctx);
      const ip = nextIp();
      const h = { 'X-Forwarded-For': ip };
      for (let i = 0; i < 6; i++) {
        const r = await api.post('/courses/join', s.tok.stu, { inviteCode: s.course.joinCode }, h);
        expect(r.status).toBe(409);
      }
      const t = await makeUser(ctx, { email: 'ownerx@example.com', role: 'teacher' });
      for (let i = 0; i < 3; i++) {
        const c = await insertCourse(ctx, t.id, { name: `课程${i}号` });
        expect((await api.post('/courses/join', s.tok.outsider, { inviteCode: c.joinCode }, h)).status).toBe(201);
      }
    });

    it('并发加入同一门课：恰好一个成功，其余 409 ALREADY_MEMBER，不产生重复在籍成员', async () => {
      const s = await scene(ctx);
      const rs = await Promise.all(
        Array.from({ length: 8 }, () => api.post('/courses/join', s.tok.outsider, { inviteCode: s.course.joinCode }, { 'X-Forwarded-For': nextIp() })),
      );
      const statuses = rs.map((r) => r.status).sort();
      expect(statuses.filter((x) => x === 201)).toHaveLength(1);
      expect(statuses.filter((x) => x === 409)).toHaveLength(7);
      for (const r of rs.filter((x) => x.status === 409)) expect(r.body.error.code).toBe('ALREADY_MEMBER');
      expect(await ctx.prisma.courseMember.count({ where: { courseId: s.course.id, userId: s.outsider.id, deletedAt: null } })).toBe(1);
      expect(await ctx.prisma.courseMember.count({ where: { courseId: s.course.id, userId: s.outsider.id } })).toBe(1);
    });

    it('并发：主动退出者同时多次再加入，也只恢复一次', async () => {
      const s = await scene(ctx);
      await api.del(`/courses/${s.course.id}/members/${s.stu.id}`, s.tok.stu);
      const rs = await Promise.all(
        Array.from({ length: 6 }, () => api.post('/courses/join', s.tok.stu, { inviteCode: s.course.joinCode }, { 'X-Forwarded-For': nextIp() })),
      );
      expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
      expect(rs.filter((r) => r.status === 409)).toHaveLength(5);
      expect(await ctx.prisma.courseMember.count({ where: { courseId: s.course.id, userId: s.stu.id } })).toBe(1);
    });

    it('一名学生可同时加入多门课', async () => {
      const s = await scene(ctx);
      const c2 = await insertCourse(ctx, s.otherTeacher.id, { name: '第二门课' });
      expect((await api.post('/courses/join', s.tok.outsider, { inviteCode: s.course.joinCode })).status).toBe(201);
      expect((await api.post('/courses/join', s.tok.outsider, { inviteCode: c2.joinCode })).status).toBe(201);
      expect((await api.get('/courses', s.tok.outsider)).body.meta.total).toBe(2);
    });
  });

  // ================================================================== 后台课程
  describe('管理后台课程接口 /admin/courses', () => {
    async function adminScene(status: 'draft' | 'active' | 'archived' = 'active') {
      return scene(ctx, status);
    }

    it('POST：缺 ownerId 400 VALIDATION_ERROR；ownerId 非 uuid 400', async () => {
      const s = await adminScene();
      for (const body of [{ name: '后台开课' }, { name: '后台开课', ownerId: 'xyz' }, { name: '后台开课', ownerId: null }]) {
        const r = await api.post('/admin/courses', s.tok.admin, body);
        expect(r.status).toBe(400);
        expect(r.body.error.code).toBe('VALIDATION_ERROR');
      }
      expect(await ctx.prisma.course.count({ where: { id: { not: s.course.id } } })).toBe(0);
    });

    it('POST：ownerId 是学生 / 管理员 → 403 ADMIN_CANNOT_BE_COURSE_TEACHER；不存在的用户 404 USER_NOT_FOUND；均不创建', async () => {
      const s = await adminScene();
      for (const id of [s.stu.id, s.admin.id]) {
        const r = await api.post('/admin/courses', s.tok.admin, { name: '后台开课', ownerId: id });
        expect(r.status).toBe(403);
        expect(r.body.error.code).toBe('ADMIN_CANNOT_BE_COURSE_TEACHER');
      }
      const none = await api.post('/admin/courses', s.tok.admin, { name: '后台开课', ownerId: '00000000-0000-4000-8000-000000000000' });
      expect(none.status).toBe(404);
      expect(none.body.error.code).toBe('USER_NOT_FOUND');
      expect(await ctx.prisma.course.count()).toBe(1);
    });

    it('POST：ownerId 是老师 → 201，该老师是负责人且写入成员表，管理员不是成员；描述外链图片 400；名称非法 400', async () => {
      const s = await adminScene();
      const r = await api.post('/admin/courses', s.tok.admin, { name: '后台开课', ownerId: s.otherTeacher.id, term: '2027 春' });
      expect(r.status).toBe(201);
      expect(r.body.data).toMatchObject({ name: '后台开课', status: 'draft', owner: { id: s.otherTeacher.id }, myRole: null });
      expect(r.body.data.inviteCode.code).toMatch(INVITE_RE);
      const row = await ctx.prisma.course.findFirstOrThrow({ where: { id: r.body.data.id } });
      expect(row).toMatchObject({ ownerId: s.otherTeacher.id, createdById: s.admin.id });
      expect(await ctx.prisma.courseMember.count({ where: { courseId: row.id, userId: s.otherTeacher.id, role: 'teacher' } })).toBe(1);
      expect(await ctx.prisma.courseMember.count({ where: { userId: s.admin.id } })).toBe(0);
      // 老师登录后是负责人
      expect((await api.get('/courses', s.tok.otherTeacher)).body.data[0].myRole).toBe('owner');
      const img = await api.post('/admin/courses', s.tok.admin, { name: '后台开课', ownerId: s.otherTeacher.id, description: '![](https://evil.example/a.png)' });
      expect(img.status).toBe(400);
      expect(img.body.error.code).toBe('EXTERNAL_IMAGE_NOT_ALLOWED');
      const nm = await api.post('/admin/courses', s.tok.admin, { name: ' ', ownerId: s.otherTeacher.id });
      expect(nm.status).toBe(400);
      expect(nm.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('非管理员（老师 / 负责人 / 学生）访问 /admin/courses* 一律 404，未登录 401，数据不变', async () => {
      const s = await adminScene();
      for (const t of [s.tok.owner, s.tok.co, s.tok.stu, s.tok.otherTeacher, s.tok.outsider]) {
        expect((await api.get('/admin/courses', t)).status).toBe(404);
        expect((await api.post('/admin/courses', t, { name: '越权开课', ownerId: s.owner.id })).status).toBe(404);
        const p = await api.patch(`/admin/courses/${s.course.id}`, t, { name: '越权修改' });
        expect(p.status).toBe(404);
        expect(p.body.error.code).toBe('NOT_FOUND');
        expect((await api.del(`/admin/courses/${s.course.id}`, t)).status).toBe(404);
        expect((await api.post(`/admin/courses/${s.course.id}/owner/transfer`, t, { userId: s.co.id })).status).toBe(404);
        expect((await api.post(`/admin/courses/${s.course.id}/teachers`, t, { userId: s.otherTeacher.id })).status).toBe(404);
        expect((await api.del(`/admin/courses/${s.course.id}/teachers/${s.co.id}`, t)).status).toBe(404);
      }
      expect((await api.get('/admin/courses', null)).status).toBe(401);
      expect((await api.patch(`/admin/courses/${s.course.id}`, null, { name: '匿名修改' })).status).toBe(401);
      const row = await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } });
      expect(row).toMatchObject({ name: '数据结构', ownerId: s.owner.id, deletedAt: null });
      expect(await ctx.prisma.courseMember.count({ where: { courseId: s.course.id, deletedAt: null } })).toBe(4);
    });

    it('PATCH：管理员可改 name / description / term / status 并返回详情（含邀请码）', async () => {
      const s = await adminScene('draft');
      const r = await api.patch(`/admin/courses/${s.course.id}`, s.tok.admin, { name: '管理员改名', description: '后台介绍', term: '2027 春', status: 'active' });
      expect(r.status).toBe(200);
      expect(r.body.data).toMatchObject({ name: '管理员改名', description: '后台介绍', term: '2027 春', status: 'active', myRole: null });
      expect(r.body.data.inviteCode.code).toBe(s.course.joinCode);
    });

    it.each(FROM_TO)('状态迁移（后台）%s → %s：%s', async (from, to, allowed) => {
      const s = await adminScene(from as 'draft');
      const r = await api.patch(`/admin/courses/${s.course.id}`, s.tok.admin, { status: to });
      const row = await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } });
      if (allowed) {
        expect([r.status, r.body.data?.status, row.status]).toEqual([200, to, to]);
      } else {
        expect([r.status, r.body.error.code, row.status]).toEqual([409, 'INVALID_STATE', from]);
      }
    });

    it('PATCH：归档后只放行单独的 status:active（取消归档），其余 409 INVALID_STATE；名称不合法 400 VALIDATION_ERROR；外链图片 400；失败数据不变；不存在 404', async () => {
      const s = await adminScene();
      expect((await api.patch(`/admin/courses/${s.course.id}`, s.tok.admin, { status: 'archived' })).status).toBe(200);
      for (const body of [{ name: '归档后改名' }, { status: 'draft' }, { status: 'active', name: '同时改名' }]) {
        const r = await api.patch(`/admin/courses/${s.course.id}`, s.tok.admin, body);
        expect([r.status, r.body.error.code]).toEqual([409, 'INVALID_STATE']);
      }
      expect((await api.patch(`/admin/courses/${s.course.id}`, s.tok.admin, { status: 'active' })).status).toBe(200);
      expect((await api.patch(`/admin/courses/${s.course.id}`, s.tok.admin, { name: '数据结构' })).status).toBe(200);
      const s2 = await insertCourse(ctx, s.owner.id, { name: '另一门课' });
      for (const name of ['', '   ', '甲', '课'.repeat(61)]) {
        const r = await api.patch(`/admin/courses/${s2.id}`, s.tok.admin, { name });
        expect(r.status).toBe(400);
        expect(r.body.error.code).toBe('VALIDATION_ERROR');
      }
      for (const [, description] of IMG_CASES) {
        const r = await api.patch(`/admin/courses/${s2.id}`, s.tok.admin, { name: '不应保存', description });
        expect(r.status).toBe(400);
        expect(r.body.error.code).toBe('EXTERNAL_IMAGE_NOT_ALLOWED');
      }
      const row = await ctx.prisma.course.findFirstOrThrow({ where: { id: s2.id } });
      expect(row).toMatchObject({ name: '另一门课', description: null });
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).name).toBe('数据结构');
      expect((await api.patch('/admin/courses/00000000-0000-4000-8000-000000000000', s.tok.admin, { name: '不存在的课' })).status).toBe(404);
    });

    it('GET：全站列表含各状态；deleted=include / only 查软删；status / q / ownerId 筛选与分页', async () => {
      const s = await adminScene();
      const archived = await insertCourse(ctx, s.otherTeacher.id, { name: 'Zeta 归档课', status: 'archived' });
      const gone = await insertCourse(ctx, s.otherTeacher.id, { name: 'Omega 已删课' });
      await ctx.prisma.course.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });
      const list = async (qs: string) => (await api.get(`/admin/courses${qs}`, s.tok.admin)).body.data.map((c: any) => c.name).sort();
      expect(await list('')).toEqual(['Zeta 归档课', '数据结构']);
      expect(await list('?deleted=include')).toEqual(['Omega 已删课', 'Zeta 归档课', '数据结构']);
      expect(await list('?deleted=only')).toEqual(['Omega 已删课']);
      expect(await list('?status=archived')).toEqual(['Zeta 归档课']);
      expect(await list(`?ownerId=${s.owner.id}`)).toEqual(['数据结构']);
      expect(await list('?q=zeta')).toEqual(['Zeta 归档课']);
      const one = await api.get('/admin/courses?pageSize=1', s.tok.admin);
      expect(one.body.data).toHaveLength(1);
      expect(one.body.meta).toMatchObject({ page: 1, pageSize: 1, total: 2 });
      const deletedItem = (await api.get('/admin/courses?deleted=only', s.tok.admin)).body.data[0];
      expect(deletedItem.deletedAt).not.toBeNull();
      expect(deletedItem.id).toBe(gone.id);
      expect(archived.id).toBeDefined();
      expect((await api.get('/admin/courses?deleted=maybe', s.tok.admin)).status).toBe(400);
    });

    it('DELETE：管理员软删课程 204，再删 404；前台不能用此入口', async () => {
      const s = await adminScene();
      expect((await api.del(`/admin/courses/${s.course.id}`, s.tok.admin)).status).toBe(204);
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).deletedAt).not.toBeNull();
      expect((await api.del(`/admin/courses/${s.course.id}`, s.tok.admin)).status).toBe(404);
      expect((await api.get(`/courses/${s.course.id}`, s.tok.owner)).status).toBe(404);
    });

    it('后台转让负责人：目标须是本课共同授课老师；目标是管理员 403 ADMIN_CANNOT_BE_COURSE_TEACHER（即使不在名单）', async () => {
      const s = await adminScene();
      const adm = await api.post(`/admin/courses/${s.course.id}/owner/transfer`, s.tok.admin, { userId: s.admin.id });
      expect(adm.status).toBe(403);
      expect(adm.body.error.code).toBe('ADMIN_CANNOT_BE_COURSE_TEACHER');
      const notCo = await api.post(`/admin/courses/${s.course.id}/owner/transfer`, s.tok.admin, { userId: s.otherTeacher.id });
      expect(notCo.status).toBe(409);
      expect(notCo.body.error.code).toBe('INVALID_STATE');
      const ok = await api.post(`/admin/courses/${s.course.id}/owner/transfer`, s.tok.admin, { userId: s.co.id });
      expect(ok.status).toBe(200);
      expect(ok.body.data.owner.id).toBe(s.co.id);
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).ownerId).toBe(s.co.id);
      // 原负责人保留为共同授课老师
      expect((await api.get(`/courses/${s.course.id}`, s.tok.owner)).body.data.myRole).toBe('teacher');
      expect((await api.get(`/courses/${s.course.id}`, s.tok.co)).body.data.myRole).toBe('owner');
    });

    it('后台添加 / 移除共同授课老师：按 userId 或 email；管理员 403；学生 404 USER_NOT_FOUND；已是老师 409 CONFLICT', async () => {
      const s = await adminScene();
      const byId = await api.post(`/admin/courses/${s.course.id}/teachers`, s.tok.admin, { userId: s.otherTeacher.id });
      expect(byId.status).toBe(201);
      expect(byId.body.data).toMatchObject({ role: 'teacher', status: 'active' });
      expect((await api.get(`/courses/${s.course.id}`, s.tok.otherTeacher)).body.data.myRole).toBe('teacher');
      expect((await api.post(`/admin/courses/${s.course.id}/teachers`, s.tok.admin, { userId: s.otherTeacher.id })).body.error.code).toBe('CONFLICT');
      expect((await api.post(`/admin/courses/${s.course.id}/teachers`, s.tok.admin, { email: 'CO@Example.com' })).status).toBe(409);
      const adm = await api.post(`/admin/courses/${s.course.id}/teachers`, s.tok.admin, { userId: s.admin.id });
      expect(adm.status).toBe(403);
      expect(adm.body.error.code).toBe('ADMIN_CANNOT_BE_COURSE_TEACHER');
      const stu = await api.post(`/admin/courses/${s.course.id}/teachers`, s.tok.admin, { email: 'stu@example.com' });
      expect(stu.status).toBe(404);
      expect(stu.body.error.code).toBe('USER_NOT_FOUND');
      expect((await api.post(`/admin/courses/${s.course.id}/teachers`, s.tok.admin, {})).status).toBe(400);
      // 移除
      expect((await api.del(`/admin/courses/${s.course.id}/teachers/${s.otherTeacher.id}`, s.tok.admin)).status).toBe(204);
      expect((await api.get(`/courses/${s.course.id}`, s.tok.otherTeacher)).status).toBe(404);
      const owner = await api.del(`/admin/courses/${s.course.id}/teachers/${s.owner.id}`, s.tok.admin);
      expect(owner.status).toBe(409);
      expect((await api.del(`/admin/courses/${s.course.id}/teachers/${s.otherTeacher.id}`, s.tok.admin)).status).toBe(404);
      expect(await ctx.prisma.courseMember.count({ where: { courseId: s.course.id, userId: s.admin.id } })).toBe(0);
    });
  });

  // ================================================================== 管理员前台隔离（规则 13）
  describe('管理员在前台永远不是课内成员', () => {
    it('即使数据库里有人给管理员塞了成员行，前台接口也按非成员处理（404 / 空列表）', async () => {
      const s = await scene(ctx);
      await addMember(ctx, s.course.id, s.admin.id, 'student'); // 脏数据
      expect((await api.get(`/courses/${s.course.id}`, s.tok.admin)).status).toBe(404);
      expect((await api.get('/courses', s.tok.admin)).body.data).toEqual([]);
      expect((await api.get(`/courses/${s.course.id}/members`, s.tok.admin)).status).toBe(404);
      expect((await api.get(`/courses/${s.course.id}/classes`, s.tok.admin)).status).toBe(404);
      expect((await api.get(`/courses/${s.course.id}/invite-code`, s.tok.admin)).status).toBe(404);
      expect((await api.patch(`/courses/${s.course.id}`, s.tok.admin, { name: '管理员前台改课' })).status).toBe(404);
    });
  });

  // ================================================================== 归档只读
  describe('归档课程对所有人只读', () => {
    it('不能加入、重置邀请码、增改删班级、调班、恢复成员（409 INVALID_STATE，或加入时统一 404）；仍可读', async () => {
      const s = await scene(ctx, 'archived');
      const cls = await ctx.prisma.class.create({ data: { courseId: s.course.id, name: '一班' } });
      await ctx.prisma.courseMember.create({
        data: { courseId: s.course.id, userId: s.outsider.id, role: 'student', deletedAt: new Date(), removalKind: 'removed' },
      });
      expect((await api.post('/courses/join', s.tok.otherTeacher, { inviteCode: s.course.joinCode })).status).toBe(403);
      expect((await api.post(`/courses/${s.course.id}/invite-code/reset`, s.tok.owner, {})).status).toBe(409);
      expect((await api.post(`/courses/${s.course.id}/classes`, s.tok.owner, { name: '二班' })).status).toBe(409);
      expect((await api.patch(`/classes/${cls.id}`, s.tok.owner, { name: '改名' })).status).toBe(409);
      expect((await api.del(`/classes/${cls.id}`, s.tok.owner)).status).toBe(409);
      expect((await api.patch(`/courses/${s.course.id}/members/${s.stu.id}`, s.tok.owner, { classId: cls.id })).status).toBe(409);
      const rs = await api.post(`/courses/${s.course.id}/members/${s.outsider.id}/restore`, s.tok.owner);
      expect(rs.status).toBe(409);
      expect(rs.body.error.code).toBe('INVALID_STATE');
      expect((await api.get(`/courses/${s.course.id}`, s.tok.stu)).status).toBe(200);
      expect((await api.get(`/courses/${s.course.id}/members`, s.tok.stu)).status).toBe(200);
      expect((await api.get(`/courses/${s.course.id}/classes`, s.tok.stu)).status).toBe(200);
      // 学生在归档课程上用有效码加入：与无效码同口径 400 INVITE_CODE_INVALID
      const j = await api.post('/courses/join', s.tok.outsider, { inviteCode: s.course.joinCode });
      expect(j.status).toBe(400);
      expect(j.body.error.code).toBe('INVITE_CODE_INVALID');
    });
  });
});
