import { Inject, Injectable } from '@nestjs/common';
import type { Prisma, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CLOCK, Clock } from '../common/clock/clock';
import { AppException, Errors } from '../common/errors/app-exception';
import { Paged } from '../common/interceptors/response.interceptor';
import { isUuid, normalizeEmail } from '../common/utils/misc';
import { CourseAccessService, CourseRoleName } from '../course-access/course-access.service';
import { CoursesService } from './courses.service';
import { AddTeacherDto, ListMembersQuery, UpdateMemberDto } from './dto/course.dto';
import { toMemberView } from './course-view';

function isUniqueViolation(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2002';
}

const memberUser = { select: { id: true, displayName: true, avatarUrl: true, role: true, email: true } } as const;

/** 成员、班级、共同授课老师与负责人转让（api.md 5.4–5.6） */
@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: CourseAccessService,
    private readonly courses: CoursesService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  private async course(courseId: string) {
    if (!isUuid(courseId)) throw Errors.notFound();
    const c = await this.prisma.course.findFirst({
      where: { id: courseId, deletedAt: null },
      select: { id: true, ownerId: true, status: true },
    });
    if (!c) throw Errors.notFound();
    return c;
  }

  // ================================================================== 成员列表

  async list(user: User, courseId: string, q: ListMembersQuery) {
    const role = await this.access.assertCourseRole(user.id, courseId);
    const isTeacher = role === 'owner' || role === 'teacher';
    // includeRemoved 仅负责人 / 共同授课老师可用；学生传入 403
    if (q.includeRemoved && !isTeacher) throw Errors.forbidden('无权查看已移除成员');
    const course = await this.course(courseId);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;

    const and: Prisma.CourseMemberWhereInput[] = [];
    if (q.includeRemoved) {
      // 在籍 + 被老师移除的学生；主动退出（left）与已取消任教的老师不出现
      and.push({ OR: [{ deletedAt: null }, { deletedAt: { not: null }, removalKind: 'removed', role: 'student' }] });
    } else {
      and.push({ deletedAt: null });
    }
    if (q.role === 'owner') and.push({ userId: course.ownerId });
    else if (q.role === 'teacher') and.push({ role: 'teacher', userId: { not: course.ownerId } });
    else if (q.role === 'student') and.push({ role: 'student' });

    if (q.classId !== undefined) {
      if (q.classId === 'none' || q.classId === 'unassigned') and.push({ classId: null });
      else if (isUuid(q.classId)) and.push({ classId: q.classId });
      else throw Errors.validation([{ field: 'classId', message: 'classId 必须是班级 id 或 none / unassigned' }]);
    }
    if (q.q) {
      // 邮箱只对老师可见，因此也只允许老师按邮箱搜
      and.push({
        user: {
          OR: [
            { displayName: { contains: q.q, mode: 'insensitive' } },
            ...(isTeacher ? [{ email: { contains: q.q.toLowerCase() } }] : []),
          ],
        },
      });
    }
    const where: Prisma.CourseMemberWhereInput = { courseId, AND: and };
    const [total, rows] = await Promise.all([
      this.prisma.courseMember.count({ where }),
      this.prisma.courseMember.findMany({
        where,
        include: { user: memberUser },
        orderBy: [{ role: 'desc' }, { joinedAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return new Paged(
      rows.map((m) => toMemberView(m, course, isTeacher)),
      { page, pageSize, total },
    );
  }

  private async memberView(courseId: string, userId: string, viewerIsTeacher = true) {
    const course = await this.course(courseId);
    const m = await this.prisma.courseMember.findFirst({
      where: { courseId, userId },
      include: { user: memberUser },
      orderBy: [{ deletedAt: { sort: 'asc', nulls: 'first' } }, { joinedAt: 'desc' }],
    });
    if (!m) throw Errors.notFound();
    return toMemberView(m, course, viewerIsTeacher);
  }

  // ================================================================== 移除 / 退出

  /**
   * DELETE /courses/:id/members/:userId
   *  - 老师移除学生：removal_kind = removed，并发一条通用「你已被移出课程」通知；
   *  - 学生自己退出：removal_kind = left，不发通知；
   *  - 共同授课老师自己退出任教：软删成员行（不是学生，不记 removal_kind）；
   *  - 负责人不能被移除 / 退出（须先转让，409 INVALID_STATE），课程不会零老师。
   * 非本课成员 404；学生移除他人 404（角色不足一律 404）。
   */
  async removeMember(user: User, courseId: string, targetId: string, myRole: CourseRoleName) {
    const course = await this.course(courseId);
    if (!isUuid(targetId)) throw Errors.notFound();
    const self = targetId === user.id;
    const isTeacher = myRole === 'owner' || myRole === 'teacher';
    if (!self && !isTeacher) throw Errors.notFound();

    const target = await this.prisma.courseMember.findFirst({
      where: { courseId, userId: targetId, deletedAt: null },
    });
    if (!target) throw Errors.notFound();

    if (targetId === course.ownerId) {
      throw new AppException(409, 'INVALID_STATE', '课程负责人不能被移除或退出，请先转让负责权');
    }
    if (target.role === 'teacher') {
      if (!self) {
        throw Errors.forbidden('请通过「取消任教」接口移除共同授课老师');
      }
      // 共同授课老师主动退出任教
      await this.prisma.courseMember.updateMany({
        where: { id: target.id, deletedAt: null },
        data: { deletedAt: new Date(this.clock.now()) },
      });
      return;
    }

    const now = new Date(this.clock.now());
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.courseMember.updateMany({
        where: { id: target.id, deletedAt: null },
        data: { deletedAt: now, removalKind: self ? 'left' : 'removed' },
      });
      if (r.count !== 1) throw Errors.notFound();
      if (!self) {
        // 通用文案，不含课程内问题标题或摘录，不可点击（规则 9）
        await tx.notification.create({
          data: {
            recipientId: targetId,
            actorId: user.id,
            type: 'member_removed',
            entityType: 'course',
            entityId: courseId,
            courseId,
            payload: { text: '你已被移出课程', clickable: false },
          },
        });
      }
    });
  }

  // ================================================================== 恢复成员

  /**
   * POST /courses/:id/members/:userId/restore（负责人 / 共同授课老师，非老师由 Guard 404）。
   * 目标不是「被移除」状态（仍在籍或主动退出）→ 409 INVALID_STATE；查无此人 404。
   */
  async restore(courseId: string, targetId: string) {
    await this.courses.assertNotArchived(courseId);
    if (!isUuid(targetId)) throw Errors.notFound();
    const rows = await this.prisma.courseMember.findMany({ where: { courseId, userId: targetId, role: 'student' } });
    if (rows.length === 0) throw Errors.notFound();
    const removed = rows.find((r) => r.deletedAt !== null && r.removalKind === 'removed');
    if (!removed) throw new AppException(409, 'INVALID_STATE', '该成员不是被移除状态，无需恢复');

    // 原班级仍存在则保留，否则置空
    let classId = removed.classId;
    if (classId) {
      const cls = await this.prisma.class.findFirst({ where: { id: classId, courseId, deletedAt: null }, select: { id: true } });
      if (!cls) classId = null;
    }
    try {
      const r = await this.prisma.courseMember.updateMany({
        where: { id: removed.id, deletedAt: { not: null }, removalKind: 'removed' },
        data: { deletedAt: null, removalKind: null, classId },
      });
      if (r.count !== 1) throw new AppException(409, 'INVALID_STATE', '该成员不是被移除状态，无需恢复');
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppException(409, 'INVALID_STATE', '该成员不是被移除状态，无需恢复');
      throw e;
    }
    return this.memberView(courseId, targetId);
  }

  // ================================================================== 调班

  async changeClass(courseId: string, targetId: string, dto: UpdateMemberDto) {
    await this.courses.assertNotArchived(courseId);
    if (!isUuid(targetId)) throw Errors.notFound();
    const target = await this.prisma.courseMember.findFirst({ where: { courseId, userId: targetId, deletedAt: null } });
    if (!target) throw Errors.notFound();
    if (target.role !== 'student') throw new AppException(409, 'INVALID_STATE', '只能给学生分班');
    if (dto.classId !== null) {
      const cls = await this.prisma.class.findFirst({
        where: { id: dto.classId, courseId, deletedAt: null },
        select: { id: true },
      });
      if (!cls) throw Errors.validation([{ field: 'classId', message: '班级不存在或不属于本课程' }]);
    }
    // 单列 class_id：一个学生一门课只有一个班级，调班即覆盖
    const r = await this.prisma.courseMember.updateMany({
      where: { id: target.id, deletedAt: null },
      data: { classId: dto.classId },
    });
    if (r.count !== 1) throw Errors.notFound();
    return this.memberView(courseId, targetId);
  }

  // ================================================================== 班级

  async listClasses(user: User, courseId: string) {
    await this.access.assertCourseRole(user.id, courseId);
    const rows = await this.prisma.class.findMany({
      where: { courseId, deletedAt: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map((c) => ({ id: c.id, courseId: c.courseId, name: c.name }));
  }

  async createClass(courseId: string, name: string) {
    await this.courses.assertNotArchived(courseId);
    try {
      const c = await this.prisma.class.create({ data: { courseId, name } });
      return { id: c.id, courseId: c.courseId, name: c.name };
    } catch (e) {
      if (isUniqueViolation(e)) throw Errors.conflict('CONFLICT', '该班级名称已存在');
      throw e;
    }
  }

  /** 由班级 id 解析所属课程并校验调用者是负责人 / 共同授课老师，否则 404 */
  private async classForTeacher(user: User, classId: string) {
    if (!isUuid(classId)) throw Errors.notFound();
    const cls = await this.prisma.class.findFirst({ where: { id: classId, deletedAt: null } });
    if (!cls) throw Errors.notFound();
    await this.access.assertCourseRole(user.id, cls.courseId, ['owner', 'teacher']);
    return cls;
  }

  async renameClass(user: User, classId: string, name: string) {
    const cls = await this.classForTeacher(user, classId);
    await this.courses.assertNotArchived(cls.courseId);
    try {
      const r = await this.prisma.class.updateMany({ where: { id: cls.id, deletedAt: null }, data: { name } });
      if (r.count !== 1) throw Errors.notFound();
    } catch (e) {
      if (isUniqueViolation(e)) throw Errors.conflict('CONFLICT', '该班级名称已存在');
      throw e;
    }
    return { id: cls.id, courseId: cls.courseId, name };
  }

  /** 软删，并把该班成员与问题的 classId 置空（同一事务） */
  async deleteClass(user: User, classId: string) {
    const cls = await this.classForTeacher(user, classId);
    await this.courses.assertNotArchived(cls.courseId);
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.class.updateMany({
        where: { id: cls.id, deletedAt: null },
        data: { deletedAt: new Date(this.clock.now()) },
      });
      if (r.count !== 1) throw Errors.notFound();
      await tx.courseMember.updateMany({ where: { courseId: cls.courseId, classId: cls.id }, data: { classId: null } });
      await tx.question.updateMany({ where: { courseId: cls.courseId, classId: cls.id }, data: { classId: null } });
    });
  }

  // ================================================================== 共同授课老师

  /** 解析 {userId} 或 {email}（二选一）找到目标用户；找不到 / 学生 404，管理员 403 */
  private async resolveTeacherCandidate(dto: AddTeacherDto) {
    const hasId = dto.userId !== undefined && dto.userId !== null;
    const hasEmail = dto.email !== undefined && dto.email !== null;
    if (hasId === hasEmail) {
      throw Errors.validation([{ field: 'userId', message: 'userId 与 email 必须且只能提供一个' }]);
    }
    let target: Pick<User, 'id' | 'role'> | null;
    if (hasId) {
      if (!isUuid(dto.userId)) throw Errors.validation([{ field: 'userId', message: 'userId 必须是用户 id' }]);
      target = await this.prisma.user.findFirst({ where: { id: dto.userId, deletedAt: null }, select: { id: true, role: true } });
    } else {
      target = await this.prisma.user.findFirst({
        where: { email: normalizeEmail(dto.email as string), deletedAt: null },
        select: { id: true, role: true },
      });
    }
    return this.assertTeacherRole(target);
  }

  private assertTeacherRole(target: Pick<User, 'id' | 'role'> | null) {
    // 找不到或不是全局老师（含学生）一律 404 USER_NOT_FOUND，不区分学生存在与否；管理员 403
    if (!target) throw new AppException(404, 'USER_NOT_FOUND', '未找到该老师账号');
    if (target.role === 'admin') {
      throw new AppException(403, 'ADMIN_CANNOT_BE_COURSE_TEACHER', '管理员账号不能担任课程老师');
    }
    if (target.role !== 'teacher') throw new AppException(404, 'USER_NOT_FOUND', '未找到该老师账号');
    return target;
  }

  /** POST /courses/:id/teachers 与 POST /admin/courses/:id/teachers */
  async addTeacher(courseId: string, dto: AddTeacherDto) {
    const course = await this.course(courseId);
    const target = await this.resolveTeacherCandidate(dto);
    if (target.id === course.ownerId) throw Errors.conflict('CONFLICT', '该老师已是本课程负责人');
    try {
      await this.prisma.$transaction(async (tx) => {
        const rows = await tx.courseMember.findMany({ where: { courseId, userId: target.id } });
        if (rows.some((r) => r.deletedAt === null)) throw Errors.conflict('CONFLICT', '该老师已是本课程老师');
        const old = rows[0];
        if (old) {
          // 曾被取消任教 / 退出任教的老师：恢复同一行
          const r = await tx.courseMember.updateMany({
            where: { id: old.id, deletedAt: { not: null } },
            data: { deletedAt: null, removalKind: null, classId: null, role: 'teacher', joinedAt: new Date(this.clock.now()) },
          });
          if (r.count !== 1) throw Errors.conflict('CONFLICT', '该老师已是本课程老师');
        } else {
          await tx.courseMember.create({ data: { courseId, userId: target.id, role: 'teacher' } });
        }
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw Errors.conflict('CONFLICT', '该老师已是本课程老师');
      throw e;
    }
    return this.memberView(courseId, target.id);
  }

  /** DELETE /courses/:id/teachers/:userId（负责人）与后台同路径：不能移除负责人；历史内容保留 */
  async removeTeacher(courseId: string, targetId: string) {
    const course = await this.course(courseId);
    if (!isUuid(targetId)) throw Errors.notFound();
    if (targetId === course.ownerId) {
      throw new AppException(409, 'INVALID_STATE', '课程负责人不能被移除，请先转让负责权');
    }
    const r = await this.prisma.courseMember.updateMany({
      where: { courseId, userId: targetId, role: 'teacher', deletedAt: null },
      data: { deletedAt: new Date(this.clock.now()) },
    });
    if (r.count !== 1) throw Errors.notFound();
  }

  // ================================================================== 转让负责人

  /**
   * POST /courses/:id/owner/transfer 与 POST /admin/courses/:id/owner/transfer。
   * 目标为管理员 → 403 ADMIN_CANNOT_BE_COURSE_TEACHER（先于其它判断，即使不在名单）；
   * 目标须已是本课共同授课老师；转让后原负责人保留为共同授课老师。
   * 行锁 + 复核保证并发转让只有一次生效，课程始终恰有一位负责人。
   */
  async transferOwner(courseId: string, targetId: string, expectedOwnerId: string | null) {
    await this.course(courseId);
    if (!isUuid(targetId)) throw Errors.validation([{ field: 'userId', message: 'userId 必须是用户 id' }]);
    const target = await this.prisma.user.findFirst({ where: { id: targetId, deletedAt: null }, select: { id: true, role: true } });
    this.assertTeacherRole(target);

    await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ owner_id: string }>>`
        SELECT owner_id FROM courses WHERE id = ${courseId}::uuid AND deleted_at IS NULL FOR UPDATE`;
      if (locked.length === 0) throw Errors.notFound();
      const currentOwner = locked[0].owner_id;
      // 前台：调用者必须仍是现任负责人（并发下可能刚被转走）
      if (expectedOwnerId !== null && currentOwner !== expectedOwnerId) throw Errors.notFound();
      if (currentOwner === targetId) throw new AppException(409, 'INVALID_STATE', '目标已是本课程负责人');
      const m = await tx.courseMember.findFirst({
        where: { courseId, userId: targetId, role: 'teacher', deletedAt: null },
        select: { id: true },
      });
      if (!m) throw new AppException(409, 'INVALID_STATE', '目标须先成为本课程的共同授课老师');
      await tx.course.update({ where: { id: courseId }, data: { ownerId: targetId } });
    });
  }
}
