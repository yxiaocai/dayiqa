import { Inject, Injectable } from '@nestjs/common';
import type { User } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AppException, Errors } from '../common/errors/app-exception';
import { Paged } from '../common/interceptors/response.interceptor';
import { scanMarkdownImages } from '../common/utils/markdown-images';
import { isUuid } from '../common/utils/misc';
import { AttachmentsService } from '../uploads/attachments.service';
import { RATE_LIMIT_STORE, RateLimitStore } from '../rate-limit/rate-limit.store';
import {
  AdminListQuestionsQuery, AdminSearchQuery, CreateQuestionDto, FeedQuery, ListCourseQuestionsQuery, PageQuery,
  SearchQuery, TeacherQueueQuery, UpdateQuestionDto,
} from './dto/qa.dto';
import { QCtx, QaCore, contentVisible } from './qa-core';
import { QaNotifier } from './qa-notifier';
import { cannotAcceptOwn, draftCourseError, statusAfterAcceptance } from './qa-choices';
import { ClassFilter, queryQuestionIds } from './qa-query';
import { QaViews } from './qa-views.service';
import { questionInclude } from './qa-view';

const VIEW_DEDUPE_MS = 30 * 60_000;

@Injectable()
export class QuestionsService {
  constructor(
    private readonly core: QaCore,
    private readonly views: QaViews,
    private readonly prisma: PrismaService,
    private readonly notifier: QaNotifier,
    @Inject(RATE_LIMIT_STORE) private readonly store: RateLimitStore,
    private readonly attachments: AttachmentsService,
  ) {}

  // ------------------------------------------------------------------ 列表

  /** 调用者的课程：任教（含负责人）/ 在读。管理员在前台永远不是成员 → 都为空 */
  async myCourses(user: User): Promise<{ teacher: string[]; student: string[] }> {
    if (user.role === 'admin') return { teacher: [], student: [] };
    const rows = await this.prisma.courseMember.findMany({
      where: { userId: user.id, deletedAt: null, course: { deletedAt: null } },
      select: { courseId: true, role: true, course: { select: { ownerId: true } } },
    });
    const teacher: string[] = [];
    const student: string[] = [];
    for (const r of rows) (r.role === 'teacher' || r.course.ownerId === user.id ? teacher : student).push(r.courseId);
    return { teacher, student };
  }

  /** classId 筛选约定（api.md 6.0）。具体班级须属于可访问的课程，否则 404；格式不对 400 */
  private async parseClassFilter(raw: string | undefined, scope: string[]): Promise<ClassFilter> {
    if (raw === undefined || raw === '' || raw.toLowerCase() === 'all') return { kind: 'all' };
    const l = raw.toLowerCase();
    if (l === 'none' || l === 'unassigned') return { kind: 'none' };
    if (!isUuid(raw)) throw Errors.validation([{ field: 'classId', message: 'classId 必须是班级 id，或 all / none / unassigned' }]);
    const c = await this.prisma.class.findFirst({ where: { id: raw, courseId: { in: scope } }, select: { id: true } });
    if (!c) throw Errors.notFound();
    return { kind: 'id', id: raw };
  }

