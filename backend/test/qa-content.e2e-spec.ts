import { TestCtx, createTestApp, resetDb } from './helpers';
import { Api, seedReadyAttachment } from './course-helpers';
import { Qa, qaScene, codeOf, NIL } from './qa-helpers';

/** 真实 HTTP + PostgreSQL，不以手动冒烟代替验收；三类内容共用同一套权限 / 状态断言。 */
describe.each(['answer', 'question-comment', 'answer-comment'] as const)('问答正式验收：%s', (kind) => {
  let ctx: TestCtx; let api: Api; let qa: Qa; let q: any; let a: any; let item: any;
  let createPath: string; let listPath: string; let itemPath: string;
  beforeAll(async () => { ctx = await createTestApp(); api = new Api(ctx); });
  afterAll(async () => { await ctx.app.close(); });
  beforeEach(async () => {
    await resetDb(ctx); qa = await qaScene(ctx, api);
    q = await qa.ask(qa.tok.stu);
    a = await qa.answer(q.id, qa.tok.co);
    createPath = kind === 'answer' ? `/questions/${q.id}/answers`
      : kind === 'question-comment' ? `/questions/${q.id}/comments` : `/answers/${a.id}/comments`;
    listPath = createPath;
    const r = await api.post(createPath, qa.tok.stu2, { body: '待验收内容' });
    expect(r.status).toBe(201); item = r.body.data;
    itemPath = `/${kind === 'answer' ? 'answers' : 'comments'}/${item.id}`;
  });

  it('创建、分页列表、作者编辑、作者软删；按定义重算计数', async () => {
    expect(item.body).toBe('待验收内容');
    const r = await api.get(`${listPath}?pageSize=1`, qa.tok.owner);
    expect(r.status).toBe(200); expect(r.body.data).toHaveLength(1);
    expect(r.body.meta.total).toBe(kind === 'answer' ? 2 : 1);
    expect((await api.patch(itemPath, qa.tok.stu2, { body: '修改后的正文' })).body.data.body).toBe('修改后的正文');
    await qa.expectCountsConsistent(q.id);
    expect((await api.del(itemPath, qa.tok.stu2)).status).toBe(204);
    expect((await api.get(listPath, qa.tok.owner)).body.data.some((x: any) => x.id === item.id)).toBe(false);
    await qa.expectCountsConsistent(q.id);
  });

  it.each([['未登录', null, 401], ['外人', 'outsider', 404], ['管理员前台', 'admin', 404], ['未任教老师', 'otherTeacher', 404]] as const)(
    '%s：创建、列表、修改、删除、管理动作均不可越权', async (_label, who, status) => {
      const token = who ? qa.tok[who] : null;
      for (const r of [await api.post(createPath, token, { body: 'x' }), await api.get(listPath, token),
        await api.patch(itemPath, token, { body: 'x' }), await api.del(itemPath, token),
        await api.post(`${itemPath}/hide`, token), await api.post(`${itemPath}/unhide`, token), await api.post(`${itemPath}/restore`, token)]) {
        expect(r.status).toBe(status);
      }
    });

  it('其他学生和老师均不能改写；学生不能删除别人或执行管理动作', async () => {
    for (const who of ['stu', 'co', 'owner'] as const) expect(codeOf(await api.patch(itemPath, qa.tok[who], { body: '越权改写' }))).toEqual([403, 'FORBIDDEN']);
    expect(codeOf(await api.del(itemPath, qa.tok.stu))).toEqual([403, 'FORBIDDEN']);
    for (const action of ['hide', 'unhide', 'restore']) expect(codeOf(await api.post(`${itemPath}/${action}`, qa.tok.stu2))).toEqual([403, 'FORBIDDEN']);
  });

  it('隐藏、取消隐藏、软删、恢复互相独立且幂等；老师和作者可见隐藏项，其他学生不可见', async () => {
    const state = async (action: string) => {
      const r = await api.post(`${itemPath}/${action}`, qa.tok.co); expect(r.status).toBe(200);
      await qa.expectCountsConsistent(q.id); return r.body.data;
    };
    expect((await state('hide')).hiddenAt).not.toBeNull(); await state('hide');
    expect((await api.get(listPath, qa.tok.stu)).body.data.some((x: any) => x.id === item.id)).toBe(false);
    expect((await api.get(listPath, qa.tok.stu2)).body.data.some((x: any) => x.id === item.id)).toBe(true);
    expect((await api.del(itemPath, qa.tok.owner)).status).toBe(204);
    const stillDeleted = await state('unhide'); expect(stillDeleted.deletedAt).not.toBeNull(); expect(stillDeleted.hiddenAt).toBeNull();
    await state('hide'); // 规则15.1：回答和追问已软删仍返回200
    const restored = await state('restore'); expect(restored.deletedAt).toBeNull(); expect(restored.hiddenAt).not.toBeNull();
    await state('restore'); expect((await state('unhide')).hiddenAt).toBeNull(); await state('unhide');
  });

  it('includeDeleted 权限矩阵及正文可恢复查看；不影响计数', async () => {
    await api.del(itemPath, qa.tok.owner);
    for (const [who, status] of [['stu', 403], ['stu2', 403], ['outsider', 404], ['admin', 404], ['co', 200], ['owner', 200]] as const) {
      const r = await api.get(`${listPath}?includeDeleted=true`, qa.tok[who]); expect(r.status).toBe(status);
      if (status === 200) expect(r.body.data.find((x: any) => x.id === item.id)).toMatchObject({ body: '待验收内容', deletedAt: expect.any(String) });
    }
    expect((await api.get(`${listPath}?includeDeleted=true`, null)).status).toBe(401);
    await qa.expectCountsConsistent(q.id);
  });

  it('后台恢复一次清两状态；非管理员404、未登录401', async () => {
    await api.post(`${itemPath}/hide`, qa.tok.co); await api.del(itemPath, qa.tok.owner);
    const path = `/admin${itemPath}/restore`;
    expect((await api.post(path, qa.tok.owner)).status).toBe(404);
    expect((await api.post(path, null)).status).toBe(401);
    const r = await api.post(path, qa.tok.admin);
    expect(r.status).toBe(200); expect(r.body.data).toMatchObject({ hiddenAt: null, deletedAt: null });
    await qa.expectCountsConsistent(q.id);
  });

  it.each(['draft', 'archived', 'closed'] as const)('%s 禁止创建，规则15.3/4；归档解除后恢复可写', async (state) => {
    if (state === 'closed') await api.patch(`/questions/${q.id}`, qa.tok.stu, { status: 'closed' });
    else await qa.setCourseStatus(state);
    expect(codeOf(await api.post(createPath, qa.tok.stu2, { body: '合法正文' }))).toEqual([409, 'INVALID_STATE']);
    if (state === 'archived') {
      for (const r of [await api.patch(itemPath, qa.tok.stu2, { body: 'x' }), await api.del(itemPath, qa.tok.owner),
        await api.post(`${itemPath}/hide`, qa.tok.co), await api.post(`${itemPath}/unhide`, qa.tok.co),
        await api.post(`${itemPath}/restore`, qa.tok.co), await api.post(`/admin${itemPath}/restore`, qa.tok.admin)]) expect(codeOf(r)).toEqual([409, 'INVALID_STATE']);
      expect((await api.patch(`/courses/${qa.cid}`, qa.tok.owner, { status: 'active' })).status).toBe(200);
      expect((await api.post(createPath, qa.tok.stu2, { body: '解除归档后' })).status).toBe(201);
    }
  });

  it('所属问题软删后一切前台写操作404，老师恢复问题后可继续；隐藏问题仅作者/老师可写', async () => {
    await api.post(`/questions/${q.id}/hide`, qa.tok.co);
    expect((await api.post(createPath, qa.tok.stu2, { body: 'x' })).status).toBe(404);
    expect((await api.post(createPath, qa.tok.stu, { body: 'x' })).status).toBe(201);
    expect((await api.post(createPath, qa.tok.co, { body: 'x' })).status).toBe(201);
    await api.del(`/questions/${q.id}`, qa.tok.owner);
    for (const r of [await api.post(createPath, qa.tok.co, { body: 'x' }), await api.patch(itemPath, qa.tok.stu2, { body: 'x' }),
      await api.del(itemPath, qa.tok.co), await api.post(`${itemPath}/hide`, qa.tok.co), await api.post(`${itemPath}/restore`, qa.tok.co)]) expect(r.status).toBe(404);
    expect((await api.post(`/questions/${q.id}/restore`, qa.tok.co)).status).toBe(200);
    await qa.expectCountsConsistent(q.id);
  });

  it('Markdown创建 reason、修改整单拒绝、非公式代码豁免、公式不豁免', async () => {
    for (const [body, reason] of [['![x](https://evil.example/a)', 'EXTERNAL_URL'], ['$![x](data:image/png;base64,AA)$', 'DATA_URI'], ['![x][ref]', 'IMAGE_REFERENCE'], ['<svg/>', 'HTML_TAG']]) {
      const r = await api.post(createPath, qa.tok.stu2, { body });
      expect(codeOf(r)).toEqual([400, 'EXTERNAL_IMAGE_NOT_ALLOWED']); expect(r.body.error.details[0]).toMatchObject({ field: 'body', reason });
      expect(codeOf(await api.patch(itemPath, qa.tok.stu2, { body }))).toEqual([400, 'EXTERNAL_IMAGE_NOT_ALLOWED']);
    }
    const img = await seedReadyAttachment(ctx, qa.s.stu2.id, qa.cid);
    for (const body of ['`![x](https://evil.example/a)`', '$a<b$', '$\\frac{1}{2}$', `![x](attachment://${img})`]) expect((await api.post(createPath, qa.tok.stu2, { body })).status).toBe(201);
    expect((await api.post(createPath, qa.tok.stu2, { body: ' ' })).status).toBe(400);
    expect((await api.post(createPath, qa.tok.stu2, { body: 'x'.repeat(kind === 'answer' ? 10001 : 2001) })).status).toBe(400);
    expect((await api.patch(`/${kind === 'answer' ? 'answers' : 'comments'}/${NIL}`, qa.tok.stu2, { body: 'x' })).status).toBe(404);
  });

  if (kind !== 'answer') it('两级追问：可回复一级，不能回复二级/跨目标/不存在的parentId', async () => {
    const r = await api.post(createPath, qa.tok.stu, { body: '二级', parentId: item.id }); expect(r.status).toBe(201);
    expect(codeOf(await api.post(createPath, qa.tok.stu, { body: '三级', parentId: r.body.data.id }))).toEqual([400, 'VALIDATION_ERROR']);
    expect(codeOf(await api.post(createPath, qa.tok.stu, { body: '不存在', parentId: NIL }))).toEqual([400, 'VALIDATION_ERROR']);
    const other = await qa.ask(qa.tok.stu);
    const c = await qa.comment(other.id, qa.tok.stu);
    expect(codeOf(await api.post(createPath, qa.tok.stu, { body: '跨目标', parentId: c.id }))).toEqual([400, 'VALIDATION_ERROR']);
    await qa.expectCountsConsistent(q.id);
  });
});
