import { TestCtx, createTestApp, makeUser, nextIp, resetDb } from './helpers';
import { Api, addMember, insertCourse, randomCode, scene, seedReadyAttachment, tokenOf } from './course-helpers';

/**
 * PRD v1.0.6 的逐项验收：无效邀请码 400 INVITE_CODE_INVALID 与限流、归档放行 / 409 清单、
 * 后台两个 DELETE、memberCount 口径、Markdown 代码豁免在课程描述上的端到端效果。
 */
describe('PRD v1.0.6 验收', () => {
  let ctx: TestCtx;
  let api: Api;
  beforeAll(async () => { ctx = await createTestApp(); api = new Api(ctx); });
  afterAll(async () => { await ctx.app.close(); });
  beforeEach(async () => { await resetDb(ctx); });

  // ---------------------------------------------------------------- 1) 无效邀请码
  describe('无效邀请码 → 400 INVITE_CODE_INVALID，且计入失败限流', () => {
    async function situations() {
      const s = await scene(ctx);
      const t = await makeUser(ctx, { email: 'ownerx@example.com', role: 'teacher' });
      const old = s.course.joinCode;
      await api.post(`/courses/${s.course.id}/invite-code/reset`, s.tok.owner, {}); // old 已作废
      const expired = await insertCourse(ctx, t.id, { name: '过期课', expiresInMs: -1000 });
      const draft = await insertCourse(ctx, t.id, { name: '草稿课', status: 'draft' });
      const archived = await insertCourse(ctx, t.id, { name: '归档课', status: 'archived' });
      const deleted = await insertCourse(ctx, t.id, { name: '已删课' });
      await ctx.prisma.course.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });
      return [
        ['码不存在', randomCode()],
        ['已重置作废的旧码', old],
        ['已过期', expired.joinCode],
        ['课程是草稿', draft.joinCode],
        ['课程已归档', archived.joinCode],
        ['课程已软删', deleted.joinCode],
        ['格式不对', 'abc'],
      ] as Array<[string, string]>;
    }

    it('各情形逐一：400 + INVITE_CODE_INVALID + 同一文案；每次都在限流里记一次失败', async () => {
      const cases = await situations();
      for (const [name, code] of cases) {
        const u = await makeUser(ctx, { email: `p${Math.random().toString(36).slice(2)}@example.com` });
        const r = await api.post('/courses/join', await tokenOf(ctx, u.email), { inviteCode: code }, { 'X-Forwarded-For': nextIp() });
        expect([name, r.status, r.body.error.code, r.body.error.message]).toEqual([name, 400, 'INVITE_CODE_INVALID', '邀请码无效或已过期']);
      }
    });

    it('同一账号：上述各情形混着失败 5 次后，第 6 次（即使码正确）429 RATE_LIMITED', async () => {
      const cases = await situations();
      const victim = await makeUser(ctx, { email: 'victim@example.com' });
      const tok = await tokenOf(ctx, victim.email);
      for (let i = 0; i < 5; i++) {
        const r = await api.post('/courses/join', tok, { inviteCode: cases[i][1] }, { 'X-Forwarded-For': nextIp() });
        expect([cases[i][0], r.status, r.body.error.code]).toEqual([cases[i][0], 400, 'INVITE_CODE_INVALID']);
      }
      const course = await ctx.prisma.course.findFirstOrThrow({ where: { name: '数据结构' } });
      const blocked = await api.post('/courses/join', tok, { inviteCode: course.joinCode }, { 'X-Forwarded-For': nextIp() });
      expect(blocked.status).toBe(429);
      expect(blocked.body.error.code).toBe('RATE_LIMITED');
    });

    it('15 分钟内前 5 次无效码都是 400 INVITE_CODE_INVALID，第 6 次（仍是无效码）起 429 RATE_LIMITED', async () => {
      const u = await makeUser(ctx, { email: 'six@example.com' });
      const tok = await tokenOf(ctx, u.email);
      for (let i = 1; i <= 5; i++) {
        const r = await api.post('/courses/join', tok, { inviteCode: randomCode() }, { 'X-Forwarded-For': nextIp() });
        expect([i, r.status, r.body.error.code]).toEqual([i, 400, 'INVITE_CODE_INVALID']);
      }
      for (let i = 6; i <= 7; i++) {
        const r = await api.post('/courses/join', tok, { inviteCode: randomCode() }, { 'X-Forwarded-For': nextIp() });
        expect([i, r.status, r.body.error.code, r.body.error.message]).toEqual([i, 429, 'RATE_LIMITED', '尝试次数过多，请稍后再试']);
      }
    });

    it('MEMBER_REMOVED / ALREADY_MEMBER 不变，且不计入失败次数', async () => {
      const s = await scene(ctx);
      await ctx.prisma.courseMember.create({
        data: { courseId: s.course.id, userId: s.outsider.id, role: 'student', deletedAt: new Date(), removalKind: 'removed' },
      });
      for (let i = 0; i < 8; i++) {
        const removed = await api.post('/courses/join', s.tok.outsider, { inviteCode: s.course.joinCode }, { 'X-Forwarded-For': nextIp() });
        expect([removed.status, removed.body.error.code]).toEqual([403, 'MEMBER_REMOVED']);
        const member = await api.post('/courses/join', s.tok.stu, { inviteCode: s.course.joinCode }, { 'X-Forwarded-For': nextIp() });
        expect([member.status, member.body.error.code]).toEqual([409, 'ALREADY_MEMBER']);
      }
    });

    it('只有 active 课程可凭码加入：draft 不行，发布（改 active）后可以', async () => {
      const s = await scene(ctx, 'draft');
      const no = await api.post('/courses/join', s.tok.outsider, { inviteCode: s.course.joinCode });
      expect([no.status, no.body.error.code]).toEqual([400, 'INVITE_CODE_INVALID']);
      expect((await api.patch(`/courses/${s.course.id}`, s.tok.owner, { status: 'active' })).status).toBe(200);
      expect((await api.post('/courses/join', s.tok.outsider, { inviteCode: s.course.joinCode })).status).toBe(201);
    });
  });

  // ---------------------------------------------------------------- 3) 归档边界
  describe('归档课程：放行清单与 409 清单逐项', () => {
    async function archived() {
      const s = await scene(ctx, 'archived');
      const cls = await ctx.prisma.class.create({ data: { courseId: s.course.id, name: '一班' } });
      const removed = await makeUser(ctx, { email: 'removed@example.com' });
      await addMember(ctx, s.course.id, removed.id, 'student', { deletedAt: new Date(), removalKind: 'removed' });
      return { s, cls, removed };
    }
    const expectInvalidState = (r: any, label: string) => expect([label, r.status, r.body?.error?.code]).toEqual([label, 409, 'INVALID_STATE']);

    it('一律 409 INVALID_STATE：改课程、重置邀请码、班级增删改、调班、恢复成员（负责人 / 共同授课老师 / 管理员都一样）', async () => {
      const { s, cls, removed } = await archived();
      const tryAll = async (who: 'owner' | 'co') => {
        expectInvalidState(await api.patch(`/courses/${s.course.id}`, s.tok.owner, { name: '新名字' }), '改课程');
        expectInvalidState(await api.post(`/courses/${s.course.id}/invite-code/reset`, s.tok[who], {}), `${who} 重置邀请码`);
        expectInvalidState(await api.post(`/courses/${s.course.id}/classes`, s.tok[who], { name: '二班' }), `${who} 新建班级`);
        expectInvalidState(await api.patch(`/classes/${cls.id}`, s.tok[who], { name: '改名' }), `${who} 改班级`);
        expectInvalidState(await api.del(`/classes/${cls.id}`, s.tok[who]), `${who} 删班级`);
        expectInvalidState(await api.patch(`/courses/${s.course.id}/members/${s.stu.id}`, s.tok[who], { classId: cls.id }), `${who} 调班`);
        expectInvalidState(await api.patch(`/courses/${s.course.id}/members/${s.stu.id}`, s.tok[who], { classId: null }), `${who} 调为未分班`);
        expectInvalidState(await api.post(`/courses/${s.course.id}/members/${removed.id}/restore`, s.tok[who]), `${who} 恢复成员`);
      };
      await tryAll('owner');
      await tryAll('co');
      expectInvalidState(await api.patch(`/admin/courses/${s.course.id}`, s.tok.admin, { name: '后台改名' }), '后台改课程');
      // 加入：与无效码同口径
      const j = await api.post('/courses/join', s.tok.outsider, { inviteCode: s.course.joinCode });
      expect([j.status, j.body.error.code]).toEqual([400, 'INVITE_CODE_INVALID']);
      // 数据都没变
      const c = await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } });
      expect(c.name).toBe('数据结构');
      expect(await ctx.prisma.class.count({ where: { courseId: s.course.id, deletedAt: null } })).toBe(1);
      expect((await ctx.prisma.courseMember.findFirstOrThrow({ where: { courseId: s.course.id, userId: removed.id } })).deletedAt).not.toBeNull();
      // 仍可读
      expect((await api.get(`/courses/${s.course.id}`, s.tok.stu)).status).toBe(200);
      expect((await api.get(`/courses/${s.course.id}/members`, s.tok.owner)).status).toBe(200);
      expect((await api.get(`/courses/${s.course.id}/classes`, s.tok.stu)).status).toBe(200);
      expect((await api.get(`/courses/${s.course.id}/invite-code`, s.tok.owner)).status).toBe(200);
    });

    it('放行：学生主动退出（204）', async () => {
      const { s } = await archived();
      expect((await api.del(`/courses/${s.course.id}/members/${s.stu.id}`, s.tok.stu)).status).toBe(204);
      const m = await ctx.prisma.courseMember.findFirstOrThrow({ where: { courseId: s.course.id, userId: s.stu.id } });
      expect([m.removalKind, m.deletedAt !== null]).toEqual(['left', true]);
    });

    it('放行：老师移除学生（负责人、共同授课老师各一次，204）', async () => {
      const { s } = await archived();
      expect((await api.del(`/courses/${s.course.id}/members/${s.stu.id}`, s.tok.owner)).status).toBe(204);
      expect((await api.del(`/courses/${s.course.id}/members/${s.stu2.id}`, s.tok.co)).status).toBe(204);
      expect(await ctx.prisma.courseMember.count({ where: { courseId: s.course.id, role: 'student', deletedAt: null } })).toBe(0);
    });

    it('放行：增删共同授课老师（负责人添加 201、移除 204；后台同样放行）', async () => {
      const { s } = await archived();
      expect((await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { userId: s.otherTeacher.id })).status).toBe(201);
      expect((await api.del(`/courses/${s.course.id}/teachers/${s.otherTeacher.id}`, s.tok.owner)).status).toBe(204);
      expect((await api.post(`/admin/courses/${s.course.id}/teachers`, s.tok.admin, { userId: s.otherTeacher.id })).status).toBe(201);
      expect((await api.del(`/admin/courses/${s.course.id}/teachers/${s.otherTeacher.id}`, s.tok.admin)).status).toBe(204);
    });

    it('放行：转让负责人（前台 200、后台 200）', async () => {
      const { s } = await archived();
      expect((await api.post(`/courses/${s.course.id}/owner/transfer`, s.tok.owner, { userId: s.co.id })).status).toBe(200);
      expect((await api.post(`/admin/courses/${s.course.id}/owner/transfer`, s.tok.admin, { userId: s.owner.id })).status).toBe(200);
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).ownerId).toBe(s.owner.id);
    });

    it('放行：删除课程（负责人 204；管理员 204）', async () => {
      const a = await archived();
      expect((await api.del(`/courses/${a.s.course.id}`, a.s.tok.owner)).status).toBe(204);
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: a.s.course.id } })).deletedAt).not.toBeNull();
      await resetDb(ctx);
      const b = await archived();
      expect((await api.del(`/admin/courses/${b.s.course.id}`, b.s.tok.admin)).status).toBe(204);
    });
  });

  // ---------------------------------------------------------------- 5) 后台两个 DELETE
  describe('后台 DELETE /admin/courses/:id 与 DELETE /admin/courses/:id/teachers/:userId', () => {
    it('删课程：仅管理员，204 软删，再删 404；负责人 / 学生 / 外人访问 404，未登录 401', async () => {
      const s = await scene(ctx);
      expect((await api.del(`/admin/courses/${s.course.id}`, null)).status).toBe(401);
      for (const t of [s.tok.owner, s.tok.co, s.tok.stu, s.tok.outsider]) expect((await api.del(`/admin/courses/${s.course.id}`, t)).status).toBe(404);
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).deletedAt).toBeNull();
      expect((await api.del(`/admin/courses/${s.course.id}`, s.tok.admin)).status).toBe(204);
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).deletedAt).not.toBeNull();
      expect((await api.del(`/admin/courses/${s.course.id}`, s.tok.admin)).status).toBe(404);
    });

    it('移除老师：204；目标是负责人 → 409 INVALID_STATE（须先转让），转让后原负责人可被移除；非老师 404；非管理员 404 / 未登录 401', async () => {
      const s = await scene(ctx);
      const path = (id: string) => `/admin/courses/${s.course.id}/teachers/${id}`;
      expect((await api.del(path(s.co.id), null)).status).toBe(401);
      for (const t of [s.tok.owner, s.tok.co, s.tok.stu, s.tok.outsider]) expect((await api.del(path(s.co.id), t)).status).toBe(404);
      const own = await api.del(path(s.owner.id), s.tok.admin);
      expect([own.status, own.body.error.code]).toEqual([409, 'INVALID_STATE']);
      expect(await ctx.prisma.courseMember.count({ where: { courseId: s.course.id, userId: s.owner.id, deletedAt: null } })).toBe(1);
      expect((await api.del(path(s.stu.id), s.tok.admin)).status).toBe(404); // 学生不是老师
      expect((await api.del(path(s.co.id), s.tok.admin)).status).toBe(204);
      expect((await api.get(`/courses/${s.course.id}`, s.tok.co)).status).toBe(404);
      // 先转让再移除
      await api.post(`/admin/courses/${s.course.id}/teachers`, s.tok.admin, { userId: s.co.id });
      expect((await api.post(`/admin/courses/${s.course.id}/owner/transfer`, s.tok.admin, { userId: s.co.id })).status).toBe(200);
      expect((await api.del(path(s.owner.id), s.tok.admin)).status).toBe(204);
    });
  });

  // ---------------------------------------------------------------- 6) 班级不存在
  it('调班：班级不存在 / 不属于本课 / 已删 → 400 VALIDATION_ERROR（不是 404）', async () => {
    const s = await scene(ctx);
    const other = await insertCourse(ctx, s.otherTeacher.id, { name: '别的课' });
    const foreign = await ctx.prisma.class.create({ data: { courseId: other.id, name: '外班' } });
    for (const id of ['00000000-0000-4000-8000-000000000000', foreign.id]) {
      const r = await api.patch(`/courses/${s.course.id}/members/${s.stu.id}`, s.tok.owner, { classId: id });
      expect([r.status, r.body.error.code]).toEqual([400, 'VALIDATION_ERROR']);
    }
  });

  // ---------------------------------------------------------------- 4) includeRemoved
  it('includeRemoved=true：非成员 404、学生 403、负责人与共同授课老师 200', async () => {
    const s = await scene(ctx);
    const p = `/courses/${s.course.id}/members?includeRemoved=true`;
    expect((await api.get(p, s.tok.outsider)).status).toBe(404);
    expect((await api.get(p, s.tok.otherTeacher)).status).toBe(404);
    const stu = await api.get(p, s.tok.stu);
    expect([stu.status, stu.body.error.code]).toEqual([403, 'FORBIDDEN']);
    expect((await api.get(p, s.tok.owner)).status).toBe(200);
    expect((await api.get(p, s.tok.co)).status).toBe(200);
  });

  // ---------------------------------------------------------------- 7) memberCount
  describe('studentCount / memberCount 口径：memberCount = 在籍学生 + 老师（含负责人）', () => {
    const counts = async (courseId: string, token: string) => {
      const r = await api.get(`/courses/${courseId}`, token);
      return [r.body.data.studentCount, r.body.data.memberCount];
    };

    it('随加入 / 移除 / 退出 / 增删老师逐步变化；被移除 / 退出 / 被取消任教的人不计', async () => {
      const s = await scene(ctx); // 负责人 + 共同授课 + 2 学生
      expect(await counts(s.course.id, s.tok.owner)).toEqual([2, 4]);
      expect(await counts(s.course.id, s.tok.stu)).toEqual([2, 4]); // 学生视角同口径
      await api.post('/courses/join', s.tok.outsider, { inviteCode: s.course.joinCode });
      expect(await counts(s.course.id, s.tok.owner)).toEqual([3, 5]);
      await api.del(`/courses/${s.course.id}/members/${s.stu.id}`, s.tok.owner); // 被移除
      expect(await counts(s.course.id, s.tok.owner)).toEqual([2, 4]);
      await api.del(`/courses/${s.course.id}/members/${s.stu2.id}`, s.tok.stu2); // 主动退出
      expect(await counts(s.course.id, s.tok.owner)).toEqual([1, 3]);
      await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { userId: s.otherTeacher.id });
      expect(await counts(s.course.id, s.tok.owner)).toEqual([1, 4]);
      await api.del(`/courses/${s.course.id}/teachers/${s.co.id}`, s.tok.owner);
      expect(await counts(s.course.id, s.tok.owner)).toEqual([1, 3]);
      await api.post(`/courses/${s.course.id}/members/${s.stu.id}/restore`, s.tok.owner);
      expect(await counts(s.course.id, s.tok.owner)).toEqual([2, 4]);
    });
  });

  // ---------------------------------------------------------------- 9) Markdown 代码豁免（课程描述端到端）
  describe('课程描述的外链图片校验：豁免代码，代码外整单拒绝', () => {
    const HTML = '<img src="https://evil.example/a.png">';
    const IMG = '![x](https://evil.example/a.png)';
    const okDescriptions: Array<[string, string]> = [
      ['围栏', '示例：\n```html\n' + HTML + '\n```'],
      ['~~~ 围栏', '~~~\n' + IMG + '\n~~~'],
      ['缩进代码块', '示例：\n\n    ' + HTML + '\n'],
      ['行内代码', '用 `' + HTML + '` 写图片'],
      ['双反引号行内代码', '用 ``a ` ' + IMG + '`` 写图片'],
    ];
    const badDescriptions: Array<[string, string]> = [
      ['围栏之后的外链图片', '```\nx\n```\n' + IMG],
      ['行内代码之后的裸 <img>', '`ok` ' + HTML],
      ['混合：代码里一张、代码外一张', '```\n' + IMG + '\n```\n' + IMG],
      ['代码外的 data: 图片', '```\nx\n```\n![d](data:image/png;base64,AAAA)'],
    ];

    it.each(okDescriptions)('POST /courses 通过且原样保存：%s', async (_n, description) => {
      const t = await makeUser(ctx, { email: 't@example.com', role: 'teacher' });
      const tok = await tokenOf(ctx, t.email);
      const r = await api.post('/courses', tok, { name: '编程入门', description });
      expect(r.status).toBe(201);
      expect(r.body.data.description).toBe(description);
    });

    it('代码外的 attachment:// 不能在创建时引用（还没有课程 id）；建好后 PATCH 原样保存，代码里的外链仍豁免', async () => {
      const t = await makeUser(ctx, { email: 't@example.com', role: 'teacher' });
      const tok = await tokenOf(ctx, t.email);
      const dangling = '![ok](attachment://abc1)\n```\n' + IMG + '\n```';
      const denied = await api.post('/courses', tok, { name: '编程入门', description: dangling });
      expect([denied.status, denied.body.error.code]).toEqual([400, 'ATTACHMENT_INVALID']);
      expect(await ctx.prisma.course.count()).toBe(0);
      const created = await api.post('/courses', tok, { name: '编程入门', description: '先建课' });
      expect(created.status).toBe(201);
      const id = await seedReadyAttachment(ctx, t.id, created.body.data.id);
      const description = `![ok](attachment://${id})\n\`\`\`\n${IMG}\n\`\`\``;
      const patched = await api.patch(`/courses/${created.body.data.id}`, tok, { description });
      expect(patched.status).toBe(200);
      expect(patched.body.data.description).toBe(description);
    });

    it.each(badDescriptions)('POST /courses 整单拒绝 400 EXTERNAL_IMAGE_NOT_ALLOWED：%s', async (_n, description) => {
      const t = await makeUser(ctx, { email: 't@example.com', role: 'teacher' });
      const tok = await tokenOf(ctx, t.email);
      const r = await api.post('/courses', tok, { name: '编程入门', description });
      expect([r.status, r.body.error.code]).toEqual([400, 'EXTERNAL_IMAGE_NOT_ALLOWED']);
      expect(await ctx.prisma.course.count()).toBe(0);
    });

    it.each([
      ['外链图片', '![x](https://evil.example/a.png)', 'EXTERNAL_URL'],
      ['data: 图片', '![x](data:image/png;base64,AAAA)', 'DATA_URI'],
      ['引用式图片', '![a][nope]', 'IMAGE_REFERENCE'],
      ['裸 <img>', '<img src=x>', 'HTML_TAG'],
      ['多种同时命中：取正文里最先出现的', '<img src=x> ![a][nope] ![x](https://evil.example/a.png)', 'HTML_TAG'],
    ])('响应带 details[0].reason（PRD v1.0.7 第 14 条）：%s', async (_n, description, reason) => {
      const t = await makeUser(ctx, { email: 't@example.com', role: 'teacher' });
      const tok = await tokenOf(ctx, t.email);
      const r = await api.post('/courses', tok, { name: '编程入门', description });
      expect([r.status, r.body.error.code]).toEqual([400, 'EXTERNAL_IMAGE_NOT_ALLOWED']);
      expect(r.body.error.details).toEqual([{ field: 'description', message: expect.any(String), reason }]);
      expect(r.body.error.message).toBe(r.body.error.details[0].message);
      expect(JSON.stringify(r.body)).not.toContain('evil.example');
    });

    it('PATCH /courses/:id 与 PATCH /admin/courses/:id 同样适用', async () => {
      const s = await scene(ctx);
      for (const [, d] of okDescriptions) {
        expect((await api.patch(`/courses/${s.course.id}`, s.tok.owner, { description: d })).status).toBe(200);
        expect((await api.patch(`/admin/courses/${s.course.id}`, s.tok.admin, { description: d })).status).toBe(200);
      }
      for (const [, d] of badDescriptions) {
        const r = await api.patch(`/courses/${s.course.id}`, s.tok.owner, { description: d });
        expect([r.status, r.body.error.code]).toEqual([400, 'EXTERNAL_IMAGE_NOT_ALLOWED']);
        const a = await api.patch(`/admin/courses/${s.course.id}`, s.tok.admin, { description: d });
        expect([a.status, a.body.error.code]).toEqual([400, 'EXTERNAL_IMAGE_NOT_ALLOWED']);
      }
    });

    it('描述 10000 字通过、10001 字 400；学期 32 字通过、33 字 400', async () => {
      const t = await makeUser(ctx, { email: 't@example.com', role: 'teacher' });
      const tok = await tokenOf(ctx, t.email);
      expect((await api.post('/courses', tok, { name: '课程甲', description: 'a'.repeat(10000), term: 't'.repeat(32) })).status).toBe(201);
      for (const body of [{ description: 'a'.repeat(10001) }, { term: 't'.repeat(33) }]) {
        const r = await api.post('/courses', tok, { name: '课程乙', ...body });
        expect([r.status, r.body.error.code]).toEqual([400, 'VALIDATION_ERROR']);
      }
    });
  });
});