  private async assemble(ids: string[], user: User, teacherCourses: Set<string>) {
    if (ids.length === 0) return [];
    const rows = await this.prisma.question.findMany({ where: { id: { in: ids } }, include: questionInclude });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const ordered = ids.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r);
    return this.views.questionItems(ordered, { user, teacherCourses });
  }

  /** 6.1 跨课程问题流 */
  async feed(user: User, q: FeedQuery) {
    const mine = await this.myCourses(user);
    const all = [...mine.teacher, ...mine.student];
    if (q.courseId && !all.includes(q.courseId)) throw Errors.notFound();
    const scope = q.courseId ? [q.courseId] : all;
    const classFilter = await this.parseClassFilter(q.classId, scope);
    const sort = q.sort ?? 'latest';
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const { ids, total } = await queryQuestionIds(this.prisma, {
      viewerId: user.id, teacherCourseIds: mine.teacher, studentCourseIds: mine.student,
      courseId: q.courseId, classFilter, tag: q.tag,
      sort: sort === 'latest' ? 'latest' : sort, page, pageSize, now: this.core.now(),
    });
    const items = await this.assemble(ids, user, new Set(mine.teacher));
    return new Paged(items, { page, pageSize, total });
  }

  /** 6.1 课程内问题列表：置顶在前，再按最近活动；includeDeleted 仅老师 */
  async listCourse(user: User, courseId: string, q: ListCourseQuestionsQuery) {
    if (!isUuid(courseId)) throw Errors.notFound();
    const role = await this.core.roleOrNotFound(user.id, courseId);
    const isTeacher = role !== 'student';
    const includeDeleted = this.core.resolveIncludeDeleted(q.includeDeleted, isTeacher);
    const classFilter = await this.parseClassFilter(q.classId, [courseId]);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const { ids, total } = await queryQuestionIds(this.prisma, {
      viewerId: user.id,
      teacherCourseIds: isTeacher ? [courseId] : [],
      studentCourseIds: isTeacher ? [] : [courseId],
      courseId, classFilter, tag: q.tag, status: q.status,
      authorId: q.mine ? user.id : q.authorId,
      includeDeleted, sort: 'pinned_activity', page, pageSize, now: this.core.now(),
    });
    const items = await this.assemble(ids, user, new Set(isTeacher ? [courseId] : []));
    return new Paged(items, { page, pageSize, total });
  }

  // ------------------------------------------------------------------ 创建 / 详情 / 编辑 / 删除

  async create(user: User, courseId: string, dto: CreateQuestionDto) {
    if (!isUuid(courseId)) throw Errors.notFound();
    const role = await this.core.roleOrNotFound(user.id, courseId);
    const isTeacher = role !== 'student';
    const anonymous = dto.isAnonymous ?? dto.anonymous ?? false;
    // 匿名仅限学生（规则 10）：老师（负责人 / 共同授课）提交 true → 403
    if (anonymous && isTeacher) {
      throw new AppException(403, 'ANONYMOUS_NOT_ALLOWED', '老师不能匿名提问');
    }
    const course = await this.prisma.course.findFirst({ where: { id: courseId, deletedAt: null }, select: { status: true } });
    if (!course) throw Errors.notFound();
    if (course.status === 'archived') throw new AppException(409, 'INVALID_STATE', '课程已归档，只读，不能进行该操作');
    if (course.status !== 'active') throw draftCourseError();
    if (anonymous && !this.core.cfg.anonymousQuestionsEnabled) {
      throw Errors.validation([{ field: 'isAnonymous', message: '当前未开放匿名提问' }]);
    }
    await this.core.rateLimitWrite(user.id);
    const imageIds = this.core.checkMarkdown(dto.body, 'body', true);

    const id = await this.prisma.$transaction(async (tx) => {
      let classId: string | null;
      if (dto.classId !== undefined) {
        classId = dto.classId === null ? null : await this.core.assertClassInCourse(tx, dto.classId, courseId);
      } else {
        const m = await tx.courseMember.findFirst({ where: { courseId, userId: user.id, deletedAt: null }, select: { classId: true } });
        classId = m?.classId ?? null;
      }
      const tagIds = await this.core.assertTagsInCourse(tx, dto.tagIds ?? [], courseId);
      const now = this.core.now();
      const q = await tx.question.create({
        data: {
          courseId, classId, authorId: user.id, title: dto.title, body: dto.body ?? '',
          isAnonymous: anonymous, lastActivityAt: now,
          tags: { create: tagIds.map((tagId) => ({ tagId })) },
        },
      });
      await this.attachments.bind(tx, {
        courseId, uploaderId: user.id, target: { type: 'question', id: q.id },
        markdownIds: imageIds, extraIds: dto.attachmentIds,
      });
      return q.id;
    });
    return this.views.questionDetail(this.prisma, id, { user, isTeacher });
  }

  /** 6.3 详情：浏览次数同一用户 30 分钟内只记一次；软删的问题只有老师能打开（带 deletedAt） */
  async get(user: User, id: string) {
    const { q, isTeacher } = await this.core.readQuestion(user, id);
    if (!q.deletedAt) {
      const s = await this.store.increment(`qview:${user.id}:${id}`, VIEW_DEDUPE_MS);
      if (s.count === 1) {
        // 浏览数不算「内容被修改」：直接写计数列，不碰 updated_at
        await this.prisma.$executeRaw`UPDATE questions SET view_count = view_count + 1 WHERE id = ${id}::uuid`;
      }
    }
    return this.views.questionDetail(this.prisma, id, { user, isTeacher });
  }

  async update(user: User, id: string, dto: UpdateQuestionDto) {
    const touchesContent =
      dto.title !== undefined || dto.body !== undefined || dto.classId !== undefined ||
      dto.tagIds !== undefined || dto.attachmentIds !== undefined;
    if (!touchesContent && dto.status === undefined) {
      throw Errors.validation([{ field: 'title', message: '没有可修改的字段' }]);
    }
    return this.core.inQuestionTx(user, id, { write: true }, async (c) => {
      const isAuthor = c.q.authorId === user.id;
      // 规则15.9：隐藏期间只禁止status修改；可见性已由内核先判（其他人404），须先取消隐藏。
      if (dto.status !== undefined && c.q.hiddenAt) {
        throw new AppException(409, 'INVALID_STATE', '问题已隐藏，请先取消隐藏再关闭或重新打开');
      }
      // 老师不能改写学生的标题 / 正文（规则 14）；关闭 / 重新打开：作者或本课老师
      if (touchesContent && !isAuthor) throw Errors.forbidden('只有提问者本人可以修改问题内容');
      if (dto.status !== undefined && !isAuthor && !c.isTeacher) throw Errors.forbidden();
      c.assertActive();
      if (touchesContent) await this.core.rateLimitWrite(user.id);

      const data: Prisma.QuestionUpdateInput = {};
      let edited = false;
      if (dto.title !== undefined && dto.title !== c.q.title) { data.title = dto.title; edited = true; }
      if (dto.body !== undefined || dto.attachmentIds !== undefined) {
        const markdownIds = dto.body !== undefined
          ? this.core.checkMarkdown(dto.body, 'body', true)
          : scanMarkdownImages(c.q.body ?? '').attachmentIds;
        if (dto.body !== undefined && dto.body !== c.q.body) { data.body = dto.body; edited = true; }
        await this.attachments.bind(c.tx, {
          courseId: c.q.courseId, uploaderId: user.id, target: { type: 'question', id },
          markdownIds, extraIds: dto.attachmentIds,
        });
      }
      if (dto.classId !== undefined) {
        data.class = dto.classId === null
          ? { disconnect: true }
          : { connect: { id: await this.core.assertClassInCourse(c.tx, dto.classId, c.q.courseId) } };
      }
      if (dto.tagIds !== undefined) {
        const tagIds = await this.core.assertTagsInCourse(c.tx, dto.tagIds, c.q.courseId);
        await c.tx.questionTag.deleteMany({ where: { questionId: id } });
        if (tagIds.length) await c.tx.questionTag.createMany({ data: tagIds.map((tagId) => ({ questionId: id, tagId })) });
      }
      if (dto.status === 'closed') data.status = 'closed';
      if (dto.status === 'open') data.status = c.q.acceptedAnswerId ? 'answered' : 'open';
      if (edited) data.editedAt = this.core.now();
      if (Object.keys(data).length > 0) await c.tx.question.update({ where: { id }, data });
      return this.views.questionDetail(c.tx, id, { user, isTeacher: c.isTeacher });
    });
  }

  /** 软删：作者（无已采纳回答时）或本课老师。已采纳则提问者删除被拒绝 403 QUESTION_LOCKED */
  async remove(user: User, id: string): Promise<void> {
    await this.core.inQuestionTx(user, id, { write: true }, async (c) => {
      const isAuthor = c.q.authorId === user.id;
      if (!isAuthor && !c.isTeacher) throw Errors.forbidden();
      c.assertActive();
      if (isAuthor && c.q.acceptedAnswerId) {
        throw new AppException(403, 'QUESTION_LOCKED', '问题已有被采纳的回答，不能删除；请先取消采纳');
      }
      // 软删同时释放置顶名额（恢复后不自动再置顶）
      await c.tx.question.update({ where: { id }, data: { deletedAt: this.core.now(), pinnedAt: null } });
    });
  }

  // ------------------------------------------------------------------ 6.4 置顶 / 隐藏 / 恢复（老师）

  private teacherOnly(c: QCtx) {
    if (!c.isTeacher) throw Errors.forbidden('只有本课老师可以进行该操作');
  }

  async pin(user: User, id: string, on: boolean) {
    return this.core.inQuestionTx(user, id, { write: true }, async (c) => {
      this.teacherOnly(c);
      c.assertActive();
      if (on) {
        if (!c.q.pinnedAt) {
          // 对课程行加锁后再计数，避免并发超过 3 条（api.md 第 6 节）
          await c.tx.$queryRaw`SELECT id FROM courses WHERE id = ${c.q.courseId}::uuid FOR UPDATE`;
          const n = await c.tx.question.count({
            where: { courseId: c.q.courseId, pinnedAt: { not: null }, deletedAt: null, id: { not: id } },
          });
          if (n >= 3) throw new AppException(409, 'PIN_LIMIT_REACHED', '每门课程最多置顶 3 条问题');
          await c.tx.question.update({ where: { id }, data: { pinnedAt: this.core.now() } });
        }
      } else if (c.q.pinnedAt) {
        await c.tx.question.update({ where: { id }, data: { pinnedAt: null } });
      }
      return this.views.questionDetail(c.tx, id, { user, isTeacher: true });
    });
  }

  /** hide / unhide / restore：隐藏与软删是两个独立状态，各清各的；对不处于对应状态的问题操作幂等 200 */
  async changeState(user: User, id: string, action: 'hide' | 'unhide' | 'restore') {
    return this.core.inQuestionTx(user, id, { write: true, allowDeleted: action === 'restore' }, async (c) => {
      this.teacherOnly(c);
      c.assertActive();
      const data: Prisma.QuestionUpdateInput = {};
      if (action === 'hide' && !c.q.hiddenAt) data.hiddenAt = this.core.now();
      if (action === 'unhide' && c.q.hiddenAt) data.hiddenAt = null;
      if (action === 'restore' && c.q.deletedAt) data.deletedAt = null;
      if (Object.keys(data).length > 0) await c.tx.question.update({ where: { id }, data });
      return this.views.questionDetail(c.tx, id, { user, isTeacher: true });
    });
  }

  /** 后台恢复：一次清除隐藏和软删两个状态（PRD v1.0.7 第 9 条第 2 点） */
  async adminRestore(admin: User, id: string) {
    return this.core.inQuestionTx(admin, id, { write: true, allowDeleted: true, admin: true }, async (c) => {
      c.assertActive();
      if (c.q.hiddenAt || c.q.deletedAt) {
        await c.tx.question.update({ where: { id }, data: { hiddenAt: null, deletedAt: null } });
      }
      return this.views.questionDetail(c.tx, id, { user: admin, isTeacher: true });
    });
  }

  /** 后台：按 status=hidden|deleted、courseId 查看隐藏或软删的问题（含正文） */
  async adminList(admin: User, q: AdminListQuestionsQuery) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    if (q.courseId && !isUuid(q.courseId)) throw Errors.notFound();
    const stateFilter: Prisma.QuestionWhereInput =
      q.status === 'hidden' ? { hiddenAt: { not: null } }
        : q.status === 'deleted' ? { deletedAt: { not: null } }
          : { OR: [{ hiddenAt: { not: null } }, { deletedAt: { not: null } }] };
    const where: Prisma.QuestionWhereInput = { AND: [stateFilter, q.courseId ? { courseId: q.courseId } : {}] };
    const [rows, total] = await Promise.all([
      this.prisma.question.findMany({
        where, include: questionInclude, orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize, take: pageSize,
      }),
      this.prisma.question.count({ where }),
    ]);
    const items = await this.views.questionItems(rows, { user: admin, teacherCourses: new Set(), admin: true }, true);
    return new Paged(items, { page, pageSize, total });
  }

  // ------------------------------------------------------------------ 9 点赞

  async setVote(user: User, id: string, on: boolean) {
    return this.core.inQuestionTx(user, id, { write: true }, async (c) => {
      if (on && c.q.authorId === user.id) {
        throw new AppException(403, 'CANNOT_VOTE_OWN', '不能给自己的内容点赞');
      }
      c.assertActive();
      if (on) {
        const r = await c.tx.vote.createMany({
          data: [{ userId: user.id, targetType: 'question', targetId: id }], skipDuplicates: true,
        });
        if (r.count === 1) await c.tx.question.update({ where: { id }, data: { voteCount: { increment: 1 } } });
      } else {
        const r = await c.tx.vote.deleteMany({ where: { userId: user.id, targetType: 'question', targetId: id } });
        if (r.count === 1) await c.tx.question.update({ where: { id }, data: { voteCount: { decrement: 1 } } });
      }
      const fresh = await c.tx.question.findUniqueOrThrow({ where: { id }, select: { voteCount: true } });
      return { voted: on, voteCount: fresh.voteCount };
    });
  }

  // ------------------------------------------------------------------ 10 采纳

  /**
   * 采纳 / 更改采纳：提问者或本课老师。任何人不能采纳自己写的那一条（409 CANNOT_ACCEPT_OWN_ANSWER，PRD v1.0.7 第 15 条第 2 款）；
   * 本课老师可以采纳提问者的自答。在锁住问题行的事务里「后写覆盖」，最终只有一条；提交后按最终结果通知。
   */
  async accept(user: User, questionId: string, answerId: string) {
    const st = { prev: null as string | null, courseId: '', changed: false };
    const view = await this.core.inQuestionTx(user, questionId, { write: true }, async (c) => {
      // 先判目标可见性，不能用403或状态冲突泄露不可见回答是否存在。
      const a = await c.tx.answer.findFirst({ where: { id: answerId, questionId } });
      if (!a || !contentVisible(a, c.isTeacher, user.id)) throw Errors.notFound('回答不存在');
      if (c.q.authorId !== user.id && !c.isTeacher) throw Errors.forbidden('只有提问者或本课老师可以采纳回答');
      c.assertActive();
      if (a.deletedAt || a.hiddenAt) {
        throw new AppException(409, 'INVALID_STATE', '已隐藏或已删除的回答不能被采纳');
      }
      if (a.authorId === user.id) {
        throw cannotAcceptOwn();
      }
      st.courseId = c.q.courseId;
      if (c.q.acceptedAnswerId !== answerId) {
        st.prev = c.q.acceptedAnswerId;
        st.changed = true;
        await c.tx.question.update({
          where: { id: questionId },
          data: { acceptedAnswerId: answerId, status: statusAfterAcceptance(c.q.status, true) },
        });
      }
      return this.views.questionDetail(c.tx, questionId, { user, isTeacher: c.isTeacher });
    });
    if (st.changed) {
      await this.notifier.acceptanceChanged({
        courseId: st.courseId, questionId, actorId: user.id, previousAnswerId: st.prev, currentAnswerId: answerId,
      });
    }
    return view;
  }

  async unaccept(user: User, questionId: string) {
    const st = { prev: null as string | null, courseId: '' };
    const view = await this.core.inQuestionTx(user, questionId, { write: true }, async (c) => {
      if (c.q.authorId !== user.id && !c.isTeacher) throw Errors.forbidden('只有提问者或本课老师可以取消采纳');
      c.assertActive();
      if (c.q.acceptedAnswerId) {
        st.prev = c.q.acceptedAnswerId;
        st.courseId = c.q.courseId;
        await c.tx.question.update({
          where: { id: questionId },
          data: { acceptedAnswerId: null, status: statusAfterAcceptance(c.q.status, false) },
        });
      }
      return this.views.questionDetail(c.tx, questionId, { user, isTeacher: c.isTeacher });
    });
    if (st.prev) {
      await this.notifier.acceptanceChanged({
        courseId: st.courseId, questionId, actorId: user.id, previousAnswerId: st.prev, currentAnswerId: null,
      });
    }
    return view;
  }

  // ------------------------------------------------------------------ 我的内容（api.md 4.3）

  /** GET /users/me/questions：只含我仍在籍 / 任教的课程里、未软删的提问（自己的隐藏、匿名提问可见并带标记） */
  async myQuestions(user: User, q: PageQuery) {
    const mine = await this.myCourses(user);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const { ids, total } = await queryQuestionIds(this.prisma, {
      viewerId: user.id, teacherCourseIds: mine.teacher, studentCourseIds: mine.student,
      authorId: user.id, sort: 'latest', page, pageSize, now: this.core.now(),
    });
    const items = await this.assemble(ids, user, new Set(mine.teacher));
    return new Paged(items, { page, pageSize, total });
  }

  /** GET /users/me/answers：回答摘要（带所属问题 id / title / courseId / courseName，正文截断为 snippet） */
  async myAnswers(user: User, q: PageQuery) {
    const mine = await this.myCourses(user);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const where: Prisma.AnswerWhereInput = {
      authorId: user.id,
      deletedAt: null,
      question: {
        deletedAt: null,
        OR: [
          { courseId: { in: mine.teacher } },
          { courseId: { in: mine.student }, OR: [{ hiddenAt: null }, { authorId: user.id }] },
        ],
      },
    };
    const [rows, total] = await Promise.all([
      this.prisma.answer.findMany({
        where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: (page - 1) * pageSize, take: pageSize,
        include: { question: { select: { id: true, title: true, courseId: true, acceptedAnswerId: true, course: { select: { name: true } } } } },
      }),
      this.prisma.answer.count({ where }),
    ]);
    const items = rows.map((a) => ({
      id: a.id,
      questionId: a.questionId,
      questionTitle: a.question.title,
      courseId: a.question.courseId,
      courseName: a.question.course.name,
      question: { id: a.question.id, title: a.question.title, courseId: a.question.courseId, courseName: a.question.course.name },
      snippet: makeSnippet(a.body, null),
      isOfficial: a.isOfficial,
      isAccepted: a.question.acceptedAnswerId === a.id,
      voteCount: a.voteCount,
      commentCount: a.commentCount,
      hiddenAt: a.hiddenAt ? a.hiddenAt.toISOString() : null,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
    }));
    return new Paged(items, { page, pageSize, total });
  }

  // ------------------------------------------------------------------ 14 搜索

  private keyword(raw: string | undefined): string {
    const kw = (raw ?? '').trim();
    if (kw === '') throw new AppException(400, 'INVALID_STATE', '请输入搜索关键词');
    return kw;
  }

  private async searchItems(ids: string[], kw: string, user: User, teacherCourses: Set<string>, admin: boolean) {
    if (ids.length === 0) return [];
    const rows = await this.prisma.question.findMany({ where: { id: { in: ids } }, include: questionInclude });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const ordered = ids.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r);
    const views = await this.views.questionItems(ordered, { user, teacherCourses, admin });
    return views.map((v, i) => ({ ...v, snippet: makeSnippet(ordered[i].body, kw) }));
  }

  /** GET /search：只搜我加入 / 任教的课程里的问题标题和正文；不含软删；每用户每分钟 searchMaxPerMinute 次 */
  async search(user: User, q: SearchQuery) {
    const kw = this.keyword(q.q);
    await this.core.rateLimitSearch(user.id);
    const mine = await this.myCourses(user);
    const all = [...mine.teacher, ...mine.student];
    if (q.courseId && !all.includes(q.courseId)) throw Errors.notFound();
    const scope = q.courseId ? [q.courseId] : all;
    const classFilter = await this.parseClassFilter(q.classId, scope);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const { ids, total } = await queryQuestionIds(this.prisma, {
      viewerId: user.id, teacherCourseIds: mine.teacher, studentCourseIds: mine.student,
      courseId: q.courseId, classFilter, tag: q.tag, search: kw, sort: 'search', page, pageSize, now: this.core.now(),
    });
    return new Paged(await this.searchItems(ids, kw, user, new Set(mine.teacher), false), { page, pageSize, total });
  }

  /** GET /admin/search：全站搜索；含隐藏，软删需显式 includeDeleted=true；作者真名可见（后台通道） */
  async adminSearch(admin: User, q: AdminSearchQuery) {
    const kw = this.keyword(q.q);
    await this.core.rateLimitSearch(admin.id);
    if (q.courseId) {
      const c = await this.prisma.course.findFirst({ where: { id: q.courseId, deletedAt: null }, select: { id: true } });
      if (!c) throw Errors.notFound();
    }
    let classFilter: ClassFilter = { kind: 'all' };
    if (q.classId !== undefined && q.classId !== '' && q.classId.toLowerCase() !== 'all') {
      const l = q.classId.toLowerCase();
      if (l === 'none' || l === 'unassigned') classFilter = { kind: 'none' };
      else {
        if (!isUuid(q.classId)) throw Errors.validation([{ field: 'classId', message: 'classId 必须是班级 id，或 all / none / unassigned' }]);
        const c = await this.prisma.class.findFirst({
          where: { id: q.classId, deletedAt: null, ...(q.courseId ? { courseId: q.courseId } : {}) }, select: { id: true },
        });
        if (!c) throw Errors.notFound();
        classFilter = { kind: 'id', id: q.classId };
      }
    }
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const { ids, total } = await queryQuestionIds(this.prisma, {
      viewerId: admin.id, teacherCourseIds: [], studentCourseIds: [], admin: true,
      courseId: q.courseId, classFilter, tag: q.tag, search: kw, includeDeleted: q.includeDeleted === true,
      sort: 'search', page, pageSize, now: this.core.now(),
    });
    return new Paged(await this.searchItems(ids, kw, admin, new Set(), true), { page, pageSize, total });
  }

  // ------------------------------------------------------------------ 15 教师待办 / 后台队列

  private withWait(item: Record<string, unknown>, now: Date) {
    const created = Date.parse(String(item.createdAt));
    const waitingMinutes = Number.isFinite(created) ? Math.max(0, Math.floor((now.getTime() - created) / 60_000)) : 0;
    return { ...item, waitingMinutes };
  }

  /** GET /teacher/queue。管理员与非任课老师 403；指定的课不是自己任教的 404。 */
  async teacherQueue(user: User, q: TeacherQueueQuery) {
    if (user.role !== 'teacher') throw Errors.forbidden('只有任课老师可以查看待办');
    const mine = await this.myCourses(user);
    if (mine.teacher.length === 0) throw Errors.forbidden('只有任课老师可以查看待办');
    if (q.courseId && !mine.teacher.includes(q.courseId)) throw Errors.notFound();
    const scope = q.courseId ? [q.courseId] : mine.teacher;
    const classFilter = await this.parseClassFilter(q.classId, scope);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const now = this.core.now();
    const { ids, total } = await queryQuestionIds(this.prisma, {
      viewerId: user.id, teacherCourseIds: mine.teacher, studentCourseIds: [],
      courseId: q.courseId, classFilter, sort: 'queue', page, pageSize, now,
    });
    const items = await this.assemble(ids, user, new Set(mine.teacher));
    return new Paged(items.map((item) => this.withWait(item, now)), { page, pageSize, total });
  }

  /** GET /admin/question-queue。未解决、按创建时间升序；作者按后台通道可见。 */
  async adminQueue(admin: User, q: TeacherQueueQuery) {
    if (q.courseId) {
      if (!isUuid(q.courseId)) throw Errors.notFound();
      const c = await this.prisma.course.findFirst({ where: { id: q.courseId, deletedAt: null }, select: { id: true } });
      if (!c) throw Errors.notFound();
    }
    const classFilter = await this.parseAdminClass(q.classId, q.courseId);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const now = this.core.now();
    const { ids, total } = await queryQuestionIds(this.prisma, {
      viewerId: admin.id, teacherCourseIds: [], studentCourseIds: [], admin: true,
      courseId: q.courseId, classFilter, sort: 'queue', page, pageSize, now,
    });
    if (ids.length === 0) return new Paged([], { page, pageSize, total });
    const rows = await this.prisma.question.findMany({ where: { id: { in: ids } }, include: questionInclude });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const ordered = ids.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r);
    const views = await this.views.questionItems(ordered, { user: admin, teacherCourses: new Set(), admin: true });
    return new Paged(views.map((item) => this.withWait(item, now)), { page, pageSize, total });
  }

  private async parseAdminClass(raw: string | undefined, courseId?: string): Promise<ClassFilter> {
    if (raw === undefined || raw === '' || raw.toLowerCase() === 'all') return { kind: 'all' };
    const l = raw.toLowerCase();
    if (l === 'none' || l === 'unassigned') return { kind: 'none' };
    if (!isUuid(raw)) throw Errors.validation([{ field: 'classId', message: 'classId 必须是班级 id，或 all / none / unassigned' }]);
    const c = await this.prisma.class.findFirst({
      where: { id: raw, deletedAt: null, ...(courseId ? { courseId } : {}) },
      select: { id: true },
    });
    if (!c) throw Errors.notFound();
    return { kind: 'id', id: raw };
  }
}

/**
 * 摘要：把换行压成空格；有关键词时取第一处命中前后各 40 个字（按码点），否则取开头 80 个字。
 * 返回纯文本（不做 HTML 处理，前端必须当文本渲染，api.md 第 14 节）。
 */
export function makeSnippet(body: string, kw: string | null): string {
  const flat = body.replace(/\s+/g, ' ').trim();
  const cps = [...flat];
  if (kw) {
    const m = new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu').exec(flat);
    if (m) {
      const start = [...flat.slice(0, m.index)].length;
      const end = start + [...m[0]].length;
      const from = Math.max(0, start - 40);
      const to = Math.min(cps.length, end + 40);
      return `${from > 0 ? '…' : ''}${cps.slice(from, to).join('')}${to < cps.length ? '…' : ''}`;
    }
  }
  return cps.length > 80 ? `${cps.slice(0, 80).join('')}…` : flat;
}
