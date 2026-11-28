import { Injectable } from '@nestjs/common';
import type { Answer, Prisma, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AppException, Errors } from '../common/errors/app-exception';
import { Paged } from '../common/interceptors/response.interceptor';
import { scanMarkdownImages } from '../common/utils/markdown-images';
import { isUuid } from '../common/utils/misc';
import { AttachmentsService } from '../uploads/attachments.service';
import { CreateAnswerDto, ListAnswersQuery, UpdateAnswerDto } from './dto/qa.dto';
import { closedQuestionError, statusAfterAcceptance } from './qa-choices';
import { QCtx, QaCore, contentVisible } from './qa-core';
import { adjustForAnswerValidity } from './qa-counters';
import { QaNotifier } from './qa-notifier';
import { QaViews } from './qa-views.service';
import { answerInclude, isValid } from './qa-view';

export interface ACtx extends QCtx {
  a: Answer;
}

export interface AOpts {
  write: boolean;
  /** 允许操作已软删的回答（老师的 hide / unhide / restore / 重复删除幂等） */
  allowDeletedAnswer?: boolean;
  /** 后台：不要求课内角色，所属问题被软删也放行（后台恢复） */
  admin?: boolean;
}

export type AnswerAction = 'hide' | 'unhide' | 'restore';

/** 一次回答状态变更的结果：用于提交后补发「被动取消采纳」通知 */
interface StateResult {
  answer: Answer;
  unaccepted: boolean;
}

@Injectable()
export class AnswersService {
  constructor(
    private readonly core: QaCore,
    private readonly views: QaViews,
    private readonly prisma: PrismaService,
    private readonly notifier: QaNotifier,
    private readonly attachments: AttachmentsService,
  ) {}

  // ------------------------------------------------------------------ 事务封装

  /**
   * 先预读回答得到所属问题，再走「锁问题行」的事务，事务内重新读取回答并判定可见性：
   * 软删的回答只有老师能看到；隐藏的回答只有作者和老师能看到；不可见一律 404。
   */
  async inAnswerTx<T>(user: User, answerId: string, opts: AOpts, fn: (c: ACtx) => Promise<T>): Promise<T> {
    if (!isUuid(answerId)) throw Errors.notFound();
    const pre = await this.prisma.answer.findUnique({ where: { id: answerId }, select: { questionId: true } });
    if (!pre) throw Errors.notFound();
    return this.core.inQuestionTx(
      user, pre.questionId, { write: opts.write, admin: opts.admin, allowDeleted: opts.admin === true },
      async (c) => {
        const a = await c.tx.answer.findUnique({ where: { id: answerId } });
        if (!a || a.questionId !== pre.questionId) throw Errors.notFound();
        if (!opts.admin && !contentVisible(a, c.isTeacher, user.id)) throw Errors.notFound();
        if (opts.write && a.deletedAt && !opts.allowDeletedAnswer && !opts.admin) throw Errors.notFound();
        return fn({ ...c, a });
      },
    );
  }

  private teacherOnly(c: QCtx) {
    if (!c.isTeacher) throw Errors.forbidden('只有本课老师可以进行该操作');
  }

  /**
   * 修改回答的隐藏 / 软删状态（唯一入口，隐藏、取消隐藏、软删、恢复、后台恢复都经过这里）：
   * 只有「有效性」真的变化才增减计数；变为无效且该回答正被采纳时，先自动取消采纳（status 重算，closed 保持 closed）。
   */
  async applyState(c: QCtx, a: Answer, change: { hidden?: boolean; deleted?: boolean }): Promise<StateResult> {
    const data: Prisma.AnswerUpdateInput = {};
    const now = this.core.now();
    if (change.hidden === true && !a.hiddenAt) data.hiddenAt = now;
    if (change.hidden === false && a.hiddenAt) data.hiddenAt = null;
    if (change.deleted === true && !a.deletedAt) data.deletedAt = now;
    if (change.deleted === false && a.deletedAt) data.deletedAt = null;
    if (Object.keys(data).length === 0) return { answer: a, unaccepted: false };
    const was = isValid(a);
    const updated = await c.tx.answer.update({ where: { id: a.id }, data });
    const is = isValid(updated);
    await adjustForAnswerValidity(c.tx, { questionId: a.questionId, commentCount: updated.commentCount }, was, is);
    let unaccepted = false;
    if (was && !is && c.q.acceptedAnswerId === a.id) {
      await c.tx.question.update({
        where: { id: a.questionId },
        data: { acceptedAnswerId: null, status: statusAfterAcceptance(c.q.status, false) },
      });
      unaccepted = true;
    }
    return { answer: updated, unaccepted };
  }

