import { TestCtx, createTestApp, resetDb } from './helpers';
import { Api } from './course-helpers';
import { Qa, qaScene, codeOf } from './qa-helpers';

describe('问答状态、计数、采纳与并发正式验收', () => {
  let ctx: TestCtx; let api: Api; let qa: Qa; let q: any; let a: any; let b: any;
  beforeAll(async () => { ctx = await createTestApp(); api = new Api(ctx); });
  afterAll(async () => { await ctx.app.close(); });
  beforeEach(async () => {
    await resetDb(ctx); qa = await qaScene(ctx, api); q = await qa.ask(qa.tok.stu);
    a = await qa.answer(q.id, qa.tok.stu2); b = await qa.answer(q.id, qa.tok.co);
  });
  const accept = (id: string, token = qa.tok.stu) => api.post(`/questions/${q.id}/accepted-answer`, token, { answerId: id });

  it('规则15.2：提问者、老师不能采纳自己；老师可以采提问者自答', async () => {
    const self = await qa.answer(q.id, qa.tok.stu);
    expect(codeOf(await accept(self.id))).toEqual([409, 'CANNOT_ACCEPT_OWN_ANSWER']);
    expect(codeOf(await accept(b.id, qa.tok.co))).toEqual([409, 'CANNOT_ACCEPT_OWN_ANSWER']);
    expect((await accept(self.id, qa.tok.owner)).body.data.acceptedAnswerId).toBe(self.id);
    expect(codeOf(await accept(a.id, qa.tok.stu2))).toEqual([403, 'FORBIDDEN']);
    expect((await accept(a.id, qa.tok.outsider)).status).toBe(404);
  });

  it('采纳幂等、改采与取消；新旧作者均收到通知，重复不发；closed始终保持closed', async () => {
    await api.patch(`/questions/${q.id}`, qa.tok.owner, { status: 'closed' });
    expect((await accept(a.id)).body.data).toMatchObject({ status: 'closed', acceptedAnswerId: a.id });
    const n = await ctx.prisma.notification.count(); await accept(a.id); expect(await ctx.prisma.notification.count()).toBe(n);
    expect((await accept(b.id)).body.data).toMatchObject({ status: 'closed', acceptedAnswerId: b.id });
    const old = await ctx.prisma.notification.findMany({ where: { recipientId: qa.s.stu2.id, type: 'acceptance_changed' } });
    const fresh = await ctx.prisma.notification.findMany({ where: { recipientId: qa.s.co.id, type: 'answer_accepted' } });
    expect(old).toHaveLength(1); expect(fresh).toHaveLength(1);
    const r = await api.del(`/questions/${q.id}/accepted-answer`, qa.tok.stu);
    expect(r.body.data).toMatchObject({ status: 'closed', acceptedAnswerId: null });
    expect(await ctx.prisma.notification.count({ where: { recipientId: qa.s.co.id, type: 'acceptance_revoked' } })).toBe(1);
    await api.del(`/questions/${q.id}/accepted-answer`, qa.tok.stu);
    expect(await ctx.prisma.notification.count({ where: { type: 'acceptance_revoked' } })).toBe(1);
  });

  it.each(['hide', 'delete'] as const)('已采纳回答%s自动取消：closed保持closed，恢复不重新采纳；作者锁定编辑/删除', async (action) => {
    await accept(a.id);
    expect(codeOf(await api.patch(`/answers/${a.id}`, qa.tok.stu2, { body: '改写' }))).toEqual([403, 'ANSWER_LOCKED']);
    expect(codeOf(await api.del(`/answers/${a.id}`, qa.tok.stu2))).toEqual([403, 'ANSWER_LOCKED']);
    await api.patch(`/questions/${q.id}`, qa.tok.stu, { status: 'closed' });
    const r = action === 'hide' ? await api.post(`/answers/${a.id}/hide`, qa.tok.owner) : await api.del(`/answers/${a.id}`, qa.tok.owner);
    expect(r.status).toBe(action === 'hide' ? 200 : 204);
    expect(await qa.question(q.id)).toMatchObject({ status: 'closed', acceptedAnswerId: null });
    expect(await ctx.prisma.notification.count({ where: { type: 'acceptance_revoked', recipientId: qa.s.stu2.id } })).toBe(1);
    await api.post(`/answers/${a.id}/${action === 'hide' ? 'unhide' : 'restore'}`, qa.tok.co);
    expect((await qa.question(q.id)).acceptedAnswerId).toBeNull(); await qa.expectCountsConsistent(q.id);
  });

  it('不可采纳隐藏/软删回答，不能采纳其他问题的回答', async () => {
    await api.post(`/answers/${a.id}/hide`, qa.tok.owner);
    expect(codeOf(await accept(a.id, qa.tok.owner))).toEqual([409, 'INVALID_STATE']);
    await api.del(`/answers/${b.id}`, qa.tok.owner);
    expect(codeOf(await accept(b.id, qa.tok.owner))).toEqual([409, 'INVALID_STATE']);
    const other = await qa.ask(qa.tok.stu); const x = await qa.answer(other.id, qa.tok.co);
    expect(codeOf(await accept(x.id))).toEqual([404, 'NOT_FOUND']);
  });

  it('规则15.1：问题已软删hide/unhide404；前台恢复只清软删，后台一次清两状态；后台列表权限', async () => {
    await api.post(`/questions/${q.id}/hide`, qa.tok.owner); await api.del(`/questions/${q.id}`, qa.tok.owner);
    for (const action of ['hide', 'unhide']) expect((await api.post(`/questions/${q.id}/${action}`, qa.tok.co)).status).toBe(404);
    const r = await api.post(`/questions/${q.id}/restore`, qa.tok.co);
    expect(r.body.data).toMatchObject({ deletedAt: null, hiddenAt: expect.any(String), status: 'hidden' });
    await api.del(`/questions/${q.id}`, qa.tok.owner);
    expect((await api.get('/admin/questions?status=deleted', qa.tok.admin)).body.data.map((x: any) => x.id)).toContain(q.id);
    expect((await api.get('/admin/questions', qa.tok.owner)).status).toBe(404);
    expect((await api.get('/admin/questions', null)).status).toBe(401);
    const back = await api.post(`/admin/questions/${q.id}/restore`, qa.tok.admin);
    expect(back.body.data).toMatchObject({ hiddenAt: null, deletedAt: null, status: 'open' });
    expect((await api.post(`/questions/${q.id}/unhide`, qa.tok.stu)).status).toBe(403);
    expect((await api.post(`/questions/${q.id}/hide`, qa.tok.outsider)).status).toBe(404);
  });

  it('归档问题管理动作409；后台取消归档后恢复可写，且不扩展归档字段编辑', async () => {
    await qa.setCourseStatus('archived');
    for (const action of ['hide', 'unhide', 'restore', 'pin']) expect(codeOf(await api.post(`/questions/${q.id}/${action}`, qa.tok.owner))).toEqual([409, 'INVALID_STATE']);
    expect(codeOf(await api.post(`/admin/questions/${q.id}/restore`, qa.tok.admin))).toEqual([409, 'INVALID_STATE']);
    expect(codeOf(await accept(a.id))).toEqual([409, 'INVALID_STATE']);
    expect(codeOf(await api.patch(`/admin/courses/${qa.cid}`, qa.tok.admin, { status: 'active', name: '同时改名' }))).toEqual([409, 'INVALID_STATE']);
    expect((await api.patch(`/admin/courses/${qa.cid}`, qa.tok.admin, { status: 'active' })).status).toBe(200);
    expect((await api.post(`/questions/${q.id}/pin`, qa.tok.owner)).status).toBe(200);
  });

  it('计数：直属追问+有效回答下有效追问；回答失效期间其下追问变动只改回答计数，恢复时补回', async () => {
    const direct = await qa.comment(q.id, qa.tok.stu);
    const c = await qa.comment({ answerId: a.id }, qa.tok.stu);
    await qa.comment({ answerId: a.id }, qa.tok.stu2);
    expect((await qa.expectCountsConsistent(q.id)).commentCount).toBe(3);
    await api.post(`/answers/${a.id}/hide`, qa.tok.co);
    expect((await qa.expectCountsConsistent(q.id)).commentCount).toBe(1);
    await api.post(`/comments/${c.id}/hide`, qa.tok.co);
    expect((await qa.expectCountsConsistent(q.id)).commentCount).toBe(1);
    await api.post(`/answers/${a.id}/unhide`, qa.tok.co);
    expect((await qa.expectCountsConsistent(q.id)).commentCount).toBe(2);
    await api.del(`/comments/${direct.id}`, qa.tok.stu);
    expect((await qa.expectCountsConsistent(q.id)).commentCount).toBe(1);
  });

  it('并发隐藏/删除/恢复同回答与追问：每一轮明细重算一致，不重复扣减或出现负数', async () => {
    const c = await qa.comment({ answerId: a.id }, qa.tok.stu);
    await Promise.all(Array.from({ length: 8 }, (_, i) => i % 2 ? api.post(`/answers/${a.id}/hide`, qa.tok.co) : api.del(`/answers/${a.id}`, qa.tok.owner)));
    await qa.expectCountsConsistent(q.id);
    await Promise.all(Array.from({ length: 8 }, (_, i) => api.post(`/comments/${c.id}/${i % 2 ? 'hide' : 'restore'}`, qa.tok.co)));
    await qa.expectCountsConsistent(q.id);
    const rs = await Promise.all(Array.from({ length: 8 }, () => api.post(`/admin/answers/${a.id}/restore`, qa.tok.admin)));
    expect(rs.every((r) => r.status === 200)).toBe(true); await qa.expectCountsConsistent(q.id);
    await api.post(`/comments/${c.id}/unhide`, qa.tok.co); expect((await qa.expectCountsConsistent(q.id)).commentCount).toBe(1);
  });

  it('问题与回答点赞并发PUT/DELETE幂等，不能赞自己；官方标识可取消，不等于采纳且不发通知', async () => {
    for (const path of [`/questions/${q.id}`, `/answers/${a.id}`]) {
      const who = path.includes('answers') ? qa.tok.stu : qa.tok.stu2;
      const rs = await Promise.all(Array.from({ length: 8 }, () => api.put(`${path}/vote`, who)));
      expect(rs.every((r) => r.status === 200 && r.body.data.voteCount === 1)).toBe(true);
      const dels = await Promise.all(Array.from({ length: 8 }, () => api.del(`${path}/vote`, who)));
      expect(dels.every((r) => r.status === 200 && r.body.data.voteCount === 0)).toBe(true);
    }
    expect(codeOf(await api.put(`/questions/${q.id}/vote`, qa.tok.stu))).toEqual([403, 'CANNOT_VOTE_OWN']);
    expect(codeOf(await api.put(`/answers/${a.id}/vote`, qa.tok.stu2))).toEqual([403, 'CANNOT_VOTE_OWN']);
    const n = await ctx.prisma.notification.count();
    expect((await api.put(`/answers/${a.id}/official`, qa.tok.owner)).body.data.isOfficial).toBe(true);
    expect((await api.del(`/answers/${a.id}/official`, qa.tok.co)).body.data.isOfficial).toBe(false);
    expect((await api.put(`/answers/${a.id}/official`, qa.tok.stu)).status).toBe(403);
    expect((await qa.question(q.id)).acceptedAnswerId).toBeNull(); expect(await ctx.prisma.notification.count()).toBe(n);
  });

  it('并发置顶上限3、取消置顶释放；并发采纳最终只有一条', async () => {
    const ids = [q.id]; for (let i = 0; i < 3; i++) ids.push((await qa.ask(qa.tok.stu)).id);
    const rs = await Promise.all(ids.map((id) => api.post(`/questions/${id}/pin`, qa.tok.owner)));
    expect(rs.filter((r) => r.status === 200)).toHaveLength(3);
    expect(rs.filter((r) => r.status === 409).map((r) => r.body.error.code)).toEqual(['PIN_LIMIT_REACHED']);
    const pinned = await ctx.prisma.question.findFirstOrThrow({ where: { courseId: qa.cid, pinnedAt: { not: null } } });
    expect((await api.del(`/questions/${pinned.id}/pin`, qa.tok.co)).body.data.pinnedAt).toBeNull();
    const ac = await Promise.all([accept(a.id), accept(b.id)]); expect(ac.every((r) => r.status === 200)).toBe(true);
    const row = await qa.question(q.id); expect([a.id, b.id]).toContain(row.acceptedAnswerId); expect(row.status).toBe('answered');
  });

  it('我的问题/回答只返回仍在籍课程，退出后不再出现', async () => {
    expect((await api.get('/users/me/questions', qa.tok.stu)).body.data.map((x: any) => x.id)).toContain(q.id);
    expect((await api.get('/users/me/answers', qa.tok.stu2)).body.data[0]).toMatchObject({ id: a.id, questionId: q.id, courseId: qa.cid });
    await ctx.prisma.courseMember.updateMany({ where: { courseId: qa.cid, userId: qa.s.stu2.id }, data: { deletedAt: new Date(), removalKind: 'left' } });
    expect((await api.get('/users/me/answers', qa.tok.stu2)).body.data).toEqual([]);
  });

  describe('规则15.9隐藏状态与归档恢复约束', () => {
    const roles = [
      ['作者', 'stu', 409], ['共同授课', 'co', 409], ['负责人', 'owner', 409],
      ['其他学生', 'stu2', 404], ['非成员', 'outsider', 404], ['未任教老师', 'otherTeacher', 404],
      ['管理员前台', 'admin', 404], ['未登录', null, 401],
    ] as const;
    describe.each(['open', 'closed'] as const)('隐藏问题PATCH status:%s', (status) => {
      it.each(roles)('%s应返回%s对应状态且不写入', async (_label, who, expected) => {
        await api.post(`/questions/${q.id}/hide`, qa.tok.owner);
        const before = await qa.question(q.id);
        const r = await api.patch(`/questions/${q.id}`, who ? qa.tok[who] : null, { status });
        expect(codeOf(r)).toEqual([expected, expected === 409 ? 'INVALID_STATE' : expected === 401 ? 'UNAUTHORIZED' : 'NOT_FOUND']);
        const after = await qa.question(q.id);
        expect(after.status).toBe(before.status); expect(after.hiddenAt).toEqual(before.hiddenAt);
        expect(after.updatedAt).toEqual(before.updatedAt);
      });
    });

    it.each(['open', 'answered', 'closed'] as const)('内部状态%s隐藏时不能改status，先unhide后按实际采纳重开', async (initial) => {
      if (initial === 'answered') await accept(a.id);
      if (initial === 'closed') await api.patch(`/questions/${q.id}`, qa.tok.stu, { status: 'closed' });
      await api.post(`/questions/${q.id}/hide`, qa.tok.owner);
      // 带正文的混合修改也不能绕过status限制，整单不保存。
      const mixed = await api.patch(`/questions/${q.id}`, qa.tok.stu, { status: 'open', body: '不应保存' });
      expect(codeOf(mixed)).toEqual([409, 'INVALID_STATE']);
      expect((await qa.question(q.id)).body).toBe('插入后如何旋转');
      expect(codeOf(await api.patch(`/questions/${q.id}`, qa.tok.co, { status: 'closed', body: '不应保存' }))).toEqual([409, 'INVALID_STATE']);
      expect((await api.post(`/questions/${q.id}/unhide`, qa.tok.owner)).status).toBe(200);
      const reopened = await api.patch(`/questions/${q.id}`, qa.tok.stu, { status: 'open' });
      expect(reopened.status).toBe(200); expect(reopened.body.data.status).toBe(initial === 'answered' ? 'answered' : 'open');
      expect((await api.patch(`/questions/${q.id}`, qa.tok.co, { status: 'closed' })).body.data.status).toBe('closed');
    });

    it('隐藏限制只针对status，作者/老师仍可回答、两类追问、点赞和采纳', async () => {
      await api.post(`/questions/${q.id}/hide`, qa.tok.owner);
      await qa.answer(q.id, qa.tok.stu); await qa.answer(q.id, qa.tok.owner);
      await qa.comment(q.id, qa.tok.stu); await qa.comment(q.id, qa.tok.owner);
      await qa.comment({ answerId: a.id }, qa.tok.stu); await qa.comment({ answerId: a.id }, qa.tok.owner);
      expect((await api.put(`/questions/${q.id}/vote`, qa.tok.owner)).status).toBe(200);
      expect((await api.put(`/answers/${a.id}/vote`, qa.tok.stu)).status).toBe(200);
      expect((await accept(a.id)).status).toBe(200);
      expect((await accept(b.id, qa.tok.owner)).status).toBe(200);
      expect((await api.patch(`/questions/${q.id}`, qa.tok.stu, { body: '仅改正文仍允许' })).status).toBe(200);
      expect((await qa.question(q.id)).hiddenAt).not.toBeNull();
      await qa.expectCountsConsistent(q.id);
    });

    it.each(['frontend', 'admin'] as const)('归档课程%s仅可单独status:active，先恢复再编辑，其它归档例外不变', async (channel) => {
      const path = channel === 'admin' ? `/admin/courses/${qa.cid}` : `/courses/${qa.cid}`;
      const token = channel === 'admin' ? qa.tok.admin : qa.tok.owner;
      await qa.setCourseStatus('archived');
      for (const payload of [
        { name: '归档改名' }, { description: '归档描述' }, { term: '归档学期' },
        { status: 'active', name: '混改名称' }, { status: 'active', description: '混改描述' }, { status: 'active', term: '混改学期' },
      ]) expect(codeOf(await api.patch(path, token, payload))).toEqual([409, 'INVALID_STATE']);
      if (channel === 'frontend') expect((await api.patch(path, qa.tok.co, { status: 'active' })).status).toBe(403);
      else expect((await api.patch(path, qa.tok.owner, { status: 'active' })).status).toBe(404);
      expect((await ctx.prisma.course.findUniqueOrThrow({ where: { id: qa.cid } })).status).toBe('archived');
      expect((await api.patch(path, token, { status: 'active' })).status).toBe(200);
      expect((await api.patch(path, token, { name: '恢复后的名称', description: '恢复后的描述', term: '恢复后的学期' })).status).toBe(200);
    });
  });


  describe('采纳不可用回答与改采通知最终契约', () => {
    describe.each(['hidden', 'deleted'] as const)('%s回答', (state) => {
      it.each([
        ['提问者不可见目标', 'stu', 404], ['本课共同授课可见', 'co', 409], ['负责人可见', 'owner', 409],
        ['非成员', 'outsider', 404], ['管理员前台', 'admin', 404], ['未任教老师', 'otherTeacher', 404], ['未登录', null, 401],
      ] as const)('%s：不可见优先404，有采纳权限且可见则409', async (_label, who, expected) => {
        if (state === 'hidden') await api.post(`/answers/${a.id}/hide`, qa.tok.owner);
        else await api.del(`/answers/${a.id}`, qa.tok.owner);
        const n = await ctx.prisma.notification.count();
        const r = await api.post(`/questions/${q.id}/accepted-answer`, who ? qa.tok[who] : null, { answerId: a.id });
        expect(codeOf(r)).toEqual([expected, expected === 409 ? 'INVALID_STATE' : expected === 401 ? 'UNAUTHORIZED' : 'NOT_FOUND']);
        expect((await qa.question(q.id)).acceptedAnswerId).toBeNull();
        expect(await ctx.prisma.notification.count()).toBe(n);
      });
    });

    it('提问者可见自己的隐藏回答时409；软删后连作者也不可见，优先404', async () => {
      const self = await qa.answer(q.id, qa.tok.stu);
      await api.post(`/answers/${self.id}/hide`, qa.tok.owner);
      expect(codeOf(await accept(self.id))).toEqual([409, 'INVALID_STATE']);
      await api.del(`/answers/${self.id}`, qa.tok.owner);
      expect(codeOf(await accept(self.id))).toEqual([404, 'NOT_FOUND']);
    });

    it('对采纳无权限的学生：目标隐藏且非作者404，目标可见时仍按既有规则403', async () => {
      // b作者为老师co，stu2既非提问者也非目标作者。
      await api.post(`/answers/${b.id}/hide`, qa.tok.owner);
      expect(codeOf(await accept(b.id, qa.tok.stu2))).toEqual([404, 'NOT_FOUND']);
      await api.post(`/answers/${b.id}/unhide`, qa.tok.owner);
      expect(codeOf(await accept(b.id, qa.tok.stu2))).toEqual([403, 'FORBIDDEN']);
      await api.del(`/answers/${b.id}`, qa.tok.owner);
      expect(codeOf(await accept(b.id, qa.tok.stu2))).toEqual([404, 'NOT_FOUND']);
    });

    it('HTTP通知：改采原作者的acceptance_changed指向原回答，新作者answer_accepted指向新回答', async () => {
      expect((await accept(a.id)).status).toBe(200);
      expect((await accept(b.id)).status).toBe(200);
      const oldInbox = await api.get('/notifications', qa.tok.stu2);
      const newInbox = await api.get('/notifications', qa.tok.co);
      expect(oldInbox.status).toBe(200); expect(newInbox.status).toBe(200);
      const changed = oldInbox.body.data.filter((n: any) => n.type === 'acceptance_changed');
      const accepted = newInbox.body.data.filter((n: any) => n.type === 'answer_accepted');
      expect(changed).toHaveLength(1); expect(accepted).toHaveLength(1);
      expect(changed[0]).toMatchObject({ entityType: 'answer', entityId: a.id, clickable: true, payload: { questionId: q.id } });
      expect(accepted[0]).toMatchObject({ entityType: 'answer', entityId: b.id, clickable: true, payload: { questionId: q.id } });
      expect(changed[0].entityId).not.toBe(b.id); expect(accepted[0].entityId).not.toBe(a.id);
    });
  });

});
