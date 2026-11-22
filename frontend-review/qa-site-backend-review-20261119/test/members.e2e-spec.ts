import { TestCtx, createTestApp, makeUser, resetDb } from './helpers';
import { Api, Scene, addMember, insertCourse, scene, tokenOf } from './course-helpers';

describe('课程成员 / 班级 / 共同授课老师 / 转让负责人', () => {
  let ctx: TestCtx;
  let api: Api;
  beforeAll(async () => { ctx = await createTestApp(); api = new Api(ctx); });
  afterAll(async () => { await ctx.app.close(); });
  beforeEach(async () => { await resetDb(ctx); });

  const NIL = '00000000-0000-4000-8000-000000000000';
  const members = (s: Scene, tok: string, qs = '') => api.get(`/courses/${s.course.id}/members${qs}`, tok);
  const state = (s: Scene, userId: string) =>
    ctx.prisma.courseMember.findMany({ where: { courseId: s.course.id, userId } });

  /** 在 scene 之上再造：已被移除的学生、主动退出的学生 */
  async function withLeavers(s: Scene) {
    const removed = await makeUser(ctx, { email: 'removed@example.com', displayName: '被移除者' });
    const left = await makeUser(ctx, { email: 'left@example.com', displayName: '已退出者' });
    await addMember(ctx, s.course.id, removed.id, 'student', { deletedAt: new Date(), removalKind: 'removed' });
    await addMember(ctx, s.course.id, left.id, 'student', { deletedAt: new Date(), removalKind: 'left' });
    return { removed, left, tokRemoved: await tokenOf(ctx, 'removed@example.com'), tokLeft: await tokenOf(ctx, 'left@example.com') };
  }

  // ================================================================== GET members
  describe('GET /courses/:id/members', () => {
    it('默认只返回在籍成员；老师看得到邮箱，学生看不到；字段 status / removalKind / deletedAt', async () => {
      const s = await scene(ctx);
      await withLeavers(s);
      const t = await members(s, s.tok.owner);
      expect(t.status).toBe(200);
      expect(t.body.meta).toEqual({ page: 1, pageSize: 20, total: 4 });
      const byName = Object.fromEntries(t.body.data.map((m: any) => [m.user.displayName, m]));
      expect(Object.keys(byName).sort()).toEqual(['共同授课', '学生乙', '学生甲', '负责人'].sort());
      expect(byName['负责人']).toMatchObject({ role: 'owner', status: 'active', removalKind: null, deletedAt: null });
      expect(byName['共同授课'].role).toBe('teacher');
      expect(byName['学生甲']).toMatchObject({ role: 'student', classId: null, status: 'active' });
      expect(byName['学生甲'].user.email).toBe('stu@example.com');
      expect(byName['学生甲'].user.role).toBe('student');
      // 教师在前
      expect(['owner', 'teacher']).toContain(t.body.data[0].role);

      const st = await members(s, s.tok.stu);
      expect(st.status).toBe(200);
      expect(st.body.data).toHaveLength(4);
      expect(JSON.stringify(st.body)).not.toMatch(/@example\.com/);
      expect(st.body.data.every((m: any) => m.user.email === undefined)).toBe(true);
    });

    it('includeRemoved=true：额外包含被老师移除的学生，不含主动退出者；带 status=removed / removalKind / deletedAt', async () => {
      const s = await scene(ctx);
      const x = await withLeavers(s);
      for (const tok of [s.tok.owner, s.tok.co]) {
        const r = await members(s, tok, '?includeRemoved=true');
        expect(r.status).toBe(200);
        expect(r.body.meta.total).toBe(5);
        const rem = r.body.data.find((m: any) => m.user.id === x.removed.id);
        expect(rem).toMatchObject({ status: 'removed', removalKind: 'removed', role: 'student' });
        expect(typeof rem.deletedAt).toBe('string');
        expect(r.body.data.find((m: any) => m.user.id === x.left.id)).toBeUndefined();
      }
      const off = await members(s, s.tok.owner, '?includeRemoved=false');
      expect(off.body.meta.total).toBe(4);
    });

    it('includeRemoved=true：学生 403 FORBIDDEN；非本课成员 / 管理员前台 404；未登录 401', async () => {
      const s = await scene(ctx);
      const st = await members(s, s.tok.stu, '?includeRemoved=true');
      expect(st.status).toBe(403);
      expect(st.body.error.code).toBe('FORBIDDEN');
      for (const t of [s.tok.outsider, s.tok.otherTeacher, s.tok.admin]) {
        expect((await members(s, t, '?includeRemoved=true')).status).toBe(404);
        expect((await members(s, t)).status).toBe(404);
      }
      expect((await members(s, '')).status).toBe(401);
      expect((await members(s, s.tok.owner, '?includeRemoved=maybe')).status).toBe(400);
    });

    it('被移除 / 主动退出的学生自己不能再看成员列表（404）', async () => {
      const s = await scene(ctx);
      const x = await withLeavers(s);
      expect((await members(s, x.tokRemoved)).status).toBe(404);
      expect((await members(s, x.tokLeft)).status).toBe(404);
    });

    it('role / classId（含 none）/ q / 分页筛选，includeRemoved 时筛选范围覆盖已移除学生', async () => {
      const s = await scene(ctx);
      const x = await withLeavers(s);
      const c1 = await ctx.prisma.class.create({ data: { courseId: s.course.id, name: '一班' } });
      await ctx.prisma.courseMember.updateMany({ where: { userId: s.stu.id }, data: { classId: c1.id } });
      await ctx.prisma.courseMember.updateMany({ where: { userId: x.removed.id }, data: { classId: c1.id } });
      const names = async (qs: string) => (await members(s, s.tok.owner, qs)).body.data.map((m: any) => m.user.displayName).sort();
      expect(await names('?role=owner')).toEqual(['负责人']);
      expect(await names('?role=teacher')).toEqual(['共同授课']);
      expect(await names('?role=student')).toEqual(['学生乙', '学生甲'].sort());
      expect(await names(`?classId=${c1.id}`)).toEqual(['学生甲']);
      expect(await names(`?classId=${c1.id}&includeRemoved=true`)).toEqual(['学生甲', '被移除者'].sort());
      expect(await names('?classId=none&role=student')).toEqual(['学生乙']);
      expect(await names('?classId=unassigned&role=student')).toEqual(['学生乙']);
      expect(await names('?q=学生甲')).toEqual(['学生甲']);
      expect(await names('?q=stu2@')).toEqual(['学生乙']); // 老师可按邮箱搜
      const stuQ = await members(s, s.tok.stu, '?q=stu2@');
      expect(stuQ.body.data).toEqual([]); // 学生不能借搜索探测邮箱
      const p = await members(s, s.tok.owner, '?pageSize=2&page=2');
      expect(p.body.data).toHaveLength(2);
      expect(p.body.meta).toEqual({ page: 2, pageSize: 2, total: 4 });
      expect((await members(s, s.tok.owner, '?classId=zzz')).status).toBe(400);
      expect((await members(s, s.tok.owner, '?role=boss')).status).toBe(400);
    });
  });

  // ================================================================== DELETE member
  describe('DELETE /courses/:id/members/:userId（移除学生 / 学生退出）', () => {
    it('负责人与共同授课老师可移除学生：204，removal_kind=removed，发一条通用不可点击通知，之后凭码不能再加入', async () => {
      const s = await scene(ctx);
      for (const [tok, stu] of [[s.tok.owner, s.stu], [s.tok.co, s.stu2]] as const) {
        const r = await api.del(`/courses/${s.course.id}/members/${stu.id}`, tok);
        expect(r.status).toBe(204);
        const [m] = await state(s, stu.id);
        expect(m.deletedAt).not.toBeNull();
        expect(m.removalKind).toBe('removed');
        const notes = await ctx.prisma.notification.findMany({ where: { recipientId: stu.id } });
        expect(notes).toHaveLength(1);
        expect(notes[0]).toMatchObject({ type: 'member_removed', courseId: s.course.id });
        expect(JSON.stringify(notes[0].payload)).not.toContain('数据结构');
        expect((await api.get(`/courses/${s.course.id}`, stu === s.stu ? s.tok.stu : s.tok.stu2)).status).toBe(404);
      }
      const j = await api.post('/courses/join', s.tok.stu, { inviteCode: s.course.joinCode });
      expect(j.status).toBe(403);
      expect(j.body.error.code).toBe('MEMBER_REMOVED');
    });

    it('学生主动退出：204，removal_kind=left，不发通知，退出后看不到课程', async () => {
      const s = await scene(ctx);
      const r = await api.del(`/courses/${s.course.id}/members/${s.stu.id}`, s.tok.stu);
      expect(r.status).toBe(204);
      const [m] = await state(s, s.stu.id);
      expect(m).toMatchObject({ removalKind: 'left' });
      expect(m.deletedAt).not.toBeNull();
      expect(await ctx.prisma.notification.count({ where: { recipientId: s.stu.id } })).toBe(0);
      expect((await api.get(`/courses/${s.course.id}`, s.tok.stu)).status).toBe(404);
      // 再退一次 404（已不在籍）
      expect((await api.del(`/courses/${s.course.id}/members/${s.stu.id}`, s.tok.stu)).status).toBe(404);
    });

    it('学生不能移除别人（404）；非本课成员 / 管理员前台 404；未登录 401；成员关系不变', async () => {
      const s = await scene(ctx);
      for (const t of [s.tok.stu, s.tok.outsider, s.tok.otherTeacher, s.tok.admin]) {
        expect((await api.del(`/courses/${s.course.id}/members/${s.stu2.id}`, t)).status).toBe(404);
      }
      expect((await api.del(`/courses/${s.course.id}/members/${s.stu2.id}`, null)).status).toBe(401);
      expect((await state(s, s.stu2.id))[0].deletedAt).toBeNull();
    });

    it('负责人不能被移除或退出（409 INVALID_STATE，须先转让），共同授课老师不能移除负责人；课程不会零老师', async () => {
      const s = await scene(ctx);
      const self = await api.del(`/courses/${s.course.id}/members/${s.owner.id}`, s.tok.owner);
      expect(self.status).toBe(409);
      expect(self.body.error.code).toBe('INVALID_STATE');
      const byCo = await api.del(`/courses/${s.course.id}/members/${s.owner.id}`, s.tok.co);
      expect(byCo.status).toBe(409);
      expect((await state(s, s.owner.id))[0].deletedAt).toBeNull();
    });

    it('共同授课老师可主动退出任教（权限立即失效）；不能经成员接口移除其它老师（403）；不存在的成员 404', async () => {
      const s = await scene(ctx);
      const co2 = await makeUser(ctx, { email: 'co2@example.com', role: 'teacher' });
      await addMember(ctx, s.course.id, co2.id, 'teacher');
      const viaMembers = await api.del(`/courses/${s.course.id}/members/${co2.id}`, s.tok.owner);
      expect(viaMembers.status).toBe(403);
      expect((await api.del(`/courses/${s.course.id}/members/${NIL}`, s.tok.owner)).status).toBe(404);
      expect((await api.del(`/courses/${s.course.id}/members/xyz`, s.tok.owner)).status).toBe(404);
      const leave = await api.del(`/courses/${s.course.id}/members/${s.co.id}`, s.tok.co);
      expect(leave.status).toBe(204);
      expect((await api.get(`/courses/${s.course.id}`, s.tok.co)).status).toBe(404);
      expect((await api.get(`/courses/${s.course.id}/invite-code`, s.tok.co)).status).toBe(404);
    });
  });

  // ================================================================== restore
  describe('POST /courses/:id/members/:userId/restore', () => {
    it('负责人 / 共同授课老师恢复被移除的学生：200，直接在籍，无需邀请码；原班级仍在则保留', async () => {
      const s = await scene(ctx);
      const x = await withLeavers(s);
      const cls = await ctx.prisma.class.create({ data: { courseId: s.course.id, name: '一班' } });
      await ctx.prisma.courseMember.updateMany({ where: { userId: x.removed.id }, data: { classId: cls.id } });
      const r = await api.post(`/courses/${s.course.id}/members/${x.removed.id}/restore`, s.tok.co);
      expect(r.status).toBe(200);
      expect(r.body.data).toMatchObject({ role: 'student', classId: cls.id, status: 'active', removalKind: null, deletedAt: null });
      expect(r.body.data.user.id).toBe(x.removed.id);
      const rows = await state(s, x.removed.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ deletedAt: null, removalKind: null });
      expect((await api.get(`/courses/${s.course.id}`, x.tokRemoved)).status).toBe(200);
      // 恢复后再恢复一次：已在籍 → 409
      const again = await api.post(`/courses/${s.course.id}/members/${x.removed.id}/restore`, s.tok.owner);
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('INVALID_STATE');
    });

    it('原班级已被删除则恢复后置空', async () => {
      const s = await scene(ctx);
      const x = await withLeavers(s);
      const cls = await ctx.prisma.class.create({ data: { courseId: s.course.id, name: '一班' } });
      await ctx.prisma.courseMember.updateMany({ where: { userId: x.removed.id }, data: { classId: cls.id } });
      await ctx.prisma.class.update({ where: { id: cls.id }, data: { deletedAt: new Date() } });
      const r = await api.post(`/courses/${s.course.id}/members/${x.removed.id}/restore`, s.tok.owner);
      expect(r.status).toBe(200);
      expect(r.body.data.classId).toBeNull();
    });

    it('目标仍在籍或主动退出 → 409 INVALID_STATE，成员关系不变；查无此人 404', async () => {
      const s = await scene(ctx);
      const x = await withLeavers(s);
      for (const id of [s.stu.id, x.left.id]) {
        const r = await api.post(`/courses/${s.course.id}/members/${id}/restore`, s.tok.owner);
        expect(r.status).toBe(409);
        expect(r.body.error.code).toBe('INVALID_STATE');
      }
      expect((await state(s, s.stu.id))[0].deletedAt).toBeNull();
      expect((await state(s, x.left.id))[0]).toMatchObject({ removalKind: 'left' });
      expect((await api.post(`/courses/${s.course.id}/members/${NIL}/restore`, s.tok.owner)).status).toBe(404);
    });

    it('未登录 401；本课学生 / 非本课老师 / 管理员前台 / 被移除者本人 → 404 NOT_FOUND，成员关系不变', async () => {
      const s = await scene(ctx);
      const x = await withLeavers(s);
      const path = `/courses/${s.course.id}/members/${x.removed.id}/restore`;
      expect((await api.post(path, null)).status).toBe(401);
      for (const t of [s.tok.stu, s.tok.otherTeacher, s.tok.admin, s.tok.outsider, x.tokRemoved]) {
        const r = await api.post(path, t);
        expect(r.status).toBe(404);
        expect(r.body.error.code).toBe('NOT_FOUND');
      }
      expect((await state(s, x.removed.id))[0]).toMatchObject({ removalKind: 'removed' });
      expect((await state(s, x.removed.id))[0].deletedAt).not.toBeNull();
    });

    it('并发恢复同一成员：恰好一个 200，其余 409，仍只有一条在籍行', async () => {
      const s = await scene(ctx);
      const x = await withLeavers(s);
      const rs = await Promise.all(
        Array.from({ length: 5 }, (_, i) => api.post(`/courses/${s.course.id}/members/${x.removed.id}/restore`, i % 2 ? s.tok.owner : s.tok.co)),
      );
      expect(rs.filter((r) => r.status === 200)).toHaveLength(1);
      expect(rs.filter((r) => r.status === 409)).toHaveLength(4);
      expect(await ctx.prisma.courseMember.count({ where: { courseId: s.course.id, userId: x.removed.id, deletedAt: null } })).toBe(1);
    });
  });

  // ================================================================== 调班
  describe('PATCH /courses/:id/members/:userId（调班）', () => {
    it('调入班级 / 换班 / 置为未分班；一个学生一门课只有一个班；返回成员对象', async () => {
      const s = await scene(ctx);
      const c1 = await ctx.prisma.class.create({ data: { courseId: s.course.id, name: '一班' } });
      const c2 = await ctx.prisma.class.create({ data: { courseId: s.course.id, name: '二班' } });
      const path = `/courses/${s.course.id}/members/${s.stu.id}`;
      const a = await api.patch(path, s.tok.owner, { classId: c1.id });
      expect(a.status).toBe(200);
      expect(a.body.data).toMatchObject({ classId: c1.id, role: 'student', status: 'active' });
      const b = await api.patch(path, s.tok.co, { classId: c2.id });
      expect(b.body.data.classId).toBe(c2.id);
      expect((await state(s, s.stu.id))).toHaveLength(1);
      expect((await state(s, s.stu.id))[0].classId).toBe(c2.id);
      const n = await api.patch(path, s.tok.owner, { classId: null });
      expect(n.status).toBe(200);
      expect(n.body.data.classId).toBeNull();
    });

    it('classId 缺失 / 非 uuid → 400；别的课程的班级、已删班级 → 400 VALIDATION_ERROR；数据不变', async () => {
      const s = await scene(ctx);
      const other = await insertCourse(ctx, s.otherTeacher.id, { name: '别的课' });
      const foreign = await ctx.prisma.class.create({ data: { courseId: other.id, name: '外班' } });
      const dead = await ctx.prisma.class.create({ data: { courseId: s.course.id, name: '已删班', deletedAt: new Date() } });
      const path = `/courses/${s.course.id}/members/${s.stu.id}`;
      expect((await api.patch(path, s.tok.owner, {})).status).toBe(400);
      expect((await api.patch(path, s.tok.owner, { classId: 'abc' })).status).toBe(400);
      for (const id of [foreign.id, dead.id, NIL]) {
        const r = await api.patch(path, s.tok.owner, { classId: id });
        expect(r.status).toBe(400);
        expect(r.body.error.code).toBe('VALIDATION_ERROR');
      }
      expect((await state(s, s.stu.id))[0].classId).toBeNull();
    });

    it('目标不在籍（已移除 / 非成员）404；目标是老师 409；学生 / 外人 / 管理员 404；未登录 401', async () => {
      const s = await scene(ctx);
      const x = await withLeavers(s);
      const c1 = await ctx.prisma.class.create({ data: { courseId: s.course.id, name: '一班' } });
      expect((await api.patch(`/courses/${s.course.id}/members/${x.removed.id}`, s.tok.owner, { classId: c1.id })).status).toBe(404);
      expect((await api.patch(`/courses/${s.course.id}/members/${s.outsider.id}`, s.tok.owner, { classId: c1.id })).status).toBe(404);
      expect((await api.patch(`/courses/${s.course.id}/members/${s.co.id}`, s.tok.owner, { classId: c1.id })).status).toBe(409);
      const path = `/courses/${s.course.id}/members/${s.stu.id}`;
      for (const t of [s.tok.stu, s.tok.stu2, s.tok.outsider, s.tok.admin]) {
        expect((await api.patch(path, t, { classId: c1.id })).status).toBe(404);
      }
      expect((await api.patch(path, null, { classId: c1.id })).status).toBe(401);
      expect((await state(s, s.stu.id))[0].classId).toBeNull();
    });
  });

  // ================================================================== 班级
  describe('班级 CRUD', () => {
    it('创建 / 列表 / 改名 / 软删：201、200、204；名称去空白；列表无分页', async () => {
      const s = await scene(ctx);
      const c = await api.post(`/courses/${s.course.id}/classes`, s.tok.owner, { name: '  一班  ' });
      expect(c.status).toBe(201);
      expect(c.body.data).toEqual({ id: expect.any(String), courseId: s.course.id, name: '一班' });
      const c2 = await api.post(`/courses/${s.course.id}/classes`, s.tok.co, { name: '二班' });
      expect(c2.status).toBe(201);
      for (const t of [s.tok.owner, s.tok.co, s.tok.stu]) {
        const l = await api.get(`/courses/${s.course.id}/classes`, t);
        expect(l.status).toBe(200);
        expect(l.body.data.map((x: any) => x.name)).toEqual(['一班', '二班']);
        expect(l.body.meta).toBeUndefined();
      }
      const ren = await api.patch(`/classes/${c.body.data.id}`, s.tok.co, { name: '甲班' });
      expect(ren.status).toBe(200);
      expect(ren.body.data).toEqual({ id: c.body.data.id, courseId: s.course.id, name: '甲班' });
      expect((await api.del(`/classes/${c2.body.data.id}`, s.tok.owner)).status).toBe(204);
      const l2 = await api.get(`/courses/${s.course.id}/classes`, s.tok.owner);
      expect(l2.body.data.map((x: any) => x.name)).toEqual(['甲班']);
      expect((await ctx.prisma.class.findFirstOrThrow({ where: { id: c2.body.data.id } })).deletedAt).not.toBeNull();
    });

    it.each([['空', ''], ['仅空格', '   '], ['41 字', '班'.repeat(41)]])('班级名称不合法（%s）→ 400 VALIDATION_ERROR', async (_n, name) => {
      const s = await scene(ctx);
      const r = await api.post(`/courses/${s.course.id}/classes`, s.tok.owner, { name });
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('VALIDATION_ERROR');
      const c = await ctx.prisma.class.create({ data: { courseId: s.course.id, name: '原名' } });
      expect((await api.patch(`/classes/${c.id}`, s.tok.owner, { name })).status).toBe(400);
      expect((await ctx.prisma.class.findFirstOrThrow({ where: { id: c.id } })).name).toBe('原名');
    });

    it('1 字与 40 字班级名通过；同课程未删班级重名 409 CONFLICT（含改名撞名），删除后可重用，不同课程可同名', async () => {
      const s = await scene(ctx);
      expect((await api.post(`/courses/${s.course.id}/classes`, s.tok.owner, { name: '甲' })).status).toBe(201);
      expect((await api.post(`/courses/${s.course.id}/classes`, s.tok.owner, { name: '班'.repeat(40) })).status).toBe(201);
      const dup = await api.post(`/courses/${s.course.id}/classes`, s.tok.owner, { name: '甲' });
      expect(dup.status).toBe(409);
      expect(dup.body.error.code).toBe('CONFLICT');
      const other = await api.post(`/courses/${s.course.id}/classes`, s.tok.owner, { name: '乙' });
      const clash = await api.patch(`/classes/${other.body.data.id}`, s.tok.owner, { name: '甲' });
      expect(clash.status).toBe(409);
      expect(clash.body.error.code).toBe('CONFLICT');
      const first = await ctx.prisma.class.findFirstOrThrow({ where: { courseId: s.course.id, name: '甲' } });
      expect((await api.del(`/classes/${first.id}`, s.tok.owner)).status).toBe(204);
      expect((await api.post(`/courses/${s.course.id}/classes`, s.tok.owner, { name: '甲' })).status).toBe(201);
      const c2 = await insertCourse(ctx, s.otherTeacher.id, { name: '别的课' });
      expect((await api.post(`/courses/${c2.id}/classes`, s.tok.otherTeacher, { name: '甲' })).status).toBe(201);
    });

    it('学生 / 外人 / 管理员前台不能增改删（404）；外人不能读；未登录 401；班级不变', async () => {
      const s = await scene(ctx);
      const c = await ctx.prisma.class.create({ data: { courseId: s.course.id, name: '一班' } });
      for (const t of [s.tok.stu, s.tok.outsider, s.tok.otherTeacher, s.tok.admin]) {
        expect((await api.post(`/courses/${s.course.id}/classes`, t, { name: '越权班' })).status).toBe(404);
        expect((await api.patch(`/classes/${c.id}`, t, { name: '越权改名' })).status).toBe(404);
        expect((await api.del(`/classes/${c.id}`, t)).status).toBe(404);
      }
      for (const t of [s.tok.outsider, s.tok.otherTeacher, s.tok.admin]) {
        expect((await api.get(`/courses/${s.course.id}/classes`, t)).status).toBe(404);
      }
      expect((await api.post(`/courses/${s.course.id}/classes`, null, { name: 'x班' })).status).toBe(401);
      expect((await api.get(`/courses/${s.course.id}/classes`, null)).status).toBe(401);
      const row = await ctx.prisma.class.findFirstOrThrow({ where: { id: c.id } });
      expect(row).toMatchObject({ name: '一班', deletedAt: null });
      expect((await api.patch(`/classes/${NIL}`, s.tok.owner, { name: '不存在' })).status).toBe(404);
      expect((await api.del(`/classes/not-uuid`, s.tok.owner)).status).toBe(404);
    });

    it('删除班级：把该班成员（含已移除成员）与问题的 classId 置空', async () => {
      const s = await scene(ctx);
      const x = await withLeavers(s);
      const c = await ctx.prisma.class.create({ data: { courseId: s.course.id, name: '一班' } });
      const keep = await ctx.prisma.class.create({ data: { courseId: s.course.id, name: '二班' } });
      await ctx.prisma.courseMember.updateMany({ where: { userId: { in: [s.stu.id, x.removed.id] } }, data: { classId: c.id } });
      await ctx.prisma.courseMember.updateMany({ where: { userId: s.stu2.id }, data: { classId: keep.id } });
      const q1 = await ctx.prisma.question.create({ data: { courseId: s.course.id, classId: c.id, authorId: s.stu.id, title: '一班的问题', body: 'x' } });
      const q2 = await ctx.prisma.question.create({ data: { courseId: s.course.id, classId: keep.id, authorId: s.stu2.id, title: '二班的问题', body: 'x' } });
      expect((await api.del(`/classes/${c.id}`, s.tok.owner)).status).toBe(204);
      expect((await state(s, s.stu.id))[0].classId).toBeNull();
      expect((await state(s, x.removed.id))[0].classId).toBeNull();
      expect((await state(s, s.stu2.id))[0].classId).toBe(keep.id);
      expect((await ctx.prisma.question.findFirstOrThrow({ where: { id: q1.id } })).classId).toBeNull();
      expect((await ctx.prisma.question.findFirstOrThrow({ where: { id: q2.id } })).classId).toBe(keep.id);
    });
  });

  // ================================================================== 共同授课老师
  describe('POST /courses/:id/teachers、DELETE /courses/:id/teachers/:userId', () => {
    it('负责人按 userId 添加：201，返回成员对象，新老师立即获得本课教学权限（可读邀请码）', async () => {
      const s = await scene(ctx);
      const r = await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { userId: s.otherTeacher.id });
      expect(r.status).toBe(201);
      expect(r.body.data).toMatchObject({ role: 'teacher', status: 'active', classId: null, removalKind: null, deletedAt: null });
      expect(r.body.data.user).toMatchObject({ id: s.otherTeacher.id, role: 'teacher', email: 'other-t@example.com' });
      expect((await api.get(`/courses/${s.course.id}/invite-code`, s.tok.otherTeacher)).status).toBe(200);
      expect((await api.get(`/courses/${s.course.id}`, s.tok.otherTeacher)).body.data.myRole).toBe('teacher');
    });

    it('按 email 添加：大小写 / 首尾空白不敏感（小写精确匹配）；不做模糊匹配', async () => {
      const s = await scene(ctx);
      const frag = await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { email: 'other-t@example' });
      expect(frag.status).toBe(404);
      expect(frag.body.error.code).toBe('USER_NOT_FOUND');
      const r = await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { email: '  Other-T@Example.COM ' });
      expect(r.status).toBe(201);
      expect(r.body.data.user.id).toBe(s.otherTeacher.id);
    });

    it('userId 与 email 都传或都不传 → 400 VALIDATION_ERROR；userId 不是 uuid → 400', async () => {
      const s = await scene(ctx);
      const both = await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { userId: s.otherTeacher.id, email: 'other-t@example.com' });
      expect(both.status).toBe(400);
      expect(both.body.error.code).toBe('VALIDATION_ERROR');
      expect((await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, {})).status).toBe(400);
      expect((await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { userId: 'abc' })).status).toBe(400);
      expect((await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { email: 42 })).status).toBe(400);
      expect(await ctx.prisma.courseMember.count({ where: { userId: s.otherTeacher.id } })).toBe(0);
    });

    it('找不到用户、或目标是学生 → 404 USER_NOT_FOUND，两者响应完全一致（不泄露邮箱是否注册）', async () => {
      const s = await scene(ctx);
      const missing = await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { email: 'nobody@example.com' });
      const student = await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { email: 'outsider@example.com' });
      const byId = await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { userId: NIL });
      const stuId = await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { userId: s.outsider.id });
      for (const r of [missing, student, byId, stuId]) {
        expect(r.status).toBe(404);
        expect(r.body.error.code).toBe('USER_NOT_FOUND');
      }
      expect(JSON.stringify(missing.body)).toBe(JSON.stringify(student.body));
      expect(JSON.stringify(byId.body)).toBe(JSON.stringify(stuId.body));
      expect(await ctx.prisma.courseMember.count({ where: { userId: s.outsider.id } })).toBe(0);
    });

    it('目标是管理员 → 403 ADMIN_CANNOT_BE_COURSE_TEACHER（userId 与 email 两种方式），不产生成员', async () => {
      const s = await scene(ctx);
      for (const body of [{ userId: s.admin.id }, { email: 'ADM@example.com' }]) {
        const r = await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, body);
        expect(r.status).toBe(403);
        expect(r.body.error.code).toBe('ADMIN_CANNOT_BE_COURSE_TEACHER');
      }
      expect(await ctx.prisma.courseMember.count({ where: { userId: s.admin.id } })).toBe(0);
    });

    it('已是本课老师（共同授课或负责人）→ 409 CONFLICT', async () => {
      const s = await scene(ctx);
      for (const body of [{ userId: s.co.id }, { email: 'owner@example.com' }]) {
        const r = await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, body);
        expect(r.status).toBe(409);
        expect(r.body.error.code).toBe('CONFLICT');
      }
    });

    it('共同授课老师调用 403 FORBIDDEN；学生 / 外人 / 管理员前台 404；未登录 401', async () => {
      const s = await scene(ctx);
      const co = await api.post(`/courses/${s.course.id}/teachers`, s.tok.co, { userId: s.otherTeacher.id });
      expect(co.status).toBe(403);
      expect(co.body.error.code).toBe('FORBIDDEN');
      for (const t of [s.tok.stu, s.tok.outsider, s.tok.otherTeacher, s.tok.admin]) {
        expect((await api.post(`/courses/${s.course.id}/teachers`, t, { userId: s.otherTeacher.id })).status).toBe(404);
      }
      expect((await api.post(`/courses/${s.course.id}/teachers`, null, { userId: s.otherTeacher.id })).status).toBe(401);
      expect(await ctx.prisma.courseMember.count({ where: { userId: s.otherTeacher.id } })).toBe(0);
    });

    it('并发添加同一老师：恰好一个 201，其余 409 CONFLICT，只有一条在籍行', async () => {
      const s = await scene(ctx);
      const rs = await Promise.all(
        Array.from({ length: 5 }, () => api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { userId: s.otherTeacher.id })),
      );
      expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
      expect(rs.filter((r) => r.status === 409)).toHaveLength(4);
      expect(await ctx.prisma.courseMember.count({ where: { courseId: s.course.id, userId: s.otherTeacher.id, deletedAt: null } })).toBe(1);
    });

    it('移除共同授课老师：204，权限立即失效，历史回答保留；可再次添加（恢复同一行）', async () => {
      const s = await scene(ctx);
      const q = await ctx.prisma.question.create({ data: { courseId: s.course.id, authorId: s.stu.id, title: '问题一二三四', body: 'x' } });
      const ans = await ctx.prisma.answer.create({ data: { questionId: q.id, authorId: s.co.id, body: '老师的回答', isOfficial: true } });
      const r = await api.del(`/courses/${s.course.id}/teachers/${s.co.id}`, s.tok.owner);
      expect(r.status).toBe(204);
      expect((await api.get(`/courses/${s.course.id}`, s.tok.co)).status).toBe(404);
      expect((await api.get(`/courses/${s.course.id}/invite-code`, s.tok.co)).status).toBe(404);
      const kept = await ctx.prisma.answer.findFirstOrThrow({ where: { id: ans.id } });
      expect(kept).toMatchObject({ deletedAt: null, isOfficial: true });
      const back = await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { userId: s.co.id });
      expect(back.status).toBe(201);
      expect(await state(s, s.co.id)).toHaveLength(1);
      expect((await api.get(`/courses/${s.course.id}`, s.tok.co)).body.data.myRole).toBe('teacher');
    });

    it('移除：不能移除负责人（409 INVALID_STATE）；共同授课老师调用 403；学生 / 外人 / 管理员 404；非老师目标 404', async () => {
      const s = await scene(ctx);
      const own = await api.del(`/courses/${s.course.id}/teachers/${s.owner.id}`, s.tok.owner);
      expect(own.status).toBe(409);
      expect(own.body.error.code).toBe('INVALID_STATE');
      expect((await api.del(`/courses/${s.course.id}/teachers/${s.co.id}`, s.tok.co)).status).toBe(403);
      for (const t of [s.tok.stu, s.tok.outsider, s.tok.admin]) {
        expect((await api.del(`/courses/${s.course.id}/teachers/${s.co.id}`, t)).status).toBe(404);
      }
      expect((await api.del(`/courses/${s.course.id}/teachers/${s.stu.id}`, s.tok.owner)).status).toBe(404); // 学生不是老师
      expect((await api.del(`/courses/${s.course.id}/teachers/${NIL}`, s.tok.owner)).status).toBe(404);
      expect((await api.del(`/courses/${s.course.id}/teachers/${s.co.id}`, null)).status).toBe(401);
      expect((await state(s, s.co.id))[0].deletedAt).toBeNull();
      expect((await state(s, s.stu.id))[0].deletedAt).toBeNull();
    });
  });

  // ================================================================== 转让
  describe('POST /courses/:id/owner/transfer', () => {
    it('负责人转让给共同授课老师：200 返回详情；原负责人变共同授课（失去负责人权限），新负责人获得', async () => {
      const s = await scene(ctx);
      const r = await api.post(`/courses/${s.course.id}/owner/transfer`, s.tok.owner, { userId: s.co.id });
      expect(r.status).toBe(200);
      expect(r.body.data).toMatchObject({ id: s.course.id, myRole: 'teacher', owner: { id: s.co.id } });
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).ownerId).toBe(s.co.id);
      // 原负责人现在是共同授课：不能改课程、不能添加老师
      expect((await api.patch(`/courses/${s.course.id}`, s.tok.owner, { name: '前负责人想改' })).status).toBe(403);
      expect((await api.post(`/courses/${s.course.id}/teachers`, s.tok.owner, { userId: s.otherTeacher.id })).status).toBe(403);
      expect((await api.patch(`/courses/${s.course.id}`, s.tok.co, { name: '新负责人改名' })).status).toBe(200);
      // 课程恰有一位负责人、且没有零老师
      expect(await ctx.prisma.courseMember.count({ where: { courseId: s.course.id, role: 'teacher', deletedAt: null } })).toBe(2);
    });

    it('目标是管理员 → 403 ADMIN_CANNOT_BE_COURSE_TEACHER（即使不在共同授课名单）；课程不变', async () => {
      const s = await scene(ctx);
      const r = await api.post(`/courses/${s.course.id}/owner/transfer`, s.tok.owner, { userId: s.admin.id });
      expect(r.status).toBe(403);
      expect(r.body.error.code).toBe('ADMIN_CANNOT_BE_COURSE_TEACHER');
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).ownerId).toBe(s.owner.id);
    });

    it('目标须是本课共同授课老师：未加入的老师 409 INVALID_STATE；学生 / 不存在 404 USER_NOT_FOUND；自己 409；已被取消任教的老师 409', async () => {
      const s = await scene(ctx);
      const p = `/courses/${s.course.id}/owner/transfer`;
      const notIn = await api.post(p, s.tok.owner, { userId: s.otherTeacher.id });
      expect(notIn.status).toBe(409);
      expect(notIn.body.error.code).toBe('INVALID_STATE');
      for (const id of [s.stu.id, NIL]) {
        const r = await api.post(p, s.tok.owner, { userId: id });
        expect(r.status).toBe(404);
        expect(r.body.error.code).toBe('USER_NOT_FOUND');
      }
      expect((await api.post(p, s.tok.owner, { userId: s.owner.id })).status).toBe(409);
      await api.del(`/courses/${s.course.id}/teachers/${s.co.id}`, s.tok.owner);
      expect((await api.post(p, s.tok.owner, { userId: s.co.id })).status).toBe(409);
      expect((await api.post(p, s.tok.owner, {})).status).toBe(400);
      expect((await api.post(p, s.tok.owner, { userId: 'abc' })).status).toBe(400);
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).ownerId).toBe(s.owner.id);
    });

    it('共同授课老师 403；学生 / 外人 / 管理员前台 404；未登录 401', async () => {
      const s = await scene(ctx);
      const p = `/courses/${s.course.id}/owner/transfer`;
      const co = await api.post(p, s.tok.co, { userId: s.co.id });
      expect(co.status).toBe(403);
      expect(co.body.error.code).toBe('FORBIDDEN');
      for (const t of [s.tok.stu, s.tok.outsider, s.tok.otherTeacher, s.tok.admin]) {
        expect((await api.post(p, t, { userId: s.co.id })).status).toBe(404);
      }
      expect((await api.post(p, null, { userId: s.co.id })).status).toBe(401);
      expect((await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).ownerId).toBe(s.owner.id);
    });

    it('并发：负责人同时转给两位不同老师，只有一次生效，另一次 404（已不是负责人），课程恰有一位负责人', async () => {
      const s = await scene(ctx);
      await addMember(ctx, s.course.id, s.otherTeacher.id, 'teacher');
      const p = `/courses/${s.course.id}/owner/transfer`;
      const rs = await Promise.all([
        api.post(p, s.tok.owner, { userId: s.co.id }),
        api.post(p, s.tok.owner, { userId: s.otherTeacher.id }),
      ]);
      const codes = rs.map((r) => r.status).sort();
      expect(codes).toEqual([200, 404]);
      const owner = (await ctx.prisma.course.findFirstOrThrow({ where: { id: s.course.id } })).ownerId;
      expect([s.co.id, s.otherTeacher.id]).toContain(owner);
      const roles = await ctx.prisma.courseMember.count({ where: { courseId: s.course.id, role: 'teacher', deletedAt: null } });
      expect(roles).toBe(3);
    });
  });
});
