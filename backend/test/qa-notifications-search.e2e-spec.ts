import { TestCtx, createTestApp, resetDb } from './helpers';
import { Api } from './course-helpers';
import { Qa, qaScene, codeOf, NIL } from './qa-helpers';

describe('通知与搜索正式HTTP验收', () => {
  let ctx: TestCtx; let api: Api; let qa: Qa;
  beforeAll(async () => { ctx = await createTestApp(); api = new Api(ctx); });
  afterAll(async () => { await ctx.app.close(); });
  beforeEach(async () => { await resetDb(ctx); qa = await qaScene(ctx, api); });

  it('通知：new_answer不通知自己，直属追问去重通知回答者/提问者，回答下追问只通知回答者与提问者', async () => {
    const q = await qa.ask(qa.tok.stu); await qa.answer(q.id, qa.tok.stu);
    expect(await ctx.prisma.notification.count()).toBe(0);
    const a = await qa.answer(q.id, qa.tok.stu2); await qa.answer(q.id, qa.tok.co);
    expect(await ctx.prisma.notification.count({ where: { type: 'new_answer', recipientId: qa.s.stu.id } })).toBe(2);
    const c = await qa.comment(q.id, qa.tok.owner);
    const recipients = await ctx.prisma.notification.findMany({ where: { type: 'new_comment', entityId: c.id } });
    expect(recipients.map((n) => n.recipientId).sort()).toEqual([qa.s.stu.id, qa.s.stu2.id, qa.s.co.id].sort());
    const c2 = await qa.comment({ answerId: a.id }, qa.tok.co);
    const subset = await ctx.prisma.notification.findMany({ where: { type: 'new_comment', entityId: c2.id } });
    expect(subset.map((n) => n.recipientId).sort()).toEqual([qa.s.stu.id, qa.s.stu2.id].sort());
  });

  it('通知：分页、未读数、标记已读幂等、read-all与删除；他人操作404，未登录401', async () => {
    const q = await qa.ask(qa.tok.stu); await qa.answer(q.id, qa.tok.stu2); await qa.answer(q.id, qa.tok.co);
    const r = await api.get('/notifications?pageSize=1', qa.tok.stu);
    expect(r.status).toBe(200); expect(r.body.meta).toMatchObject({ total: 2, unreadCount: 2, pageSize: 1 });
    const id = r.body.data[0].id;
    expect((await api.get('/notifications/unread-count', qa.tok.stu)).body.data.unreadCount).toBe(2);
    expect((await api.post(`/notifications/${id}/read`, qa.tok.stu2)).status).toBe(404);
    expect((await api.del(`/notifications/${id}`, qa.tok.stu2)).status).toBe(404);
    const read = await api.post(`/notifications/${id}/read`, qa.tok.stu);
    expect(read.status).toBe(200); expect(read.body.data.readAt).toEqual(expect.any(String));
    expect((await api.post(`/notifications/${id}/read`, qa.tok.stu)).body.data.readAt).toBe(read.body.data.readAt);
    expect((await api.get('/notifications?unread=true', qa.tok.stu)).body.data).toHaveLength(1);
    expect((await api.post('/notifications/read-all', qa.tok.stu)).body.data.updated).toBe(1);
    expect((await api.post('/notifications/read-all', qa.tok.stu)).body.data.updated).toBe(0);
    expect((await api.del(`/notifications/${id}`, qa.tok.stu)).status).toBe(204);
    expect((await api.get('/notifications', qa.tok.stu)).body.meta.total).toBe(1);
    for (const r of [await api.get('/notifications', null), await api.get('/notifications/unread-count', null),
      await api.post('/notifications/read-all', null), await api.post(`/notifications/${id}/read`, null), await api.del(`/notifications/${id}`, null)]) expect(r.status).toBe(401);
    expect((await api.post(`/notifications/${NIL}/read`, qa.tok.stu)).status).toBe(404);
  });

  it.each(['hide', 'delete', 'leave'] as const)('通知读取时重新判权：%s后不返回标题或正文；不泄露匿名提问者', async (action) => {
    const q = await qa.ask(qa.tok.stu, { anonymous: true, title: '不能泄露的标题标题' });
    const a = await qa.answer(q.id, qa.tok.stu2);
    await qa.comment({ answerId: a.id }, qa.tok.stu);
    const before = await api.get('/notifications', qa.tok.stu2);
    expect(before.body.data[0].clickable).toBe(true);
    expect(before.body.data[0].payload.message).toContain('匿名同学');
    expect(JSON.stringify(before.body)).not.toContain(qa.s.stu.id); expect(JSON.stringify(before.body)).not.toContain('学生甲');
    if (action === 'hide') await api.post(`/questions/${q.id}/hide`, qa.tok.owner);
    if (action === 'delete') await api.del(`/questions/${q.id}`, qa.tok.owner);
    if (action === 'leave') await ctx.prisma.courseMember.updateMany({ where: { courseId: qa.cid, userId: qa.s.stu2.id }, data: { deletedAt: new Date(), removalKind: 'left' } });
    const after = await api.get('/notifications', qa.tok.stu2);
    expect(after.body.data[0]).toMatchObject({ clickable: false, actor: null, entityId: null, payload: { questionTitle: null, excerpt: null } });
    expect(JSON.stringify(after.body)).not.toContain('不能泄露的标题标题');
  });

  it('member_removed读取自始通用不可点击，无问题标题', async () => {
    expect((await api.del(`/courses/${qa.cid}/members/${qa.s.stu2.id}`, qa.tok.owner)).status).toBe(204);
    const r = await api.get('/notifications', qa.tok.stu2);
    expect(r.body.data[0]).toMatchObject({ type: 'member_removed', clickable: false, payload: { questionTitle: null, message: '你已被移出课程' } });
  });

  it('搜索：空白400、不登录401、大小写不敏感子串；只搜问题标题/正文、不搜回答，snippet不插HTML高亮', async () => {
    const q = await qa.ask(qa.tok.stu, { title: '问答ABC子串查找', body: '普通正文与 <script>alert(1)</script> ABC文本' });
    await qa.answer(q.id, qa.tok.co, 'OnlyAnswerNeedle');
    for (const path of ['/search', '/search?q=%20%20']) expect(codeOf(await api.get(path, qa.tok.stu))).toEqual([400, 'INVALID_STATE']);
    expect((await api.get('/search?q=abc', null)).status).toBe(401);
    const r = await api.get('/search?q=abc', qa.tok.stu2);
    expect(r.status).toBe(200); expect(r.body.data.map((x: any) => x.id)).toEqual([q.id]);
    expect(r.body.data[0].body).toBeUndefined(); expect(r.body.data[0].snippet).toContain('ABC');
    expect(r.body.data[0].snippet).not.toContain('<mark>');
    expect((await api.get('/search?q=OnlyAnswerNeedle', qa.tok.stu2)).body.data).toEqual([]);
  });

  it('搜索通配符按字面；学生匿名打码/隐藏与软删过滤；后台含隐藏，软删需显式开启', async () => {
    const q = await qa.ask(qa.tok.stu, { anonymous: true, title: '特殊百分%下划_反斜\\', body: 'Needle' });
    await qa.ask(qa.tok.stu, { title: '没有这些符号的标题', body: '普通正文' });
    for (const kw of ['%', '_', '\\']) {
      const r = await api.get(`/search?q=${encodeURIComponent(kw)}`, qa.tok.stu2);
      expect(r.status).toBe(200); expect(r.body.data.map((x: any) => x.id)).toEqual([q.id]);
      expect(JSON.stringify(r.body)).not.toContain(qa.s.stu.id);
    }
    await api.post(`/questions/${q.id}/hide`, qa.tok.co);
    expect((await api.get('/search?q=Needle', qa.tok.stu2)).body.data).toEqual([]);
    expect((await api.get('/search?q=Needle', qa.tok.co)).body.data).toHaveLength(1);
    expect((await api.get('/search?q=Needle', qa.tok.admin)).body.data).toEqual([]);
    expect((await api.get('/admin/search?q=Needle', qa.tok.admin)).body.data[0].author.id).toBe(qa.s.stu.id);
    await api.del(`/questions/${q.id}`, qa.tok.owner);
    expect((await api.get('/admin/search?q=Needle', qa.tok.admin)).body.data).toEqual([]);
    expect((await api.get('/admin/search?q=Needle&includeDeleted=true', qa.tok.admin)).body.data).toHaveLength(1);
    expect((await api.get('/admin/search?q=Needle', qa.tok.co)).status).toBe(404);
  });

  it('搜索范围 courseId/classId/tag 与每分钟第31次429；空白不耗额度', async () => {
    const cls = await ctx.prisma.class.create({ data: { courseId: qa.cid, name: '搜索班' } });
    const tag = await ctx.prisma.tag.create({ data: { courseId: qa.cid, name: '搜索标签', slug: 'search' } });
    const q = await qa.ask(qa.tok.stu, { title: '命中关键词的问题', classId: cls.id, tagIds: [tag.id] });
    await qa.ask(qa.tok.stu, { title: '命中关键词的无班题', classId: null });
    expect((await api.get(`/search?q=关键词&courseId=${qa.cid}&classId=${cls.id}&tag=${tag.id}`, qa.tok.co)).body.data.map((x: any) => x.id)).toEqual([q.id]);
    expect((await api.get('/search?q=关键词&classId=none', qa.tok.stu)).body.data).toHaveLength(1);
    expect((await api.get(`/search?q=x&courseId=${qa.cid}`, qa.tok.outsider)).status).toBe(404);
    expect((await api.get(`/search?q=x&classId=${NIL}`, qa.tok.co)).status).toBe(404);
    await ctx.store.clear();
    expect((await api.get('/search?q=%20', qa.tok.stu2)).status).toBe(400);
    for (let i = 0; i < 30; i++) expect((await api.get('/search?q=关键词', qa.tok.stu2)).status).toBe(200);
    expect(codeOf(await api.get('/search?q=关键词', qa.tok.stu2))).toEqual([429, 'RATE_LIMITED']);
  });
});
