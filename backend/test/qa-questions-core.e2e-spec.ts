import { APP_CONFIG } from '../src/config/app-config';
import { TestCtx, createTestApp, makeUser, resetDb } from './helpers';
import { Api, addMember, seedReadyAttachment, tokenOf } from './course-helpers';
import { NIL, Qa, codeOf, qaScene } from './qa-helpers';

/** 问题：创建 / 详情 / 编辑 / 删除 / 列表 / 跨课程流（api.md 第 6 节，规则第 5、9、10、14、15 条） */
describe('问答：问题的创建、详情、编辑、删除与列表', () => {
  let ctx: TestCtx; let api: Api; let qa: Qa;
  beforeAll(async () => { ctx = await createTestApp(); api = new Api(ctx); });
  afterAll(async () => { await ctx.app.close(); });
  beforeEach(async () => { await resetDb(ctx); qa = await qaScene(ctx, api); });

  const cfg = () => ctx.app.get(APP_CONFIG);

  // ================================================================== POST /courses/:courseId/questions
  describe('POST /courses/:courseId/questions', () => {
    it('学生提问 201：返回详情（状态 open、计数为 0、editedAt 为 null、带正文），默认班级取成员记录上的班级', async () => {
      const cls = await ctx.prisma.class.create({ data: { courseId: qa.cid, name: '一班' } });
      await ctx.prisma.courseMember.updateMany({ where: { courseId: qa.cid, userId: qa.s.stu.id }, data: { classId: cls.id } });
      const q = await qa.ask(qa.tok.stu, { title: '  红黑树怎么旋转？  ' });
      expect(q).toMatchObject({
        courseId: qa.cid, courseName: '数据结构', classId: cls.id, className: '一班', title: '红黑树怎么旋转？', body: '插入后如何旋转',
        status: 'open', isAnonymous: false, acceptedAnswerId: null, hasAcceptedAnswer: false, pinnedAt: null, editedAt: null,
        voteCount: 0, answerCount: 0, commentCount: 0, voted: false, hiddenAt: null, deletedAt: null, attachments: [], tags: [],
      });
      expect(q.author).toMatchObject({ id: qa.s.stu.id, displayName: '学生甲', role: 'student', isAnonymous: false });
      expect(q.viewCount).toBe(0);
    });

    it('老师（负责人 / 共同授课）也能提问；显式 classId: null 表示不分班；tagIds 属于本课', async () => {
      const tag = await ctx.prisma.tag.create({ data: { courseId: qa.cid, name: '树', slug: 'tree' } });
      const a = await qa.ask(qa.tok.owner, { classId: null, tagIds: [tag.id] });
      expect(a.classId).toBeNull();
      expect(a.tags).toEqual([{ id: tag.id, name: '树', slug: 'tree' }]);
      expect((await qa.ask(qa.tok.co)).author.role).toBe('teacher');
    });

    it.each([
      ['未登录', null, 401, 'UNAUTHORIZED'],
      ['非本课成员（别的课的学生）', 'outsider', 404, 'NOT_FOUND'],
      ['别班老师（未任教）', 'otherTeacher', 404, 'NOT_FOUND'],
      ['管理员（前台永远不是成员）', 'admin', 404, 'NOT_FOUND'],
    ])('权限矩阵：%s → %i %s', async (_n, who, status, code) => {
      const r = await api.post(`/courses/${qa.cid}/questions`, who ? qa.tok[who as 'outsider'] : null, { title: '这是一个问题标题', body: 'x' });
      expect(codeOf(r)).toEqual([status, code]);
      expect(await ctx.prisma.question.count()).toBe(0);
    });

    it('课程不存在 / id 不是 uuid → 404', async () => {
      expect((await api.post(`/courses/${NIL}/questions`, qa.tok.stu, { title: '这是一个问题标题', body: 'x' })).status).toBe(404);
      expect((await api.post(`/courses/abc/questions`, qa.tok.stu, { title: '这是一个问题标题', body: 'x' })).status).toBe(404);
    });

    it('匿名：学生可匿名（anonymous 与 isAnonymous 同义）；老师提交 true → 403 ANONYMOUS_NOT_ALLOWED；总开关关闭 → 400', async () => {
      const q = await qa.ask(qa.tok.stu, { anonymous: true });
      expect(q.isAnonymous).toBe(true);
      // 提问者本人看得到自己
      expect(q.author.id).toBe(qa.s.stu.id);
      for (const who of ['owner', 'co'] as const) {
        const r = await api.post(`/courses/${qa.cid}/questions`, qa.tok[who], { title: '这是一个问题标题', body: 'x', isAnonymous: true });
        expect(codeOf(r)).toEqual([403, 'ANONYMOUS_NOT_ALLOWED']);
      }
      const c = cfg();
      c.anonymousQuestionsEnabled = false;
      try {
        const r = await api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, { title: '这是一个问题标题', body: 'x', isAnonymous: true });
        expect(codeOf(r)).toEqual([400, 'VALIDATION_ERROR']);
      } finally { c.anonymousQuestionsEnabled = true; }
    });

    it('匿名提问对其他学生打码、对提问者本人与本课老师显示真名，不在任何响应里泄露作者 id / 昵称', async () => {
      const q = await qa.ask(qa.tok.stu, { anonymous: true });
      const asStu2 = await api.get(`/questions/${q.id}`, qa.tok.stu2);
      expect(asStu2.body.data.author).toEqual({ id: null, displayName: null, avatarUrl: null, role: 'student', isAnonymous: true });
      const list = await api.get(`/courses/${qa.cid}/questions`, qa.tok.stu2);
      const feed = await api.get('/questions', qa.tok.stu2);
      for (const r of [asStu2, list, feed]) {
        const txt = JSON.stringify(r.body);
        expect(txt).not.toContain(qa.s.stu.id);
        expect(txt).not.toContain('学生甲');
      }
      expect((await api.get(`/questions/${q.id}`, qa.tok.co)).body.data.author.id).toBe(qa.s.stu.id);
      expect((await api.get(`/questions/${q.id}`, qa.tok.stu)).body.data.author.id).toBe(qa.s.stu.id);
    });

    it('校验：标题 5–80 字（按码点）、正文 ≤ 10000、正文不能为空、空白标题、字段类型', async () => {
      const post = (b: object) => api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, b);
      for (const b of [
        { title: '四个字啊', body: 'x' }, { title: '题'.repeat(81), body: 'x' }, { title: '     ', body: 'x' },
        { title: '这是一个问题标题', body: 'x'.repeat(10001) }, { title: '这是一个问题标题' }, { title: '这是一个问题标题', body: '   ' },
        { title: 123, body: 'x' }, { title: '这是一个问题标题', body: 'x', tagIds: ['不是uuid'] }, { title: '这是一个问题标题', body: 'x', isAnonymous: 'yes' },
      ]) {
        expect(codeOf(await post(b))).toEqual([400, 'VALIDATION_ERROR']);
      }
      expect((await post({ title: '五个字的标题', body: 'x' })).status).toBe(201);
      expect((await post({ title: '😀'.repeat(80), body: 'x'.repeat(10000) })).status).toBe(201);
      expect((await post({ title: '这是一个问题标题', body: '```\nconsole.log(1)\n```' })).status).toBe(201); // 只有代码
      expect((await post({ title: '这是一个问题标题', body: '$a^2+b^2=c^2$' })).status).toBe(201); // 只有公式
      const img = await seedReadyAttachment(ctx, qa.s.stu.id, qa.cid);
      expect((await post({ title: '这是一个问题标题', body: `![图](attachment://${img})` })).status).toBe(201); // 只有图片
    });

    it('班级 / 标签必须属于本课：别的课的班级、不存在的标签 → 400 VALIDATION_ERROR', async () => {
      const other = await ctx.prisma.course.create({ data: { name: '别的课', ownerId: qa.s.otherTeacher.id, createdById: qa.s.otherTeacher.id, joinCode: 'XXXXXXXXXXXX', joinCodeExpiresAt: new Date(Date.now() + 1e9) } });
      const cls = await ctx.prisma.class.create({ data: { courseId: other.id, name: '外班' } });
      const tag = await ctx.prisma.tag.create({ data: { courseId: other.id, name: '外', slug: 'x' } });
      const post = (b: object) => api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, { title: '这是一个问题标题', body: 'x', ...b });
      expect(codeOf(await post({ classId: cls.id }))).toEqual([400, 'VALIDATION_ERROR']);
      expect(codeOf(await post({ tagIds: [tag.id] }))).toEqual([400, 'VALIDATION_ERROR']);
      expect(codeOf(await post({ tagIds: [NIL] }))).toEqual([400, 'VALIDATION_ERROR']);
      expect(await ctx.prisma.question.count()).toBe(0);
    });

    it('Markdown：外链 / data: / 引用式 / 被禁标签整单拒绝 400 EXTERNAL_IMAGE_NOT_ALLOWED，并带 details[0].reason（规则第 14 条）', async () => {
      const post = (body: string) => api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, { title: '这是一个问题标题', body });
      const r = await post('看图 ![x](https://evil.example/a.png)');
      expect(codeOf(r)).toEqual([400, 'EXTERNAL_IMAGE_NOT_ALLOWED']);
      expect(r.body.error.details).toEqual([{ field: 'body', message: expect.any(String), reason: 'EXTERNAL_URL' }]);
      const reasons: Array<[string, string]> = [
        ['![x](data:image/png;base64,AAAA)', 'DATA_URI'], ['![x][ref]', 'IMAGE_REFERENCE'], ['<img src=x>', 'HTML_TAG'],
        ['$![x](http://a/b.png)$', 'EXTERNAL_URL'], ['<img src=x> 然后 ![a][r]', 'HTML_TAG'],
      ];
      for (const [body, reason] of reasons) {
        const rr = await post(body);
        expect([rr.status, rr.body.error.details[0].reason]).toEqual([400, reason]);
      }
      expect(await ctx.prisma.question.count()).toBe(0);
    });

    it('代码里的外链图片 / 裸 <img> 豁免（只有代码豁免），代码外合法的 attachment:// 照常；公式里的外链不豁免', async () => {
      const post = (body: string) => api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, { title: '这是一个问题标题', body });
      expect((await post('```html\n<img src="https://evil.example/a.png">\n```')).status).toBe(201);
      const img = await seedReadyAttachment(ctx, qa.s.stu.id, qa.cid);
      expect((await post('行内 `![x](https://evil.example/a.png)` 与 ![ok](attachment://' + img + ')')).status).toBe(201);
      expect((await post('$a<b$ 与 $\\frac{1}{2}$ 与 $[a](b)$')).status).toBe(201);
      expect((await post('$$\n![x](https://evil.example/a.png)\n$$')).status).toBe(400);
      expect((await post('$\\texttt{![](http://x)}$')).status).toBe(400);
    });

    it('归档 409、草稿 409（规则第 15 条第 3 款）；404 / 403 先于 409，409 先于 400 校验', async () => {
      await qa.setCourseStatus('archived');
      expect(codeOf(await api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, { title: '这是一个问题标题', body: 'x' }))).toEqual([409, 'INVALID_STATE']);
      expect(codeOf(await api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, { title: '这是一个问题标题', body: '![x](http://e/a.png)' }))).toEqual([409, 'INVALID_STATE']);
      expect((await api.post(`/courses/${qa.cid}/questions`, qa.tok.outsider, { title: '这是一个问题标题', body: 'x' })).status).toBe(404);
      await qa.setCourseStatus('draft');
      expect(codeOf(await api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, { title: '这是一个问题标题', body: 'x' }))).toEqual([409, 'INVALID_STATE']);
      expect(codeOf(await api.post(`/courses/${qa.cid}/questions`, qa.tok.owner, { title: '这是一个问题标题', body: 'x' }))).toEqual([409, 'INVALID_STATE']);
      expect(await ctx.prisma.question.count()).toBe(0);
      await qa.setCourseStatus('active');
      expect((await api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, { title: '这是一个问题标题', body: 'x' })).status).toBe(201);
    });

    it('写操作限流：每用户每分钟 qaWriteMaxPerMinute 次，超出 429 RATE_LIMITED；别的用户不受影响', async () => {
      const c = cfg(); const old = c.qaWriteMaxPerMinute; c.qaWriteMaxPerMinute = 2;
      try {
        await qa.ask(qa.tok.stu); await qa.ask(qa.tok.stu);
        const r = await api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, { title: '这是一个问题标题', body: 'x' });
        expect(codeOf(r)).toEqual([429, 'RATE_LIMITED']);
        expect((await api.post(`/courses/${qa.cid}/questions`, qa.tok.stu2, { title: '这是一个问题标题', body: 'x' })).status).toBe(201);
      } finally { c.qaWriteMaxPerMinute = old; }
    });
  });

  // ================================================================== GET /questions/:id
  describe('GET /questions/:id', () => {
    it.each([
      ['未登录', null, 401], ['非本课成员', 'outsider', 404], ['管理员（前台）', 'admin', 404], ['别班老师', 'otherTeacher', 404],
      ['学生（非作者）', 'stu2', 200], ['作者', 'stu', 200], ['共同授课老师', 'co', 200], ['负责人', 'owner', 200],
    ])('权限矩阵：%s → %i', async (_n, who, status) => {
      const q = await qa.ask(qa.tok.stu);
      expect((await api.get(`/questions/${q.id}`, who ? qa.tok[who as 'stu'] : null)).status).toBe(status);
    });

    it('id 不是 uuid / 不存在 → 404；浏览次数同一用户 30 分钟内只记一次，换人再记', async () => {
      expect((await api.get('/questions/abc', qa.tok.stu)).status).toBe(404);
      expect((await api.get(`/questions/${NIL}`, qa.tok.stu)).status).toBe(404);
      const q = await qa.ask(qa.tok.stu);
      await api.get(`/questions/${q.id}`, qa.tok.stu2); await api.get(`/questions/${q.id}`, qa.tok.stu2);
      expect((await qa.question(q.id)).viewCount).toBe(1);
      await api.get(`/questions/${q.id}`, qa.tok.co);
      expect((await qa.question(q.id)).viewCount).toBe(2);
    });

    it('隐藏：其他学生 404，作者与本课老师可见；软删：作者 404，本课老师可见（带 deletedAt），管理员前台 404', async () => {
      const q = await qa.ask(qa.tok.stu);
      await ctx.prisma.question.update({ where: { id: q.id }, data: { hiddenAt: new Date() } });
      expect(codeOf(await api.get(`/questions/${q.id}`, qa.tok.stu2))).toEqual([404, 'NOT_FOUND']);
      for (const who of ['stu', 'co', 'owner'] as const) {
        const r = await api.get(`/questions/${q.id}`, qa.tok[who]);
        expect([r.status, r.body.data.status, r.body.data.hiddenAt === null]).toEqual([200, 'hidden', false]);
      }
      await ctx.prisma.question.update({ where: { id: q.id }, data: { hiddenAt: null, deletedAt: new Date() } });
      for (const who of ['stu', 'stu2', 'outsider', 'admin'] as const) expect((await api.get(`/questions/${q.id}`, qa.tok[who])).status).toBe(404);
      const t = await api.get(`/questions/${q.id}`, qa.tok.co);
      expect([t.status, t.body.data.deletedAt === null]).toEqual([200, false]);
      expect(t.body.data.body).toBe('插入后如何旋转');
    });

    it('voted 反映当前用户的点赞；被采纳的回答 id 出现在 acceptedAnswerId', async () => {
      const q = await qa.ask(qa.tok.stu);
      await api.put(`/questions/${q.id}/vote`, qa.tok.stu2);
      expect((await api.get(`/questions/${q.id}`, qa.tok.stu2)).body.data).toMatchObject({ voted: true, voteCount: 1 });
      expect((await api.get(`/questions/${q.id}`, qa.tok.co)).body.data).toMatchObject({ voted: false, voteCount: 1 });
    });
  });

  // ================================================================== PATCH /questions/:id
  describe('PATCH /questions/:id', () => {
    it('作者改标题 / 正文：200，写 editedAt；内容没变不写 editedAt；已有回答、已采纳后仍可改', async () => {
      const q = await qa.ask(qa.tok.stu);
      const same = await api.patch(`/questions/${q.id}`, qa.tok.stu, { title: q.title, body: q.body });
      expect([same.status, same.body.data.editedAt]).toEqual([200, null]);
      const r = await api.patch(`/questions/${q.id}`, qa.tok.stu, { title: '改过的标题标题', body: '改过的正文' });
      expect(r.status).toBe(200);
      expect(r.body.data).toMatchObject({ title: '改过的标题标题', body: '改过的正文' });
      expect(r.body.data.editedAt).toEqual(expect.any(String));
      const a = await qa.answer(q.id, qa.tok.co);
      expect((await api.post(`/questions/${q.id}/accepted-answer`, qa.tok.stu, { answerId: a.id })).status).toBe(200);
      const r2 = await api.patch(`/questions/${q.id}`, qa.tok.stu, { body: '采纳后还能改' });
      expect([r2.status, r2.body.data.body]).toEqual([200, '采纳后还能改']);
    });

    it('改班级 / 标签；isAnonymous 不可改（被忽略或拒绝，值不变）', async () => {
      const cls = await ctx.prisma.class.create({ data: { courseId: qa.cid, name: '二班' } });
      const tag = await ctx.prisma.tag.create({ data: { courseId: qa.cid, name: '树', slug: 'tree' } });
      const q = await qa.ask(qa.tok.stu);
      const r = await api.patch(`/questions/${q.id}`, qa.tok.stu, { classId: cls.id, tagIds: [tag.id] });
      expect(r.status).toBe(200);
      expect([r.body.data.classId, r.body.data.tags.length]).toEqual([cls.id, 1]);
      const r2 = await api.patch(`/questions/${q.id}`, qa.tok.stu, { isAnonymous: true, title: '标题标题标题' });
      expect([200, 400]).toContain(r2.status);
      expect((await qa.question(q.id)).isAnonymous).toBe(false);
    });

    it.each([
      ['老师（负责人）改学生正文', 'owner', 403], ['老师（共同授课）', 'co', 403], ['其他学生', 'stu2', 403],
      ['非成员', 'outsider', 404], ['管理员', 'admin', 404], ['别班老师', 'otherTeacher', 404], ['未登录', null, 401],
    ])('权限矩阵（改内容）：%s → %i', async (_n, who, status) => {
      const q = await qa.ask(qa.tok.stu);
      const r = await api.patch(`/questions/${q.id}`, who ? qa.tok[who as 'stu'] : null, { body: '被改写' });
      expect(r.status).toBe(status);
      expect((await qa.question(q.id)).body).toBe('插入后如何旋转');
    });

    it('关闭 / 重新打开（规则第 15 条第 8 款）：作者或本课老师可操作，其他学生 403；重开时有采纳落 answered，没有落 open', async () => {
      const q = await qa.ask(qa.tok.stu);
      const closedByAuthor = await api.patch(`/questions/${q.id}`, qa.tok.stu, { status: 'closed' });
      expect([closedByAuthor.status, closedByAuthor.body.data.status, closedByAuthor.body.data.editedAt]).toEqual([200, 'closed', null]);
      expect((await api.patch(`/questions/${q.id}`, qa.tok.stu2, { status: 'open' })).status).toBe(403);
      const reopened = await api.patch(`/questions/${q.id}`, qa.tok.co, { status: 'open' });
      expect([reopened.status, reopened.body.data.status]).toEqual([200, 'open']);
      const closedByTeacher = await api.patch(`/questions/${q.id}`, qa.tok.owner, { status: 'closed' });
      expect(closedByTeacher.body.data.status).toBe('closed');
      // 有采纳回答：先开、答、采纳、关闭、重开 → answered
      await api.patch(`/questions/${q.id}`, qa.tok.owner, { status: 'open' });
      const a = await qa.answer(q.id, qa.tok.co);
      await api.post(`/questions/${q.id}/accepted-answer`, qa.tok.stu, { answerId: a.id });
      expect((await api.patch(`/questions/${q.id}`, qa.tok.stu, { status: 'closed' })).body.data.status).toBe('closed');
      const re = await api.patch(`/questions/${q.id}`, qa.tok.stu, { status: 'open' });
      expect([re.status, re.body.data.status, re.body.data.acceptedAnswerId]).toEqual([200, 'answered', a.id]);
      // 取消采纳后重开 → open
      await api.del(`/questions/${q.id}/accepted-answer`, qa.tok.stu);
      await api.patch(`/questions/${q.id}`, qa.tok.stu, { status: 'closed' });
      expect((await api.patch(`/questions/${q.id}`, qa.tok.stu, { status: 'open' })).body.data.status).toBe('open');
    });

    it.each([
      ['title', false], ['body', false], ['title', true], ['body', true],
    ] as const)('规则15.10：非作者本课老师混status与%s（同值=%s）403且整单无业务写入', async (field, same) => {
      const q = await qa.ask(qa.tok.stu);
      const snapshot = async () => ({
        question: await qa.question(q.id),
        course: await ctx.prisma.course.findUniqueOrThrow({ where: { id: qa.cid } }),
        tags: await ctx.prisma.questionTag.findMany({ where: { questionId: q.id }, orderBy: { tagId: 'asc' } }),
        notifications: await ctx.prisma.notification.findMany({ orderBy: { id: 'asc' } }),
      });
      const before = await snapshot();
      const r = await api.patch(`/questions/${q.id}`, qa.tok.co, {
        status: 'closed', [field]: same ? q[field] : (field === 'title' ? '老师不应改写标题' : '老师不应改写正文'),
      });
      expect(codeOf(r)).toEqual([403, 'FORBIDDEN']);
      expect(await snapshot()).toEqual(before);
    });

    it('规则15.10：已有非空editedAt后仅改status保持原时间', async () => {
      const q = await qa.ask(qa.tok.stu);
      ctx.clock.freeze();
      const edited = await api.patch(`/questions/${q.id}`, qa.tok.stu, { body: '先由作者实际编辑正文' });
      expect(edited.status).toBe(200);
      expect(edited.body.data.editedAt).toEqual(expect.any(String));
      const original = edited.body.data.editedAt;
      ctx.clock.advance(60_000);
      const closed = await api.patch(`/questions/${q.id}`, qa.tok.co, { status: 'closed' });
      expect(closed.status).toBe(200);
      expect(closed.body.data).toMatchObject({ status: 'closed', editedAt: original });
      ctx.clock.advance(60_000);
      const opened = await api.patch(`/questions/${q.id}`, qa.tok.stu, { status: 'open' });
      expect(opened.status).toBe(200);
      expect(opened.body.data).toMatchObject({ status: 'open', editedAt: original });
      expect((await qa.question(q.id)).editedAt?.toISOString()).toBe(original);
    });

    it('校验：空请求体 / 非法 status / 标题或正文不合法 / 外链图片 → 400；404 先于 400 的 DTO 之外的业务判定', async () => {
      const q = await qa.ask(qa.tok.stu);
      for (const b of [{}, { status: 'answered' }, { status: 'hidden' }, { title: '短' }, { body: '' }, { body: 'x'.repeat(10001) }]) {
        expect(codeOf(await api.patch(`/questions/${q.id}`, qa.tok.stu, b))).toEqual([400, 'VALIDATION_ERROR']);
      }
      const r = await api.patch(`/questions/${q.id}`, qa.tok.stu, { body: '![x][nope]' });
      expect([r.status, r.body.error.code, r.body.error.details[0].reason]).toEqual([400, 'EXTERNAL_IMAGE_NOT_ALLOWED', 'IMAGE_REFERENCE']);
      expect((await qa.question(q.id)).body).toBe('插入后如何旋转');
    });

    it('归档 409；已软删 404；id 非法 404', async () => {
      const q = await qa.ask(qa.tok.stu);
      await qa.setCourseStatus('archived');
      expect(codeOf(await api.patch(`/questions/${q.id}`, qa.tok.stu, { body: 'x' }))).toEqual([409, 'INVALID_STATE']);
      expect(codeOf(await api.patch(`/questions/${q.id}`, qa.tok.owner, { status: 'closed' }))).toEqual([409, 'INVALID_STATE']);
      await qa.setCourseStatus('active');
      await ctx.prisma.question.update({ where: { id: q.id }, data: { deletedAt: new Date() } });
      expect((await api.patch(`/questions/${q.id}`, qa.tok.stu, { body: 'x' })).status).toBe(404);
      expect((await api.patch(`/questions/abc`, qa.tok.stu, { body: 'x' })).status).toBe(404);
    });
  });

  // ================================================================== DELETE /questions/:id
  describe('DELETE /questions/:id', () => {
    it('作者软删 204：作者 404、老师仍可见（带 deletedAt）；列表里不再出现；置顶名额释放', async () => {
      const q = await qa.ask(qa.tok.stu);
      await api.post(`/questions/${q.id}/pin`, qa.tok.owner);
      expect((await api.del(`/questions/${q.id}`, qa.tok.stu)).status).toBe(204);
      expect((await api.get(`/questions/${q.id}`, qa.tok.stu)).status).toBe(404);
      const t = await api.get(`/questions/${q.id}`, qa.tok.co);
      expect([t.status, t.body.data.deletedAt === null, t.body.data.pinnedAt]).toEqual([200, false, null]);
      expect((await api.get(`/courses/${qa.cid}/questions`, qa.tok.stu)).body.data).toEqual([]);
      expect(await ctx.prisma.question.count({ where: { id: q.id, deletedAt: { not: null } } })).toBe(1);
    });

    it('老师软删别人的问题 204；其他学生 403；已软删再删 404；重复由老师恢复后可再删', async () => {
      const q = await qa.ask(qa.tok.stu);
      expect(codeOf(await api.del(`/questions/${q.id}`, qa.tok.stu2))).toEqual([403, 'FORBIDDEN']);
      expect((await api.del(`/questions/${q.id}`, qa.tok.co)).status).toBe(204);
      expect((await api.del(`/questions/${q.id}`, qa.tok.co)).status).toBe(404);
      expect((await api.post(`/questions/${q.id}/restore`, qa.tok.co)).status).toBe(200);
      expect((await api.del(`/questions/${q.id}`, qa.tok.owner)).status).toBe(204);
    });

    it('已有被采纳回答：提问者删除 403 QUESTION_LOCKED，老师仍可软删；取消采纳后提问者可删', async () => {
      const q = await qa.ask(qa.tok.stu);
      const a = await qa.answer(q.id, qa.tok.co);
      await api.post(`/questions/${q.id}/accepted-answer`, qa.tok.stu, { answerId: a.id });
      expect(codeOf(await api.del(`/questions/${q.id}`, qa.tok.stu))).toEqual([403, 'QUESTION_LOCKED']);
      await api.del(`/questions/${q.id}/accepted-answer`, qa.tok.stu);
      expect((await api.del(`/questions/${q.id}`, qa.tok.stu)).status).toBe(204);
      const q2 = await qa.ask(qa.tok.stu);
      const a2 = await qa.answer(q2.id, qa.tok.co);
      await api.post(`/questions/${q2.id}/accepted-answer`, qa.tok.stu, { answerId: a2.id });
      expect((await api.del(`/questions/${q2.id}`, qa.tok.owner)).status).toBe(204);
    });

    it.each([['未登录', null, 401], ['非成员', 'outsider', 404], ['管理员', 'admin', 404], ['别班老师', 'otherTeacher', 404]])(
      '权限矩阵：%s → %i', async (_n, who, status) => {
        const q = await qa.ask(qa.tok.stu);
        expect((await api.del(`/questions/${q.id}`, who ? qa.tok[who as 'stu'] : null)).status).toBe(status);
        expect((await qa.question(q.id)).deletedAt).toBeNull();
      });

    it('归档课程 409，数据不变', async () => {
      const q = await qa.ask(qa.tok.stu);
      await qa.setCourseStatus('archived');
      expect(codeOf(await api.del(`/questions/${q.id}`, qa.tok.stu))).toEqual([409, 'INVALID_STATE']);
      expect(codeOf(await api.del(`/questions/${q.id}`, qa.tok.owner))).toEqual([409, 'INVALID_STATE']);
      expect((await qa.question(q.id)).deletedAt).toBeNull();
    });
  });

  // ================================================================== 列表
  describe('GET /courses/:courseId/questions', () => {
    it.each([
      ['未登录', null, 401], ['非成员', 'outsider', 404], ['管理员（前台）', 'admin', 404], ['别班老师', 'otherTeacher', 404],
      ['学生', 'stu', 200], ['老师', 'co', 200],
    ])('权限矩阵：%s → %i', async (_n, who, status) => {
      expect((await api.get(`/courses/${qa.cid}/questions`, who ? qa.tok[who as 'stu'] : null)).status).toBe(status);
    });

    it('分页 meta、列表项字段（不含 body）；pageSize 上限 50、非法参数 400', async () => {
      for (let i = 0; i < 3; i++) await qa.ask(qa.tok.stu, { title: `第${i}个问题的标题` });
      const r = await api.get(`/courses/${qa.cid}/questions?pageSize=2&page=2`, qa.tok.stu2);
      expect(r.body.meta).toEqual({ page: 2, pageSize: 2, total: 3 });
      expect(r.body.data).toHaveLength(1);
      expect(r.body.data[0].body).toBeUndefined();
      expect(r.body.data[0]).toMatchObject({ courseName: '数据结构', commentCount: 0, hasAcceptedAnswer: false });
      for (const qs of ['pageSize=51', 'pageSize=0', 'page=0', 'page=x', 'status=bogus', 'includeDeleted=maybe', 'tag=abc', 'authorId=abc']) {
        expect((await api.get(`/courses/${qa.cid}/questions?${qs}`, qa.tok.stu)).status).toBe(400);
      }
    });

    it('排序：置顶在前（pinnedAt 倒序），其余按 lastActivityAt 倒序（有回答的问题会浮上来）', async () => {
      const a = await qa.ask(qa.tok.stu, { title: '问题甲甲甲甲甲' });
      const b = await qa.ask(qa.tok.stu, { title: '问题乙乙乙乙乙' });
      const c = await qa.ask(qa.tok.stu, { title: '问题丙丙丙丙丙' });
      const ids = async () => (await api.get(`/courses/${qa.cid}/questions`, qa.tok.stu)).body.data.map((x: any) => x.id);
      await ctx.prisma.question.updateMany({ where: { id: a.id }, data: { lastActivityAt: new Date(Date.now() - 3000) } });
      await ctx.prisma.question.updateMany({ where: { id: b.id }, data: { lastActivityAt: new Date(Date.now() - 2000) } });
      await ctx.prisma.question.updateMany({ where: { id: c.id }, data: { lastActivityAt: new Date(Date.now() - 1000) } });
      expect(await ids()).toEqual([c.id, b.id, a.id]);
      await qa.answer(a.id, qa.tok.co);
      expect(await ids()).toEqual([a.id, c.id, b.id]);
      await api.post(`/questions/${b.id}/pin`, qa.tok.owner);
      expect(await ids()).toEqual([b.id, a.id, c.id]);
      await api.post(`/questions/${c.id}/pin`, qa.tok.owner);
      expect(await ids()).toEqual([c.id, b.id, a.id]);
    });

    it('学生看不到别人隐藏的问题（看得到自己的）；老师都看得到；软删对所有人不出现', async () => {
      const mine = await qa.ask(qa.tok.stu, { title: '我的隐藏问题问题' });
      const theirs = await qa.ask(qa.tok.stu2, { title: '别人的隐藏问题' });
      const gone = await qa.ask(qa.tok.stu2, { title: '被删除的问题问题' });
      await qa.ask(qa.tok.stu2, { title: '正常的问题问题问' });
      await ctx.prisma.question.updateMany({ where: { id: { in: [mine.id, theirs.id] } }, data: { hiddenAt: new Date() } });
      await ctx.prisma.question.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });
      const titles = async (who: 'stu' | 'co', qs = '') => (await api.get(`/courses/${qa.cid}/questions${qs}`, qa.tok[who])).body.data.map((x: any) => x.title).sort();
      expect(await titles('stu')).toEqual(['我的隐藏问题问题', '正常的问题问题问'].sort());
      expect(await titles('co')).toEqual(['我的隐藏问题问题', '别人的隐藏问题', '正常的问题问题问'].sort());
      expect((await api.get(`/courses/${qa.cid}/questions?status=hidden`, qa.tok.co)).body.data).toHaveLength(2);
      expect((await api.get(`/courses/${qa.cid}/questions?status=hidden`, qa.tok.stu)).body.data).toHaveLength(1);
    });

    it('includeDeleted=true（规则第 10 条）：老师额外看到软删项（带 deletedAt 与正文），学生 403，非成员 / 管理员 404，未登录 401；不影响计数', async () => {
      const q = await qa.ask(qa.tok.stu, { title: '被删除的问题问题' });
      await qa.answer(q.id, qa.tok.co);
      await api.del(`/questions/${q.id}`, qa.tok.owner);
      const live = await qa.ask(qa.tok.stu, { title: '活着的问题问题问' });
      const url = `/courses/${qa.cid}/questions?includeDeleted=true`;
      const t = await api.get(url, qa.tok.co);
      expect(t.body.data.map((x: any) => x.id).sort()).toEqual([q.id, live.id].sort());
      const deleted = t.body.data.find((x: any) => x.id === q.id);
      expect(deleted.deletedAt).toEqual(expect.any(String));
      expect(deleted.answerCount).toBe(1);
      expect(t.body.meta.total).toBe(2);
      expect((await api.get(`/courses/${qa.cid}/questions?includeDeleted=false`, qa.tok.co)).body.data).toHaveLength(1);
      expect(codeOf(await api.get(url, qa.tok.stu))).toEqual([403, 'FORBIDDEN']);
      expect(codeOf(await api.get(url, qa.tok.outsider))).toEqual([404, 'NOT_FOUND']);
      expect(codeOf(await api.get(url, qa.tok.admin))).toEqual([404, 'NOT_FOUND']);
      expect(codeOf(await api.get(url, null))).toEqual([401, 'UNAUTHORIZED']);
      // includeDeleted=false 对学生不报错
      expect((await api.get(`/courses/${qa.cid}/questions?includeDeleted=false`, qa.tok.stu)).status).toBe(200);
    });

    it('筛选：status、mine、authorId（不暴露他人匿名提问）、classId（all / none / unassigned / 具体班）、tag', async () => {
      const cls = await ctx.prisma.class.create({ data: { courseId: qa.cid, name: '一班' } });
      const tag = await ctx.prisma.tag.create({ data: { courseId: qa.cid, name: '树', slug: 'tree' } });
      const q1 = await qa.ask(qa.tok.stu, { title: '一班的问题问题问', classId: cls.id, tagIds: [tag.id] });
      const q2 = await qa.ask(qa.tok.stu2, { title: '未分班的问题问题', classId: null });
      const q3 = await qa.ask(qa.tok.stu2, { title: '匿名的问题问题问', classId: null, anonymous: true });
      const a = await qa.answer(q2.id, qa.tok.co);
      await api.post(`/questions/${q2.id}/accepted-answer`, qa.tok.stu2, { answerId: a.id }).catch(() => null);
      const list = async (qs: string, who = 'stu') => (await api.get(`/courses/${qa.cid}/questions?${qs}`, qa.tok[who as 'stu'])).body.data.map((x: any) => x.id);
      expect(await list(`classId=${cls.id}`)).toEqual([q1.id]);
      expect((await list('classId=none')).sort()).toEqual([q2.id, q3.id].sort());
      expect((await list('classId=UNASSIGNED')).sort()).toEqual([q2.id, q3.id].sort());
      expect((await list('classId=all')).sort()).toEqual([q1.id, q2.id, q3.id].sort());
      expect(await list(`tag=${tag.id}`)).toEqual([q1.id]);
      expect(await list('mine=true')).toEqual([q1.id]);
      expect((await list('mine=true', 'stu2')).sort()).toEqual([q2.id, q3.id].sort());
      // 学生按他人 authorId 过滤：拿不到对方的匿名提问；老师可以
      expect(await list(`authorId=${qa.s.stu2.id}`)).toEqual([q2.id]);
      expect((await list(`authorId=${qa.s.stu2.id}`, 'co')).sort()).toEqual([q2.id, q3.id].sort());
      expect(await list('status=answered')).toEqual([q2.id]);
      expect((await list('status=open')).sort()).toEqual([q1.id, q3.id].sort());
      expect(codeOf(await api.get(`/courses/${qa.cid}/questions?classId=${NIL}`, qa.tok.stu))).toEqual([404, 'NOT_FOUND']);
      expect(codeOf(await api.get(`/courses/${qa.cid}/questions?classId=nonsense`, qa.tok.stu))).toEqual([400, 'VALIDATION_ERROR']);
    });
  });

  describe('GET /questions（跨课程问题流）', () => {
    it('只含我加入 / 任教的课程；courseId 无权限 404；管理员前台为空（有 courseId 则 404）；未登录 401', async () => {
      await qa.ask(qa.tok.stu);
      const other = await ctx.prisma.course.create({ data: { name: '别的课', ownerId: qa.s.otherTeacher.id, createdById: qa.s.otherTeacher.id, joinCode: 'YYYYYYYYYYYY', joinCodeExpiresAt: new Date(Date.now() + 1e9), status: 'active' } });
      await ctx.prisma.courseMember.create({ data: { courseId: other.id, userId: qa.s.otherTeacher.id, role: 'teacher' } });
      await ctx.prisma.question.create({ data: { courseId: other.id, authorId: qa.s.otherTeacher.id, title: '别课的问题', body: 'x' } });
      expect((await api.get('/questions', qa.tok.stu)).body.data).toHaveLength(1);
      expect((await api.get('/questions', qa.tok.outsider)).body.data).toHaveLength(0);
      expect(codeOf(await api.get(`/questions?courseId=${other.id}`, qa.tok.stu))).toEqual([404, 'NOT_FOUND']);
      expect((await api.get('/questions', qa.tok.admin)).body.data).toEqual([]);
      expect((await api.get(`/questions?courseId=${qa.cid}`, qa.tok.admin)).status).toBe(404);
      expect((await api.get('/questions', null)).status).toBe(401);
      expect((await api.get('/questions?sort=bogus', qa.tok.stu)).status).toBe(400);
    });

    it('置顶只在课程内生效：跨课程流按 createdAt 倒序，不把置顶提到顶部；软删 / 他人隐藏不进流，老师看得到隐藏', async () => {
      const a = await qa.ask(qa.tok.stu, { title: '先发的问题问题问' });
      const b = await qa.ask(qa.tok.stu, { title: '后发的问题问题问' });
      await api.post(`/questions/${a.id}/pin`, qa.tok.owner);
      expect((await api.get('/questions', qa.tok.stu2)).body.data.map((x: any) => x.id)).toEqual([b.id, a.id]);
      await ctx.prisma.question.update({ where: { id: b.id }, data: { hiddenAt: new Date() } });
      expect((await api.get('/questions', qa.tok.stu2)).body.data.map((x: any) => x.id)).toEqual([a.id]);
      expect((await api.get('/questions', qa.tok.co)).body.data).toHaveLength(2);
      await ctx.prisma.question.update({ where: { id: b.id }, data: { deletedAt: new Date() } });
      expect((await api.get('/questions', qa.tok.co)).body.data).toHaveLength(1);
    });

    it('sort=hot 按公式 (vote*3+answer*2+comment+view*0.05)/(age_hours+2)^1.5 降序，同分按 createdAt 倒序', async () => {
      const mk = async (title: string, ageH: number, c: { v: number; a: number; c: number; w: number }) => {
        const q = await ctx.prisma.question.create({
          data: {
            courseId: qa.cid, authorId: qa.s.stu.id, title, body: 'x', voteCount: c.v, answerCount: c.a, commentCount: c.c, viewCount: c.w,
            createdAt: new Date(Date.now() - ageH * 3600_000),
          },
        });
        return { id: q.id, score: (c.v * 3 + c.a * 2 + c.c + c.w * 0.05) / Math.pow(ageH + 2, 1.5) };
      };
      const items = [
        await mk('热度一号问题问题', 1, { v: 5, a: 2, c: 3, w: 100 }),
        await mk('热度二号问题问题', 10, { v: 40, a: 10, c: 10, w: 400 }),
        await mk('热度三号问题问题', 48, { v: 200, a: 20, c: 20, w: 1000 }),
        await mk('热度四号问题问题', 0.5, { v: 0, a: 0, c: 0, w: 0 }),
        await mk('热度五号问题问题', 5, { v: 1, a: 0, c: 0, w: 0 }),
      ];
      const expected = [...items].sort((x, y) => y.score - x.score).map((x) => x.id);
      const r = await api.get('/questions?sort=hot', qa.tok.stu2);
      expect(r.body.data.map((x: any) => x.id)).toEqual(expected);
    });

    it('sort=unsolved：只含 open 且无采纳、未隐藏的问题，按 createdAt 倒序', async () => {
      const a = await qa.ask(qa.tok.stu, { title: '未解决的问题问题' });
      const b = await qa.ask(qa.tok.stu, { title: '已解决的问题问题' });
      const c = await qa.ask(qa.tok.stu, { title: '已关闭的问题问题' });
      const d = await qa.ask(qa.tok.stu, { title: '被隐藏的问题问题' });
      const ans = await qa.answer(b.id, qa.tok.co);
      await api.post(`/questions/${b.id}/accepted-answer`, qa.tok.stu, { answerId: ans.id });
      await api.patch(`/questions/${c.id}`, qa.tok.stu, { status: 'closed' });
      await api.post(`/questions/${d.id}/hide`, qa.tok.owner);
      const r = await api.get('/questions?sort=unsolved', qa.tok.co);
      expect(r.body.data.map((x: any) => x.id)).toEqual([a.id]);
    });
  });
});
