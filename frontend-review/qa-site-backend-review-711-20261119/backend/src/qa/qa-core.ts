import { Inject, Injectable } from '@nestjs/common';
import type { Prisma, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CLOCK, Clock } from '../common/clock/clock';
import { AppException, Errors } from '../common/errors/app-exception';
import { assertScanClean, scanMarkdownImages } from '../common/utils/markdown-images';
import { isUuid } from '../common/utils/misc';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { CourseAccessService, CourseRoleName } from '../course-access/course-access.service';
import { RateLimitService } from '../rate-limit/rate-limit.service';
import { draftCourseError } from './qa-choices';
import { Tx, lockQuestion } from './qa-counters';

/**
 * 问答模块的公共内核：权限 / 可见性判定、事务与行锁、限流、Markdown 校验。
 *
 * 判定顺序（所有接口一致）：401（全局守卫）→ 非课内成员 / 内容对该调用者不可见 404 → 课内角色不足 403
 * → 归档（或创建时课程非 active）409 INVALID_STATE → 限流 429 → 正文校验 400 → 业务状态。
 * 管理员在前台永远不是课内成员，一律 404（走 /admin/*）。
 */

export type QuestionFull = Prisma.QuestionGetPayload<{
  include: { course: { select: { id: true; status: true; ownerId: true } } };
}>;

export interface QCtx {
  tx: Tx;
  q: QuestionFull;
  role: CourseRoleName;
  isTeacher: boolean;
  user: User;
  /** 课程已归档 → 409；create=true 时课程必须是 active（草稿也 409） */
  assertActive: (create?: boolean) => void;
}

export interface QOpts {
  /** 写操作：问题被软删后一律 404（PRD v1.0.7 第 9 条第 5 点），除非 allowDeleted（老师恢复） */
  write: boolean;
  allowDeleted?: boolean;
  /** 管理后台：不要求课内角色，视同老师；仍受归档限制 */
  admin?: boolean;
}

export const archivedError = () =>
  new AppException(409, 'INVALID_STATE', '课程已归档，只读，不能进行该操作');

/** 内容（回答 / 追问）对某个查看者是否可见：老师全可见；其他人看不到软删，隐藏的只有作者本人能看到 */
export function contentVisible(
  c: { authorId: string; hiddenAt: Date | null; deletedAt: Date | null },
  isTeacher: boolean,
  userId: string,
): boolean {
  if (isTeacher) return true;
  if (c.deletedAt) return false;
  return !c.hiddenAt || c.authorId === userId;
}

/** 问题对某个查看者是否可见（PRD 第 5 节）：软删只有老师能看；隐藏只有作者和老师能看 */
export function questionVisible(
  q: { authorId: string; hiddenAt: Date | null; deletedAt: Date | null },
  isTeacher: boolean,
  userId: string,
): boolean {
  return contentVisible(q, isTeacher, userId);
}

