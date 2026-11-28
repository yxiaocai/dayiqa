import { Inject, Injectable } from '@nestjs/common';
import type { Prisma, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CLOCK, Clock } from '../common/clock/clock';
import { AppException, Errors } from '../common/errors/app-exception';
import { Paged } from '../common/interceptors/response.interceptor';
import { assertNoExternalImages } from '../common/utils/markdown-images';
import { isUuid } from '../common/utils/misc';
import { AttachmentsService } from '../uploads/attachments.service';
import { RATE_LIMIT_STORE, RateLimitStore } from '../rate-limit/rate-limit.store';
import { CourseAccessService, CourseRoleName } from '../course-access/course-access.service';
import {
  AdminCreateCourseDto, AdminListCoursesQuery, CreateCourseDto, JoinCourseDto, ListCoursesQuery,
  ResetInviteCodeDto, UpdateCourseDto,
} from './dto/course.dto';
import { CourseRow, MyRole, courseInclude, toCourseView } from './course-view';
import {
  DEFAULT_INVITE_DAYS, generateInviteCode, isWellFormedInviteCode, normalizeInviteCode,
} from './invite-code';

const DAY_MS = 86_400_000;
/** 加入失败限流：账号、IP 分别计数，15 分钟内最多 5 次失败（规则 15 / api.md 1.4） */
const JOIN_MAX_FAILURES = 5;
const JOIN_WINDOW_MS = 15 * 60_000;

function isUniqueViolation(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2002';
}

/** 谁在操作：前台用户（带课内角色校验）或管理后台 */
export type Actor = { kind: 'user'; user: User } | { kind: 'admin'; user: User };

