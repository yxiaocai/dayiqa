import { randomUUID } from 'crypto';
import { TestCtx, createTestApp, resetDb } from './helpers';
import { Api, insertCourse, seedReadyAttachment } from './course-helpers';
import { NIL, Qa, codeOf, qaScene } from './qa-helpers';

/** 1×1 PNG */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

/**
 * 上传三步、归属校验、签名读取、资料、教师待办与后台汇总。
 * 对象存在本地磁盘，PUT/GET 走 HMAC，不经过 JSON 包装。
 */
describe('上传、资料、教师队列与后台汇总', () => {
  let ctx: TestCtx;
  let api: Api;
  let qa: Qa;
  beforeAll(async () => { ctx = await createTestApp(); api = new Api(ctx); });
  afterAll(async () => { await ctx.app.close(); });
  beforeEach(async () => { await resetDb(ctx); qa = await qaScene(ctx, api); });

  async function presign(tok: string, over: Record<string, unknown> = {}) {
    return api.post('/uploads/presign', tok, {
      filename: 'a.png', contentType: 'image/png', size: PNG.length, courseId: qa.cid, ...over,
    });
  }

  /** 预签名 → PUT 字节 → complete，返回附件对象 */
  async function upload(tok: string, buf = PNG, over: Record<string, unknown> = {}) {
    const pre = await presign(tok, { size: buf.length, ...over });
    expect(pre.status).toBe(201);
    const put = await ctx.http().put(pre.body.data.uploadUrl).set('Content-Type', 'image/png').send(buf);
    expect(put.status).toBe(204);
    const done = await api.post(`/uploads/${pre.body.data.attachmentId}/complete`, tok, {});
    expect(done.status).toBe(200);
    return done.body.data as { id: string; url: string; status: string; contentType: string; size: number };
  }

  describe('POST /uploads/presign', () => {
    it('成员拿到 PUT 地址；非成员与不存在的课 404；归档 409；类型、扩展名、大小在申请时拒绝', async () => {
      const ok = await presign(qa.tok.stu);
      expect(ok.status).toBe(201);
      expect(ok.body.data.method).toBe('PUT');
      expect(ok.body.data.headers).toEqual({ 'Content-Type': 'image/png' });
      expect(ok.body.data.uploadUrl).toContain(`/api/v1/uploads/${ok.body.data.attachmentId}/object?token=`);
      expect((await presign(qa.tok.outsider)).status).toBe(404);
      expect((await presign(qa.tok.admin)).status).toBe(404);
      expect((await presign(qa.tok.stu, { courseId: NIL })).status).toBe(404);
      await qa.setCourseStatus('archived');
      expect(codeOf(await presign(qa.tok.owner))).toEqual([409, 'INVALID_STATE']);
      await qa.setCourseStatus('draft');
      expect((await presign(qa.tok.stu)).status).toBe(201);
      await qa.setCourseStatus('active');
      expect(codeOf(await presign(qa.tok.stu, { contentType: 'image/svg+xml', filename: 'a.svg' }))).toEqual([415, 'FILE_TYPE_NOT_ALLOWED']);
      expect(codeOf(await presign(qa.tok.stu, { filename: 'a.jpg' }))).toEqual([415, 'FILE_TYPE_NOT_ALLOWED']);
      expect(codeOf(await presign(qa.tok.stu, { size: 5_242_881 }))).toEqual([413, 'FILE_TOO_LARGE']);
      expect(codeOf(await presign(qa.tok.stu, { size: 0 }))).toEqual([400, 'VALIDATION_ERROR']);
      const sneaky = await presign(qa.tok.stu, { filename: '../../etc/passwd.png' });
      expect(sneaky.status).toBe(201);
      const row = await ctx.prisma.attachment.findUniqueOrThrow({ where: { id: sneaky.body.data.attachmentId } });
      expect(row.originalName).toBe('passwd.png');
      expect(row.objectKey).toBe(`c/${qa.cid}/${row.id}`);
    });
  });

  describe('PUT 对象与 complete', () => {
    it('文件头、大小、Content-Type 必须与申请一致；完成后可签名读取，过期令牌拒绝', async () => {
      const file = await upload(qa.tok.stu);
      expect(file.status).toBe('ready');
      expect(file.contentType).toBe('image/png');
      expect(file.size).toBe(PNG.length);
      const got = await ctx.http().get(file.url);
      expect(got.status).toBe(200);
      expect(got.headers['content-type']).toBe('image/png');
      expect(got.headers['x-content-type-options']).toBe('nosniff');
      expect(Buffer.compare(got.body, PNG)).toBe(0);
      expect((await ctx.http().get(file.url.replace(/token=[^&]+/, 'token=nope'))).status).toBe(401);

      const pre = await presign(qa.tok.stu);
      const id = pre.body.data.attachmentId as string;
      const url = pre.body.data.uploadUrl as string;
      expect((await ctx.http().put(url).set('Content-Type', 'image/jpeg').send(PNG)).status).toBe(415);
      expect((await ctx.http().put(url).set('Content-Type', 'image/png').send(PNG.subarray(0, PNG.length - 1))).status).toBe(400);
      ctx.clock.advance(901_000);
      expect((await ctx.http().put(url).set('Content-Type', 'image/png').send(PNG)).status).toBe(401);
      ctx.clock.reset();

      const bad = await presign(qa.tok.stu2, { size: PNG.length });
      const junk = Buffer.alloc(PNG.length, 0);
      expect((await ctx.http().put(bad.body.data.uploadUrl).set('Content-Type', 'image/png').send(junk)).status).toBe(204);
      const rejected = await api.post(`/uploads/${bad.body.data.attachmentId}/complete`, qa.tok.stu2, {});
      expect(codeOf(rejected)).toEqual([415, 'FILE_TYPE_NOT_ALLOWED']);
      expect((await ctx.prisma.attachment.findUniqueOrThrow({ where: { id: bad.body.data.attachmentId } })).status).toBe('pending');
      expect((await api.post(`/uploads/${id}/complete`, qa.tok.stu, {})).status).toBe(400);
      expect((await api.post(`/uploads/${file.id}/complete`, qa.tok.stu2, {})).status).toBe(404);
      const again = await api.post(`/uploads/${file.id}/complete`, qa.tok.stu, {});
      expect(again.status).toBe(200);
      expect(again.body.data.status).toBe('ready');
    });
  });

  describe('挂到内容上', () => {
    it('只有本人、本课、已完成的附件能写入；挂上后同课可见，换掉后解绑，超过 9 张拒绝', async () => {
      const mine = await upload(qa.tok.stu);
      const q = await qa.ask(qa.tok.stu, { body: `看图 ![x](attachment://${mine.id})` });
      expect(q.attachments.map((a: { id: string }) => a.id)).toEqual([mine.id]);
      expect(q.attachments[0].url).toContain(`/uploads/${mine.id}/object`);
      const row = await ctx.prisma.attachment.findUniqueOrThrow({ where: { id: mine.id } });
      expect(row.status).toBe('attached');
      expect(row.targetType).toBe('question');
      expect(row.targetId).toBe(q.id);

      expect((await api.get(`/attachments/${mine.id}/url`, qa.tok.stu2)).status).toBe(200);
      expect((await api.get(`/attachments/${mine.id}/url`, qa.tok.outsider)).status).toBe(404);
      expect((await api.get(`/attachments/${NIL}/url`, qa.tok.stu)).status).toBe(404);

      const before = await ctx.prisma.question.count();
      const foreign = await upload(qa.tok.stu2);
      const otherCourse = await insertCourse(ctx, qa.s.otherTeacher.id);
      const elsewhere = await seedReadyAttachment(ctx, qa.s.stu.id, otherCourse.id);
      for (const id of [foreign.id, elsewhere, randomUUID()]) {
        const r = await api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, {
          title: '这是一个问题标题', body: `![x](attachment://${id})`,
        });
        expect(codeOf(r)).toEqual([400, 'ATTACHMENT_INVALID']);
      }
      expect(codeOf(await api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, {
        title: '这是一个问题标题', body: '![x](attachment://abc)',
      }))).toEqual([400, 'ATTACHMENT_INVALID']);
      const pending = await presign(qa.tok.stu);
      expect(codeOf(await api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, {
        title: '这是一个问题标题', body: `![x](attachment://${pending.body.data.attachmentId})`,
      }))).toEqual([400, 'ATTACHMENT_INVALID']);
      expect(await ctx.prisma.question.count()).toBe(before);

      const second = await api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, {
        title: '这是一个问题标题', body: `再贴 ![x](attachment://${mine.id})`,
      });
      expect(codeOf(second)).toEqual([400, 'ATTACHMENT_INVALID']);

      const edited = await api.patch(`/questions/${q.id}`, qa.tok.stu, { body: '去掉图片' });
      expect(edited.status).toBe(200);
      expect(edited.body.data.attachments).toEqual([]);
      expect((await ctx.prisma.attachment.findUniqueOrThrow({ where: { id: mine.id } })).status).toBe('ready');
      const reused = await qa.ask(qa.tok.stu, { body: '文字', attachmentIds: [mine.id] });
      expect(reused.attachments.map((a: { id: string }) => a.id)).toEqual([mine.id]);

      const ids = Array.from({ length: 10 }, () => randomUUID());
      const tooMany = await api.post(`/courses/${qa.cid}/questions`, qa.tok.stu, {
        title: '这是一个问题标题',
        body: ids.map((id) => `![x](attachment://${id})`).join('\n'),
      });
      expect(codeOf(tooMany)).toEqual([400, 'VALIDATION_ERROR']);
      expect(tooMany.body.error.details[0].message).toContain('9');
    });

    it('删除：上传者或本课老师可以，其他成员 403，非成员 404；删掉后签名地址失效', async () => {
      const loose = await upload(qa.tok.stu);
      expect((await api.get(`/attachments/${loose.id}/url`, qa.tok.stu2)).status).toBe(404);
      expect((await api.del(`/uploads/${loose.id}`, qa.tok.stu2)).status).toBe(403);
      expect((await api.del(`/uploads/${loose.id}`, qa.tok.outsider)).status).toBe(404);
      expect((await api.del(`/uploads/${loose.id}`, qa.tok.stu)).status).toBe(204);
      expect((await api.get(`/attachments/${loose.id}/url`, qa.tok.stu)).status).toBe(404);

      const kept = await upload(qa.tok.stu);
      await qa.ask(qa.tok.stu, { body: `![x](attachment://${kept.id})` });
      const url = (await api.get(`/attachments/${kept.id}/url`, qa.tok.stu2)).body.data.url as string;
      expect((await ctx.http().get(url)).status).toBe(200);
      expect((await api.del(`/uploads/${kept.id}`, qa.tok.owner)).status).toBe(204);
      expect((await ctx.http().get(url)).status).toBe(404);
    });

    it('课程描述在创建之后才能挂上本人已完成的图片', async () => {
      const file = await upload(qa.tok.owner);
      const patched = await api.patch(`/courses/${qa.cid}`, qa.tok.owner, {
        description: `![封面](attachment://${file.id})`,
      });
      expect(patched.status).toBe(200);
      const row = await ctx.prisma.attachment.findUniqueOrThrow({ where: { id: file.id } });
      expect(row.targetType).toBe('course');
      expect(row.targetId).toBe(qa.cid);
      expect((await api.get(`/attachments/${file.id}/url`, qa.tok.stu)).status).toBe(200);
    });
  });

  describe('资料', () => {
    it('PATCH /users/me 改昵称和简介，头像必须是本人已完成的附件；公开资料不含邮箱', async () => {
      const file = await upload(qa.tok.stu);
      const updated = await api.patch('/users/me', qa.tok.stu, {
        displayName: '新昵称', bio: '一行简介', avatarAttachmentId: file.id, role: 'admin', email: 'x@y.z',
      });
      expect(updated.status).toBe(200);
      expect(updated.body.data.displayName).toBe('新昵称');
      expect(updated.body.data.bio).toBe('一行简介');
      expect(updated.body.data.email).toBe(qa.s.stu.email);
      expect(updated.body.data.role).toBe('student');
      expect(updated.body.data.avatarUrl).toContain(`/uploads/${file.id}/object`);
      const pub = await api.get(`/users/${qa.s.stu.id}`, qa.tok.stu2);
      expect(pub.status).toBe(200);
      expect(pub.body.data).toEqual({
        id: qa.s.stu.id, displayName: '新昵称', avatarUrl: expect.stringContaining(`/uploads/${file.id}/object`),
        role: 'student', bio: '一行简介',
      });
      expect(JSON.stringify(pub.body)).not.toContain(qa.s.stu.email);
      const other = await upload(qa.tok.stu2);
      expect(codeOf(await api.patch('/users/me', qa.tok.stu, { avatarAttachmentId: other.id }))).toEqual([400, 'ATTACHMENT_INVALID']);
      const cleared = await api.patch('/users/me', qa.tok.stu, { avatarAttachmentId: null, bio: null });
      expect(cleared.body.data.avatarUrl).toBeNull();
      expect(cleared.body.data.bio).toBeNull();
      expect((await api.get(`/users/${NIL}`, qa.tok.stu)).status).toBe(404);
      expect((await api.patch('/users/me', qa.tok.stu, {})).status).toBe(400);
    });
  });

  describe('教师待办与后台汇总', () => {
    it('待办只给任课老师，未解决按创建时间升序；管理员走后台队列并能看到匿名作者', async () => {
      expect(codeOf(await api.get('/teacher/queue', qa.tok.stu))).toEqual([403, 'FORBIDDEN']);
      expect(codeOf(await api.get('/teacher/queue', qa.tok.admin))).toEqual([403, 'FORBIDDEN']);
      expect(codeOf(await api.get('/teacher/queue', qa.tok.otherTeacher))).toEqual([403, 'FORBIDDEN']);
      expect(codeOf(await api.get('/teacher/stats', qa.tok.owner))).toEqual([501, 'NOT_IMPLEMENTED']);
      expect(codeOf(await api.get('/teacher/stats', qa.tok.stu))).toEqual([403, 'FORBIDDEN']);
      expect(codeOf(await api.get('/teacher/stats', qa.tok.admin))).toEqual([403, 'FORBIDDEN']);

      const older = await qa.ask(qa.tok.stu, { anonymous: true, title: '较早的未解问题' });
      const newer = await qa.ask(qa.tok.stu2, { title: '较晚的未解问题' });
      await ctx.prisma.question.update({ where: { id: older.id }, data: { createdAt: new Date('2020-01-01T00:00:00Z') } });
      await ctx.prisma.question.update({ where: { id: newer.id }, data: { createdAt: new Date('2020-06-01T00:00:00Z') } });
      const queue = await api.get('/teacher/queue', qa.tok.owner);
      expect(queue.status).toBe(200);
      expect(queue.body.data.map((x: { id: string }) => x.id)).toEqual([older.id, newer.id]);
      expect(queue.body.data[0].waitingMinutes).toEqual(expect.any(Number));
      expect(queue.body.data[0].author.id).toBe(qa.s.stu.id);
      const other = await insertCourse(ctx, qa.s.otherTeacher.id);
      expect((await api.get(`/teacher/queue?courseId=${other.id}`, qa.tok.owner)).status).toBe(404);
      expect((await api.get(`/teacher/queue?courseId=${qa.cid}`, qa.tok.co)).body.data).toHaveLength(2);

      await api.post(`/questions/${older.id}/hide`, qa.tok.owner);
      const answer = await qa.answer(newer.id, qa.tok.co);
      expect((await api.get('/teacher/queue', qa.tok.owner)).body.data.map((x: { id: string }) => x.id)).toEqual([newer.id]);
      expect((await api.post(`/questions/${newer.id}/accepted-answer`, qa.tok.owner, { answerId: answer.id })).status).toBe(200);
      expect((await api.get('/teacher/queue', qa.tok.owner)).body.data).toEqual([]);

      const adminQ = await api.get('/admin/question-queue', qa.tok.admin);
      expect(adminQ.status).toBe(200);
      expect(adminQ.body.data.map((x: { id: string }) => x.id)).toEqual([]);
      const stillOpen = await qa.ask(qa.tok.stu, { anonymous: true, title: '后台也能看见' });
      const again = await api.get('/admin/question-queue', qa.tok.admin);
      expect(again.body.data.map((x: { id: string }) => x.id)).toEqual([stillOpen.id]);
      expect(again.body.data[0].author.id).toBe(qa.s.stu.id);
      expect((await api.get('/admin/question-queue', qa.tok.owner)).status).toBe(404);
    });

    it('GET /admin/stats 只给计数，可按创建时间过滤，老师与学生 404', async () => {
      await qa.ask(qa.tok.stu);
      await qa.answer((await qa.ask(qa.tok.stu2)).id, qa.tok.co);
      const stats = await api.get('/admin/stats', qa.tok.admin);
      expect(stats.status).toBe(200);
      expect(stats.body.data.userCount).toBeGreaterThanOrEqual(7);
      expect(stats.body.data.courseCount).toBeGreaterThanOrEqual(1);
      expect(stats.body.data.questionCount).toBeGreaterThanOrEqual(2);
      expect(stats.body.data.answerCount).toBeGreaterThanOrEqual(1);
      expect(JSON.stringify(stats.body)).not.toContain('example.com');
      const future = await api.get('/admin/stats?from=2099-01-01T00:00:00.000Z', qa.tok.admin);
      expect(future.body.data).toEqual({ userCount: 0, courseCount: 0, questionCount: 0, answerCount: 0 });
      expect(codeOf(await api.get('/admin/stats?from=not-a-date', qa.tok.admin))).toEqual([400, 'VALIDATION_ERROR']);
      expect((await api.get('/admin/stats', qa.tok.owner)).status).toBe(404);
      expect((await api.get('/admin/stats', qa.tok.stu)).status).toBe(404);
    });
  });
});