@Injectable()
export class QaCore {
  constructor(
    readonly prisma: PrismaService,
    readonly access: CourseAccessService,
    private readonly rate: RateLimitService,
    @Inject(APP_CONFIG) readonly cfg: AppConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  now(): Date {
    return new Date(this.clock.now());
  }

  /** 写操作限流（提问 / 回答 / 追问）：同一用户每分钟最多 qaWriteMaxPerMinute 次，超出 429 */
  async rateLimitWrite(userId: string): Promise<void> {
    await this.rate.consume(`qa-write:${userId}`, this.cfg.qaWriteMaxPerMinute, 60_000, '操作过于频繁，请稍后再试');
  }

  /** 搜索限流：同一用户每分钟最多 searchMaxPerMinute 次（api.md 第 14 节），超出 429 */
  async rateLimitSearch(userId: string): Promise<void> {
    await this.rate.consume(`search:${userId}`, this.cfg.searchMaxPerMinute, 60_000, '搜索过于频繁，请稍后再试');
  }

  /** 课内角色；不是成员（含管理员、课程已删）→ 404 */
  async roleOrNotFound(userId: string, courseId: string): Promise<CourseRoleName> {
    const role = await this.access.getCourseRole(userId, courseId);
    if (!role) throw Errors.notFound();
    return role;
  }

  /**
   * 在「锁住问题行」的事务里操作一个问题（计数、采纳、置顶、隐藏等都经由这里，保证并发下被问题行串行化）。
   * 事务内重新读取问题并重新判定可见性，所以预读与加锁之间发生的隐藏 / 软删不会被漏掉。
   */
  async inQuestionTx<T>(
    user: User,
    questionId: string,
    opts: QOpts,
    fn: (c: QCtx) => Promise<T>,
  ): Promise<T> {
    if (!isUuid(questionId)) throw Errors.notFound();
    const pre = await this.prisma.question.findUnique({ where: { id: questionId }, select: { courseId: true } });
    if (!pre) throw Errors.notFound();
    const role: CourseRoleName = opts.admin ? 'owner' : await this.roleOrNotFound(user.id, pre.courseId);
    return this.prisma.$transaction(
      async (tx) => {
        if (!(await lockQuestion(tx, questionId))) throw Errors.notFound();
        const q = await tx.question.findUnique({
          where: { id: questionId },
          include: { course: { select: { id: true, status: true, ownerId: true } } },
        });
        if (!q) throw Errors.notFound();
        if (!opts.admin) {
          const live = await tx.course.findFirst({ where: { id: q.courseId, deletedAt: null }, select: { id: true } });
          if (!live) throw Errors.notFound();
        }
        const isTeacher = role === 'owner' || role === 'teacher';
        if (!opts.admin && !questionVisible(q, isTeacher, user.id)) throw Errors.notFound();
        if (opts.write && q.deletedAt && !opts.allowDeleted) throw Errors.notFound();
        return fn({
          tx, q, role, isTeacher, user,
          assertActive: (create = false) => {
            if (q.course.status === 'archived') throw archivedError();
            if (create && q.course.status !== 'active') {
              throw draftCourseError();
            }
          },
        });
      },
      { timeout: 15_000, maxWait: 15_000 },
    );
  }

  /** 只读：问题对调用者可见则返回（不加锁、不开事务），否则 404 */
  async readQuestion(user: User, questionId: string) {
    if (!isUuid(questionId)) throw Errors.notFound();
    const q = await this.prisma.question.findUnique({ where: { id: questionId } });
    if (!q) throw Errors.notFound();
    const role = await this.roleOrNotFound(user.id, q.courseId);
    const isTeacher = role === 'owner' || role === 'teacher';
    if (!questionVisible(q, isTeacher, user.id)) throw Errors.notFound();
    return { q, role, isTeacher };
  }

  /**
   * includeDeleted=true 的权限（PRD v1.0.7 第 10、13 条）：非成员 404（由调用方先判），本课学生 403。
   * 返回是否真的要包含软删项。
   */
  resolveIncludeDeleted(flag: boolean | undefined, isTeacher: boolean): boolean {
    if (!flag) return false;
    if (!isTeacher) throw Errors.forbidden('只有本课老师可以查看已删除的内容');
    return true;
  }

  /**
   * Markdown 字段统一校验：代码之外的外链 / data: / 引用式图片 / 被禁标签整单拒绝（400 EXTERNAL_IMAGE_NOT_ALLOWED）；
   * requireContent 时，没有文字也没有图片 / 代码 / 公式则 400 VALIDATION_ERROR（api.md 1.3「空内容」）。
   * TODO（附件模块）：attachment:// 引用的归属与状态校验（400 ATTACHMENT_INVALID）、attachmentIds 绑定与单篇 9 张上限。
   */
  checkMarkdown(text: string | null | undefined, field: string, requireContent: boolean): void {
    const scan = scanMarkdownImages(text ?? '');
    assertScanClean(scan, field);
    if (requireContent && !scan.hasText && !scan.hasMedia) {
      throw Errors.validation([{ field, message: '正文不能为空（可以只有图片、代码或公式）' }]);
    }
  }

  /** 校验班级属于本课且未删除；通过返回班级 id */
  async assertClassInCourse(tx: Tx | PrismaService, classId: string, courseId: string): Promise<string> {
    const c = await tx.class.findFirst({ where: { id: classId, courseId, deletedAt: null }, select: { id: true } });
    if (!c) throw Errors.validation([{ field: 'classId', message: '班级不存在或不属于本课程' }]);
    return c.id;
  }

  async assertTagsInCourse(tx: Tx | PrismaService, tagIds: string[], courseId: string): Promise<string[]> {
    const ids = [...new Set(tagIds)];
    if (ids.length === 0) return [];
    const n = await tx.tag.count({ where: { id: { in: ids }, courseId, deletedAt: null } });
    if (n !== ids.length) throw Errors.validation([{ field: 'tagIds', message: '标签不存在或不属于本课程' }]);
    return ids;
  }

  /** 批量取课内角色（回答 / 追问作者高亮老师用）。已不在籍的作者按学生处理 */
  async roleResolver(courseId: string, ownerId: string, userIds: string[]): Promise<(id: string) => 'owner' | 'teacher' | 'student'> {
    const ids = [...new Set(userIds)];
    const rows = ids.length
      ? await this.prisma.courseMember.findMany({
          where: { courseId, userId: { in: ids }, deletedAt: null },
          select: { userId: true, role: true },
        })
      : [];
    const m = new Map(rows.map((r) => [r.userId, r.role]));
    return (id) => (id === ownerId ? 'owner' : m.get(id) === 'teacher' ? 'teacher' : 'student');
  }
}