@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: CourseAccessService,
    @Inject(RATE_LIMIT_STORE) private readonly store: RateLimitStore,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly attachments: AttachmentsService,
  ) {}

  // ------------------------------------------------------------------ 视图辅助

  private async studentCounts(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.courseMember.groupBy({
      by: ['courseId'],
      where: { courseId: { in: ids }, deletedAt: null, role: 'student' },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.courseId, r._count._all]));
  }

  private async loadRow(id: string, includeDeleted = false): Promise<CourseRow | null> {
    if (!isUuid(id)) return null;
    return this.prisma.course.findFirst({
      where: { id, ...(includeDeleted ? {} : { deletedAt: null }) },
      include: courseInclude,
    });
  }

  /** 课程详情视图。role 为 null 表示管理后台视角 */
  async detailView(courseId: string, role: CourseRoleName | null, admin = false) {
    const row = await this.loadRow(courseId, admin);
    if (!row) throw Errors.notFound();
    const counts = await this.studentCounts([row.id]);
    return toCourseView(row, {
      myRole: role,
      withInviteCode: admin || role === 'owner' || role === 'teacher',
      studentCount: counts.get(row.id) ?? 0,
      admin,
    });
  }

  // ------------------------------------------------------------------ 5.1 我的课程

  async listMine(user: User, q: ListCoursesQuery) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    // 管理员在前台永远不是课内成员（规则 13）：不会匹配到任何在籍成员行，返回空列表
    const where: Prisma.CourseWhereInput = {
      deletedAt: null,
      ...(user.role === 'admin'
        ? { id: { in: [] } }
        : { members: { some: { userId: user.id, deletedAt: null } } }),
      ...(q.status ? { status: q.status } : {}),
      ...(q.term ? { term: q.term } : {}),
      ...(q.q ? { name: { contains: q.q, mode: 'insensitive' as const } } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.course.count({ where }),
      this.prisma.course.findMany({
        where,
        include: courseInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    const counts = await this.studentCounts(rows.map((r) => r.id));
    const mine = await this.prisma.courseMember.findMany({
      where: { userId: user.id, deletedAt: null, courseId: { in: rows.map((r) => r.id) } },
      select: { courseId: true, role: true },
    });
    const roleBy = new Map(mine.map((m) => [m.courseId, m.role]));
    const items = rows.map((r) => {
      const myRole: MyRole = r.ownerId === user.id ? 'owner' : roleBy.get(r.id) === 'teacher' ? 'teacher' : 'student';
      return toCourseView(r, {
        myRole,
        withInviteCode: false, // 列表不带邀请码，详情才带
        studentCount: counts.get(r.id) ?? 0,
      });
    });
    return new Paged(items, { page, pageSize, total });
  }

  // ------------------------------------------------------------------ 5.2 创建

  /** 在事务内生成不与现存未软删课程冲突的邀请码（唯一索引兜底，极小概率冲突时整体重试） */
  private async freshCode(tx: Prisma.TransactionClient): Promise<string> {
    for (let i = 0; i < 8; i++) {
      const code = generateInviteCode();
      const hit = await tx.course.findFirst({ where: { joinCode: code, deletedAt: null }, select: { id: true } });
      if (!hit) return code;
    }
    throw new Error('邀请码生成冲突次数过多');
  }

  private async retryOnUnique<T>(fn: () => Promise<T>): Promise<T> {
    for (let i = 0; ; i++) {
      try {
        return await fn();
      } catch (e) {
        if (isUniqueViolation(e) && i < 3) continue;
        throw e;
      }
    }
  }

  /** POST /courses（仅全局 teacher）与 POST /admin/courses（ownerId 必须是老师）共用 */
  async create(dto: CreateCourseDto, ownerId: string, createdById: string) {
    // 新建课程时还没有 courseId，描述里不能引用附件；建好后再用 PATCH 挂图片。
    const imageIds = assertNoExternalImages(dto.description ?? null, 'description');
    if (imageIds.length > 0) throw new AppException(400, 'ATTACHMENT_INVALID', '附件无效');
    const created = await this.retryOnUnique(() =>
      this.prisma.$transaction(async (tx) => {
        const code = await this.freshCode(tx);
        const course = await tx.course.create({
          data: {
            name: dto.name,
            description: dto.description ?? null,
            term: dto.term ? dto.term : null,
            status: 'draft',
            joinCode: code,
            joinCodeExpiresAt: new Date(this.clock.now() + DEFAULT_INVITE_DAYS * DAY_MS),
            ownerId,
            createdById,
          },
        });
        // 负责人同时作为 teacher 写入成员表
        await tx.courseMember.create({ data: { courseId: course.id, userId: ownerId, role: 'teacher' } });
        return course;
      }),
    );
    return created.id;
  }

  async createByTeacher(user: User, dto: CreateCourseDto) {
    const id = await this.create(dto, user.id, user.id);
    return this.detailView(id, 'owner');
  }

  /** POST /admin/courses：缺 ownerId 已由 DTO 拒绝（400）；目标不存在 404；存在但不是老师 403 */
  async createByAdmin(admin: User, dto: AdminCreateCourseDto) {
    const owner = await this.prisma.user.findFirst({
      where: { id: dto.ownerId, deletedAt: null },
      select: { id: true, role: true },
    });
    if (!owner) throw new AppException(404, 'USER_NOT_FOUND', '用户不存在');
    if (owner.role !== 'teacher') {
      throw new AppException(403, 'ADMIN_CANNOT_BE_COURSE_TEACHER', '课程负责人必须是老师账号');
    }
    const id = await this.create(dto, owner.id, admin.id);
    return this.detailView(id, null, true);
  }

  // ------------------------------------------------------------------ 5.2 详情 / 更新 / 删除

  async getForMember(user: User, courseId: string) {
    const role = await this.access.assertCourseRole(user.id, courseId);
    return this.detailView(courseId, role);
  }

  /**
   * PATCH /courses/:id（仅负责人，由 Guard 保证）与 PATCH /admin/courses/:id（仅管理员）共用。
   * 失败分支（规则表 v1.0.3）：已归档后再改（含取消归档）409 INVALID_STATE；名称不合法 400（DTO 校验）；
   * 外链图片 400 EXTERNAL_IMAGE_NOT_ALLOWED；任何失败数据不变。
   */
  /**
   * PATCH /courses/:id 与 PATCH /admin/courses/:id（规则第 15 条第 8 款）。
   *
   * 课程状态只允许三种迁移：draft→active、active→archived、archived→active；其余（含改回 draft、draft→archived）409 INVALID_STATE。
   * 同状态（active→active 等）视为没有迁移，不报错。
   * 归档课程只读（规则第 6 条 / v1.0.6 第 3 款）：**只放行单独的 `{ status: 'active' }`（取消归档）**，
   * 请求里同时带别的字段（名称、描述、学期），或只是重复 `status: 'archived'`，一律 409 INVALID_STATE。
   * 规则第15条第9款已确认此只读边界，其余既有归档例外不变。
   */
  async update(courseId: string, dto: UpdateCourseDto, actor: Actor) {
    const row = await this.loadRow(courseId);
    if (!row) throw Errors.notFound();
    const noFields = dto.name === undefined && dto.description === undefined && dto.term === undefined;
    if (noFields && dto.status === undefined) {
      throw Errors.validation([{ field: 'name', message: '至少提供 name / description / term / status 之一' }]);
    }
    if (row.status === 'archived') {
      if (!(noFields && dto.status === 'active')) throw this.archivedError();
    }
    if (dto.status !== undefined && !isAllowedCourseTransition(row.status, dto.status)) {
      throw new AppException(409, 'INVALID_STATE', `课程状态不能从 ${row.status} 改为 ${dto.status}`);
    }
    const imageIds = dto.description !== undefined ? assertNoExternalImages(dto.description, 'description') : null;

    const data: Prisma.CourseUpdateManyMutationInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.description !== undefined) data.description = dto.description === '' ? null : dto.description;
    if (dto.term !== undefined) data.term = dto.term ? dto.term : null;
    if (dto.status !== undefined) data.status = dto.status;

    // 条件更新（比较并交换）：并发下「别人刚刚改了状态」时本次不得覆盖，按最新状态重新判定。
    // 描述里的附件在同一事务里绑定，校验失败则整单回滚。
    const r = await this.prisma.$transaction(async (tx) => {
      const result = await tx.course.updateMany({
        where: { id: courseId, deletedAt: null, status: row.status },
        data,
      });
      if (result.count === 1 && imageIds) {
        await this.attachments.bind(tx, {
          courseId, uploaderId: actor.user.id, target: { type: 'course', id: courseId }, markdownIds: imageIds,
        });
      }
      return result;
    });
    if (r.count !== 1) {
      const again = await this.loadRow(courseId);
      if (!again) throw Errors.notFound();
      if (again.status === 'archived') throw this.archivedError();
      throw new AppException(409, 'INVALID_STATE', '课程状态刚刚发生变化，请刷新后重试');
    }
    if (actor.kind === 'admin') return this.detailView(courseId, null, true);
    return this.detailView(courseId, 'owner');
  }

  archivedError() {
    return new AppException(409, 'INVALID_STATE', '课程已归档，只读；需要先取消归档（单独提交 status: active）');
  }

  /** 归档课程对所有人只读：在写入类接口前调用 */
  async assertNotArchived(courseId: string) {
    const c = await this.prisma.course.findFirst({
      where: { id: courseId, deletedAt: null },
      select: { status: true },
    });
    if (!c) throw Errors.notFound();
    if (c.status === 'archived') throw this.archivedError();
  }

  /** DELETE /courses/:id（负责人）与 DELETE /admin/courses/:id：软删 */
  async softDelete(courseId: string) {
    const r = await this.prisma.course.updateMany({
      where: { id: courseId, deletedAt: null },
      data: { deletedAt: new Date(this.clock.now()) },
    });
    if (r.count !== 1) throw Errors.notFound();
  }

  // ------------------------------------------------------------------ 管理后台列表

  async adminList(q: AdminListCoursesQuery) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const deleted = q.deleted ?? 'exclude';
    const where: Prisma.CourseWhereInput = {
      ...(deleted === 'exclude' ? { deletedAt: null } : deleted === 'only' ? { deletedAt: { not: null } } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.term ? { term: q.term } : {}),
      ...(q.ownerId ? { ownerId: q.ownerId } : {}),
      ...(q.q ? { name: { contains: q.q, mode: 'insensitive' as const } } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.course.count({ where }),
      this.prisma.course.findMany({
        where,
        include: courseInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    const counts = await this.studentCounts(rows.map((r) => r.id));
    const items = rows.map((r) =>
      toCourseView(r, { myRole: null, withInviteCode: false, studentCount: counts.get(r.id) ?? 0, admin: true }),
    );
    return new Paged(items, { page, pageSize, total });
  }

  // ------------------------------------------------------------------ 5.3 邀请码

  async getInviteCode(courseId: string) {
    const c = await this.prisma.course.findFirst({
      where: { id: courseId, deletedAt: null },
      select: { joinCode: true, joinCodeExpiresAt: true },
    });
    if (!c) throw Errors.notFound();
    return { code: c.joinCode, expiresAt: c.joinCodeExpiresAt.toISOString() };
  }

  /**
   * 重置邀请码：行锁串行化（并发重置只会留下最后一次提交的码，其余旧码立即作废）。
   * 归档课程只读 → 409 INVALID_STATE。
   */
  async resetInviteCode(courseId: string, dto: ResetInviteCodeDto) {
    const days = dto.expiresInDays ?? DEFAULT_INVITE_DAYS;
    return this.retryOnUnique(() =>
      this.prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<Array<{ status: string }>>`
          SELECT status::text AS status FROM courses WHERE id = ${courseId}::uuid AND deleted_at IS NULL FOR UPDATE`;
        if (locked.length === 0) throw Errors.notFound();
        if (locked[0].status === 'archived') throw this.archivedError();
        const code = await this.freshCode(tx);
        const expiresAt = new Date(this.clock.now() + days * DAY_MS);
        await tx.course.update({ where: { id: courseId }, data: { joinCode: code, joinCodeExpiresAt: expiresAt } });
        return { code, expiresAt: expiresAt.toISOString() };
      }),
    );
  }

  // ------------------------------------------------------------------ 5.3 加入课程

  private joinKeys(userId: string, ip: string) {
    return [`join:fail:user:${userId}`, `join:fail:ip:${ip}`];
  }

  private async assertJoinAllowed(userId: string, ip: string) {
    for (const key of this.joinKeys(userId, ip)) {
      const s = await this.store.peek(key);
      if (s && s.count >= JOIN_MAX_FAILURES) throw Errors.rateLimited();
    }
  }

  private async recordJoinFailure(userId: string, ip: string) {
    for (const key of this.joinKeys(userId, ip)) {
      const s = await this.store.increment(key, JOIN_WINDOW_MS);
      if (s.count >= JOIN_MAX_FAILURES) await this.store.expire(key, JOIN_WINDOW_MS);
    }
  }

  private invalidCode() {
    // PRD v1.0.6 第 1 条：400 INVITE_CODE_INVALID；不泄露课程是否存在 / 标题 / 为何失败
    //（不存在、已作废、已过期、课程为草稿 / 归档 / 已删同一响应），并计入加入失败限流
    return Errors.inviteCodeInvalid();
  }

  /**
   * POST /courses/join（仅全局 student，由 @Roles 保证）。
   * 无效 / 已作废 / 过期 / 课程未处于 active（草稿、归档、已删）的码都算「失败」，按账号、按 IP 分别限流；
   * 码有效之后的业务结果（ALREADY_MEMBER / MEMBER_REMOVED）不计入失败次数。
   */
  async join(user: User, ip: string, dto: JoinCourseDto) {
    await this.assertJoinAllowed(user.id, ip);

    const code = normalizeInviteCode(dto.inviteCode);
    const course = isWellFormedInviteCode(code)
      ? await this.prisma.course.findFirst({
          where: {
            joinCode: code,
            deletedAt: null,
            status: 'active',
            joinCodeExpiresAt: { gt: new Date(this.clock.now()) },
          },
          select: { id: true },
        })
      : null;
    if (!course) {
      await this.recordJoinFailure(user.id, ip);
      throw this.invalidCode();
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        const rows = await tx.courseMember.findMany({
          where: { courseId: course.id, userId: user.id },
          orderBy: { joinedAt: 'desc' },
        });
        if (rows.some((r) => r.deletedAt === null)) {
          throw Errors.conflict('ALREADY_MEMBER', '你已经在该课程中');
        }
        if (rows.some((r) => r.removalKind === 'removed')) {
          throw new AppException(403, 'MEMBER_REMOVED', '你已被老师移出该课程，请联系老师恢复');
        }
        const left = rows[0];
        if (left) {
          // 主动退出者凭有效码再加入：恢复同一行（database.md 3.5），班级默认为空
          const r = await tx.courseMember.updateMany({
            where: { id: left.id, deletedAt: { not: null } },
            data: { deletedAt: null, removalKind: null, classId: null, role: 'student', joinedAt: new Date(this.clock.now()) },
          });
          if (r.count !== 1) throw Errors.conflict('ALREADY_MEMBER', '你已经在该课程中');
        } else {
          await tx.courseMember.create({ data: { courseId: course.id, userId: user.id, role: 'student' } });
        }
      });
    } catch (e) {
      // 并发加入：在籍部分唯一索引兜底，后到者得到 ALREADY_MEMBER
      if (isUniqueViolation(e)) throw Errors.conflict('ALREADY_MEMBER', '你已经在该课程中');
      throw e;
    }
    return this.detailView(course.id, 'student');
  }
}

/** 课程状态迁移表（规则第 15 条第 8 款）：只有 draft→active、active→archived、archived→active；同状态视为无迁移 */
export function isAllowedCourseTransition(from: string, to: string): boolean {
  if (from === to) return true;
  return (from === 'draft' && to === 'active') || (from === 'active' && to === 'archived') || (from === 'archived' && to === 'active');
}
