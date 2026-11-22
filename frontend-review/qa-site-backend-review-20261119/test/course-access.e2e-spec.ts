import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { AppException } from '../src/common/errors/app-exception';
import { CourseAccessService } from '../src/course-access/course-access.service';
import { CourseRoles, CourseRolesGuard } from '../src/course-access/course-roles.guard';
import { TestCtx, bearer, createTestApp, makeUser, resetDb, webLogin } from './helpers';

/** 仅测试用：演示后续模块如何复用课内角色 Guard */
@Controller('probe')
class ProbeController {
  @UseGuards(CourseRolesGuard)
  @CourseRoles('owner', 'teacher')
  @Get('courses/:courseId/teacher-only')
  teacherOnly(@Param('courseId') id: string) {
    return { ok: true, id };
  }

  @UseGuards(CourseRolesGuard)
  @CourseRoles('owner')
  @Get('courses/:courseId/owner-only')
  ownerOnly() {
    return { ok: true };
  }
}

describe('课内角色查询与 Guard（course-access）', () => {
  let ctx: TestCtx;
  let access: CourseAccessService;
  beforeAll(async () => {
    ctx = await createTestApp({ controllers: [ProbeController] });
    access = ctx.app.get(CourseAccessService);
  });
  afterAll(async () => { await ctx.app.close(); });
  beforeEach(async () => { await resetDb(ctx); });

  async function seed() {
    const owner = await makeUser(ctx, { email: 'owner@example.com', role: 'teacher' });
    const coTeacher = await makeUser(ctx, { email: 'co@example.com', role: 'teacher' });
    const outsideTeacher = await makeUser(ctx, { email: 'out-t@example.com', role: 'teacher' });
    const student = await makeUser(ctx, { email: 'stu@example.com' });
    const removed = await makeUser(ctx, { email: 'removed@example.com' });
    const left = await makeUser(ctx, { email: 'left@example.com' });
    const outsider = await makeUser(ctx, { email: 'outsider@example.com' });
    const admin = await makeUser(ctx, { email: 'adm@example.com', role: 'admin' });

    const course = await ctx.prisma.course.create({
      data: {
        name: '数据结构', joinCode: 'ABCDEFGHJK', joinCodeExpiresAt: new Date(Date.now() + 86400000),
        ownerId: owner.id, createdById: owner.id,
      },
    });
    const other = await ctx.prisma.course.create({
      data: {
        name: '另一门课', joinCode: 'MNPQRSTUVW', joinCodeExpiresAt: new Date(Date.now() + 86400000),
        ownerId: outsideTeacher.id, createdById: outsideTeacher.id,
      },
    });
    const mem = (userId: string, role: 'teacher' | 'student', extra: object = {}) =>
      ctx.prisma.courseMember.create({ data: { courseId: course.id, userId, role, ...extra } });
    await mem(owner.id, 'teacher');
    await mem(coTeacher.id, 'teacher');
    await mem(student.id, 'student');
    await mem(removed.id, 'student', { deletedAt: new Date(), removalKind: 'removed' });
    await mem(left.id, 'student', { deletedAt: new Date(), removalKind: 'left' });
    return { owner, coTeacher, outsideTeacher, student, removed, left, outsider, admin, course, other };
  }

  it('getCourseRole：owner / teacher / student，非在籍成员与其它课程一律 null', async () => {
    const s = await seed();
    expect(await access.getCourseRole(s.owner.id, s.course.id)).toBe('owner');
    expect(await access.getCourseRole(s.coTeacher.id, s.course.id)).toBe('teacher');
    expect(await access.getCourseRole(s.student.id, s.course.id)).toBe('student');
    expect(await access.getCourseRole(s.removed.id, s.course.id)).toBeNull();
    expect(await access.getCourseRole(s.left.id, s.course.id)).toBeNull();
    expect(await access.getCourseRole(s.outsider.id, s.course.id)).toBeNull();
    expect(await access.getCourseRole(s.outsideTeacher.id, s.course.id)).toBeNull(); // 全局老师不能看未任教的课
    expect(await access.getCourseRole(s.owner.id, s.other.id)).toBeNull(); // 课程之间隔离
    expect(await access.isCourseTeacher(s.coTeacher.id, s.course.id)).toBe(true);
    expect(await access.isCourseTeacher(s.student.id, s.course.id)).toBe(false);
  });

  it('管理员在前台永远不是课内成员（即使数据里被错误写入成员行）', async () => {
    const s = await seed();
    await ctx.prisma.courseMember.create({ data: { courseId: s.course.id, userId: s.admin.id, role: 'teacher' } });
    expect(await access.getCourseRole(s.admin.id, s.course.id)).toBeNull();
  });

  it('课程已软删 / 非法 UUID / 不存在 → null', async () => {
    const s = await seed();
    await ctx.prisma.course.update({ where: { id: s.course.id }, data: { deletedAt: new Date() } });
    expect(await access.getCourseRole(s.owner.id, s.course.id)).toBeNull();
    expect(await access.getCourseRole(s.owner.id, 'not-a-uuid')).toBeNull();
    expect(await access.getCourseRole(s.owner.id, '00000000-0000-0000-0000-000000000000')).toBeNull();
  });

  it('assertCourseRole：角色不足 / 非成员 → 抛 404 NOT_FOUND', async () => {
    const s = await seed();
    await expect(access.assertCourseRole(s.student.id, s.course.id, ['owner', 'teacher'])).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(access.assertCourseRole(s.outsider.id, s.course.id)).rejects.toBeInstanceOf(AppException);
    await expect(access.assertCourseRole(s.coTeacher.id, s.course.id, ['owner', 'teacher'])).resolves.toBe('teacher');
  });

  it('Guard：未登录 401；非成员 / 学生 / 管理员 / 被移除者 → 404；老师与负责人 200；owner-only 对共同授课老师 404', async () => {
    const s = await seed();
    const url = (id: string) => `/api/v1/probe/courses/${id}/teacher-only`;
    const as = async (email: string) => (await webLogin(ctx, email)).accessToken;

    expect((await ctx.http().get(url(s.course.id))).status).toBe(401);
    for (const email of ['stu@example.com', 'outsider@example.com', 'adm@example.com', 'removed@example.com', 'out-t@example.com']) {
      const r = await ctx.http().get(url(s.course.id)).set(bearer(await as(email)));
      expect([email, r.status]).toEqual([email, 404]);
      expect(r.body.error.code).toBe('NOT_FOUND');
    }
    expect((await ctx.http().get(url(s.course.id)).set(bearer(await as('co@example.com')))).status).toBe(200);
    expect((await ctx.http().get(url(s.course.id)).set(bearer(await as('owner@example.com')))).status).toBe(200);

    const ownerOnly = `/api/v1/probe/courses/${s.course.id}/owner-only`;
    expect((await ctx.http().get(ownerOnly).set(bearer(await as('co@example.com')))).status).toBe(404);
    expect((await ctx.http().get(ownerOnly).set(bearer(await as('owner@example.com')))).status).toBe(200);

    // 不存在的课程与「无权访问的课程」响应完全一致，无法探测课程是否存在
    const missing = await ctx.http().get(url('00000000-0000-0000-0000-000000000000')).set(bearer(await as('stu@example.com')));
    const forbidden = await ctx.http().get(url(s.other.id)).set(bearer(await as('stu@example.com')));
    expect(missing.status).toBe(404);
    expect(forbidden.body).toEqual(missing.body);
    expect((await ctx.http().get(url('not-a-uuid')).set(bearer(await as('stu@example.com')))).status).toBe(404);
  });
});