  private async afterUnaccept(c: QCtx, r: StateResult, actorId: string) {
    if (!r.unaccepted) return;
    await this.notifier.acceptanceChanged({
      courseId: c.q.courseId, questionId: c.q.id, actorId, previousAnswerId: r.answer.id, currentAnswerId: null,
    });
  }

  // ------------------------------------------------------------------ 7 列表 / 创建 / 编辑 / 删除

  async list(user: User, questionId: string, q: ListAnswersQuery) {
    const { q: question, isTeacher } = await this.core.readQuestion(user, questionId);
    const includeDeleted = this.core.resolveIncludeDeleted(q.includeDeleted, isTeacher);
    const where: Prisma.AnswerWhereInput = { questionId };
    if (!isTeacher) {
      where.deletedAt = null;
      where.OR = [{ hiddenAt: null }, { authorId: user.id }];
    } else if (!includeDeleted) {
      where.deletedAt = null;
    }
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const sort = q.sort ?? 'createdAt:asc';
    const orderBy: Prisma.AnswerOrderByWithRelationInput[] =
      sort === 'createdAt:desc' ? [{ createdAt: 'desc' }, { id: 'asc' }]
        : sort === 'voteCount:desc' ? [{ voteCount: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }]
          : [{ createdAt: 'asc' }, { id: 'asc' }];
    const [rows, total] = await Promise.all([
      this.prisma.answer.findMany({ where, include: answerInclude, orderBy, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.answer.count({ where }),
    ]);
    const items = await this.views.answerViews(this.prisma, rows, question, { user, isTeacher });
    return new Paged(items, { page, pageSize, total });
  }

  async create(user: User, questionId: string, dto: CreateAnswerDto) {
    const st = { id: '', courseId: '' };
    const view = await this.core.inQuestionTx(user, questionId, { write: true }, async (c) => {
      c.assertActive(true);
      await this.core.rateLimitWrite(user.id);
      const imageIds = this.core.checkMarkdown(dto.body, 'body', true);
      if (c.q.status === 'closed') throw closedQuestionError();
      const a = await c.tx.answer.create({ data: { questionId, authorId: user.id, body: dto.body ?? '' } });
      await this.attachments.bind(c.tx, {
        courseId: c.q.courseId, uploaderId: user.id, target: { type: 'answer', id: a.id },
        markdownIds: imageIds, extraIds: dto.attachmentIds,
      });
      await c.tx.question.update({
        where: { id: questionId },
        data: { answerCount: { increment: 1 }, lastActivityAt: this.core.now() },
      });
      st.id = a.id;
      st.courseId = c.q.courseId;
      return this.views.answerView(c.tx, a.id, { user, isTeacher: c.isTeacher });
    });
    await this.notifier.newAnswer({ courseId: st.courseId, questionId, answerId: st.id, actorId: user.id });
    return view;
  }

  async update(user: User, id: string, dto: UpdateAnswerDto) {
    if (dto.body === undefined && dto.attachmentIds === undefined) {
      throw Errors.validation([{ field: 'body', message: '没有可修改的字段' }]);
    }
    return this.inAnswerTx(user, id, { write: true }, async (c) => {
      if (c.a.authorId !== user.id) throw Errors.forbidden('只有回答作者本人可以修改回答');
      c.assertActive();
      if (c.q.acceptedAnswerId === c.a.id) {
        throw new AppException(403, 'ANSWER_LOCKED', '回答已被采纳，不能修改；请先取消采纳');
      }
      await this.core.rateLimitWrite(user.id);
      const imageIds = dto.body !== undefined
        ? this.core.checkMarkdown(dto.body, 'body', true)
        : scanMarkdownImages(c.a.body ?? '').attachmentIds;
      if (dto.body !== undefined && dto.body !== c.a.body) {
        await c.tx.answer.update({ where: { id: id }, data: { body: dto.body } });
      }
      await this.attachments.bind(c.tx, {
        courseId: c.q.courseId, uploaderId: user.id, target: { type: 'answer', id },
        markdownIds: imageIds, extraIds: dto.attachmentIds,
      });
      return this.views.answerView(c.tx, id, { user, isTeacher: c.isTeacher });
    });
  }

  /** 软删：作者（未被采纳）或本课老师；已采纳的回答作者亦不能删（ANSWER_LOCKED），老师删则先自动取消采纳 */
  async remove(user: User, id: string): Promise<void> {
    let r: StateResult | null = null;
    let ctx: QCtx | null = null;
    await this.inAnswerTx(user, id, { write: true, allowDeletedAnswer: true }, async (c) => {
      const isAuthor = c.a.authorId === user.id;
      if (!isAuthor && !c.isTeacher) throw Errors.forbidden('只能删除自己的回答');
      c.assertActive();
      if (isAuthor && c.q.acceptedAnswerId === c.a.id) {
        throw new AppException(403, 'ANSWER_LOCKED', '回答已被采纳，不能删除；请先取消采纳');
      }
      r = await this.applyState(c, c.a, { deleted: true });
      ctx = c;
    });
    if (r && ctx) await this.afterUnaccept(ctx, r, user.id);
  }

  // ------------------------------------------------------------------ 7.1 官方 / 7.2 hide・unhide・restore

  async setOfficial(user: User, id: string, on: boolean) {
    return this.inAnswerTx(user, id, { write: true }, async (c) => {
      this.teacherOnly(c);
      c.assertActive();
      if (c.a.isOfficial !== on) await c.tx.answer.update({ where: { id }, data: { isOfficial: on } });
      return this.views.answerView(c.tx, id, { user, isTeacher: true });
    });
  }

  async changeState(user: User, id: string, action: AnswerAction) {
    let r: StateResult | null = null;
    let ctx: QCtx | null = null;
    const view = await this.inAnswerTx(user, id, { write: true, allowDeletedAnswer: true }, async (c) => {
      this.teacherOnly(c);
      c.assertActive();
      r = await this.applyState(c, c.a, action === 'hide' ? { hidden: true } : action === 'unhide' ? { hidden: false } : { deleted: false });
      ctx = c;
      return this.views.answerView(c.tx, id, { user, isTeacher: true });
    });
    if (r && ctx) await this.afterUnaccept(ctx, r, user.id);
    return view;
  }

  /** 后台恢复：一次清除隐藏和软删（PRD v1.0.7 第 9 条第 2 点）；仍受归档限制 */
  async adminRestore(admin: User, id: string) {
    return this.inAnswerTx(admin, id, { write: true, allowDeletedAnswer: true, admin: true }, async (c) => {
      c.assertActive();
      await this.applyState(c, c.a, { hidden: false, deleted: false });
      return this.views.answerView(c.tx, id, { user: admin, isTeacher: true });
    });
  }

  // ------------------------------------------------------------------ 9 点赞

  async setVote(user: User, id: string, on: boolean) {
    return this.inAnswerTx(user, id, { write: true }, async (c) => {
      if (on && c.a.authorId === user.id) throw new AppException(403, 'CANNOT_VOTE_OWN', '不能给自己的内容点赞');
      c.assertActive();
      if (on) {
        const r = await c.tx.vote.createMany({ data: [{ userId: user.id, targetType: 'answer', targetId: id }], skipDuplicates: true });
        if (r.count === 1) await c.tx.answer.update({ where: { id }, data: { voteCount: { increment: 1 } } });
      } else {
        const r = await c.tx.vote.deleteMany({ where: { userId: user.id, targetType: 'answer', targetId: id } });
        if (r.count === 1) await c.tx.answer.update({ where: { id }, data: { voteCount: { decrement: 1 } } });
      }
      const fresh = await c.tx.answer.findUniqueOrThrow({ where: { id }, select: { voteCount: true } });
      return { voted: on, voteCount: fresh.voteCount };
    });
  }
}
