import { Injectable } from '@nestjs/common';
import type { Answer, Comment, Prisma, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Errors } from '../common/errors/app-exception';
import { Paged } from '../common/interceptors/response.interceptor';
import { scanMarkdownImages } from '../common/utils/markdown-images';
import { isUuid } from '../common/utils/misc';
import { AttachmentsService } from '../uploads/attachments.service';
import { CreateCommentDto, IncludeDeletedQuery, UpdateCommentDto } from './dto/qa.dto';
import { closedQuestionError } from './qa-choices';
import { QCtx, QaCore, contentVisible } from './qa-core';
import { adjustForCommentValidity } from './qa-counters';
import { QaNotifier } from './qa-notifier';
import { QaViews } from './qa-views.service';
import { commentInclude, isValid } from './qa-view';

export interface CmCtx extends QCtx {
  cm: Comment;
  /** 回答下的追问：所属回答（锁内最新状态）；直属追问为 null */
  parentAnswer: Answer | null;
}

export interface CmOpts {
  write: boolean;
  /** 允许操作已软删的追问（老师的 hide / unhide / restore / 重复删除幂等） */
  allowDeletedComment?: boolean;
  /** 允许所属回答已软删（老师管理动作）；编辑 / 新建不允许 */
  allowDeletedAnswer?: boolean;
  admin?: boolean;
}

export type CommentAction = 'hide' | 'unhide' | 'restore';

@Injectable()
export class CommentsService {
  constructor(
    private readonly core: QaCore,
    private readonly views: QaViews,
    private readonly prisma: PrismaService,
    private readonly notifier: QaNotifier,
    private readonly attachments: AttachmentsService,
  ) {}

  // ------------------------------------------------------------------ 事务封装

  async inCommentTx<T>(user: User, commentId: string, opts: CmOpts, fn: (c: CmCtx) => Promise<T>): Promise<T> {
    if (!isUuid(commentId)) throw Errors.notFound();
    const pre = await this.prisma.comment.findUnique({
      where: { id: commentId }, select: { questionId: true, answerId: true },
    });
    if (!pre) throw Errors.notFound();
    const questionId = pre.questionId
      ?? (await this.prisma.answer.findUnique({ where: { id: pre.answerId as string }, select: { questionId: true } }))?.questionId;
    if (!questionId) throw Errors.notFound();
    return this.core.inQuestionTx(
      user, questionId, { write: opts.write, admin: opts.admin, allowDeleted: opts.admin === true },
      async (c) => {
        const cm = await c.tx.comment.findUnique({ where: { id: commentId } });
        if (!cm) throw Errors.notFound();
        const parentAnswer = cm.answerId ? await c.tx.answer.findUnique({ where: { id: cm.answerId } }) : null;
        if (!opts.admin) {
          if (parentAnswer && !contentVisible(parentAnswer, c.isTeacher, user.id)) throw Errors.notFound();
          if (!contentVisible(cm, c.isTeacher, user.id)) throw Errors.notFound();
          if (opts.write && cm.deletedAt && !opts.allowDeletedComment) throw Errors.notFound();
          if (opts.write && parentAnswer?.deletedAt && !opts.allowDeletedAnswer) throw Errors.notFound();
        }
        return fn({ ...c, cm, parentAnswer });
      },
    );
  }

  private teacherOnly(c: QCtx) {
    if (!c.isTeacher) throw Errors.forbidden('只有本课老师可以进行该操作');
  }

  /** 追问隐藏 / 软删状态的唯一入口：只有「有效性」真的变化才增减计数（口径见 qa-counters.ts） */
  async applyState(c: QCtx, cm: Comment, parentAnswer: Answer | null, change: { hidden?: boolean; deleted?: boolean }) {
    const data: Prisma.CommentUpdateInput = {};
    const now = this.core.now();
    if (change.hidden === true && !cm.hiddenAt) data.hiddenAt = now;
    if (change.hidden === false && cm.hiddenAt) data.hiddenAt = null;
    if (change.deleted === true && !cm.deletedAt) data.deletedAt = now;
    if (change.deleted === false && cm.deletedAt) data.deletedAt = null;
    if (Object.keys(data).length === 0) return cm;
    const was = isValid(cm);
    const updated = await c.tx.comment.update({ where: { id: cm.id }, data });
    await adjustForCommentValidity(c.tx, cm, parentAnswer, was, isValid(updated));
    return updated;
  }

  // ------------------------------------------------------------------ 列表

  /** 问题下的直属追问（回答下的追问走 GET /answers/:id/comments） */
  async listForQuestion(user: User, questionId: string, q: IncludeDeletedQuery) {
    const { q: question, isTeacher } = await this.core.readQuestion(user, questionId);
    const includeDeleted = this.core.resolveIncludeDeleted(q.includeDeleted, isTeacher);
    return this.list(user, { questionId }, question, isTeacher, includeDeleted, q);
  }

  async listForAnswer(user: User, answerId: string, q: IncludeDeletedQuery) {
    if (!isUuid(answerId)) throw Errors.notFound();
    const a = await this.prisma.answer.findUnique({ where: { id: answerId } });
    if (!a) throw Errors.notFound();
    const { q: question, isTeacher } = await this.core.readQuestion(user, a.questionId);
    if (!contentVisible(a, isTeacher, user.id)) throw Errors.notFound();
    const includeDeleted = this.core.resolveIncludeDeleted(q.includeDeleted, isTeacher);
    return this.list(user, { answerId }, question, isTeacher, includeDeleted, q);
  }

  private async list(
    user: User,
    target: { questionId: string } | { answerId: string },
    question: { courseId: string; authorId: string; isAnonymous: boolean; acceptedAnswerId: string | null },
    isTeacher: boolean,
    includeDeleted: boolean,
    p: IncludeDeletedQuery,
  ) {
    const where: Prisma.CommentWhereInput = { ...target };
    if (!isTeacher) {
      where.deletedAt = null;
      where.OR = [{ hiddenAt: null }, { authorId: user.id }];
    } else if (!includeDeleted) {
      where.deletedAt = null;
    }
    const page = p.page ?? 1;
    const pageSize = p.pageSize ?? 20;
    const [rows, total] = await Promise.all([
      this.prisma.comment.findMany({
        where, include: commentInclude, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize, take: pageSize,
      }),
      this.prisma.comment.count({ where }),
    ]);
    const items = await this.views.commentViews(this.prisma, rows, question, { user, isTeacher });
    return new Paged(items, { page, pageSize, total });
  }

  // ------------------------------------------------------------------ 创建

  /** 在问题下（answerId 为空）或回答下追问。parentId 最多再一层，且必须是同一对象下可见、未软删的一级追问 */
  async create(user: User, target: { questionId: string } | { answerId: string }, dto: CreateCommentDto) {
    let questionId: string;
    if ('questionId' in target) {
      questionId = target.questionId;
    } else {
      if (!isUuid(target.answerId)) throw Errors.notFound();
      const a = await this.prisma.answer.findUnique({ where: { id: target.answerId }, select: { questionId: true } });
      if (!a) throw Errors.notFound();
      questionId = a.questionId;
    }
    const answerId = 'answerId' in target ? target.answerId : null;
    const st = { id: '', courseId: '' };
    const view = await this.core.inQuestionTx(user, questionId, { write: true }, async (c) => {
      let answer: Answer | null = null;
      if (answerId) {
        answer = await c.tx.answer.findUnique({ where: { id: answerId } });
        if (!answer || answer.questionId !== questionId || !contentVisible(answer, c.isTeacher, user.id)) throw Errors.notFound();
        if (answer.deletedAt) throw Errors.notFound();
      }
      c.assertActive(true);
      await this.core.rateLimitWrite(user.id);
      const imageIds = this.core.checkMarkdown(dto.body, 'body', true);
      if (c.q.status === 'closed') throw closedQuestionError();
      if (dto.parentId) {
        const p = await c.tx.comment.findUnique({ where: { id: dto.parentId } });
        const sameTarget = !!p && (answerId ? p.answerId === answerId : p.questionId === questionId);
        if (!p || !sameTarget || p.parentId || p.deletedAt || !contentVisible(p, c.isTeacher, user.id)) {
          throw Errors.validation([{ field: 'parentId', message: '被回复的追问不存在，或不是本条下的一级追问' }]);
        }
      }
      const cm = await c.tx.comment.create({
        data: {
          authorId: user.id, body: dto.body, parentId: dto.parentId ?? null,
          ...(answerId ? { answerId } : { questionId }),
        },
      });
      await this.attachments.bind(c.tx, {
        courseId: c.q.courseId, uploaderId: user.id, target: { type: 'comment', id: cm.id },
        markdownIds: imageIds, extraIds: dto.attachmentIds,
      });
      // 新追问自身有效：回答下的追问增加回答计数，回答有效时再增加问题计数；直属追问只增加问题计数
      if (answer) {
        await c.tx.answer.update({ where: { id: answer.id }, data: { commentCount: { increment: 1 } } });
        await c.tx.question.update({
          where: { id: questionId },
          data: { lastActivityAt: this.core.now(), ...(isValid(answer) ? { commentCount: { increment: 1 } } : {}) },
        });
      } else {
        await c.tx.question.update({
          where: { id: questionId }, data: { commentCount: { increment: 1 }, lastActivityAt: this.core.now() },
        });
      }
      st.id = cm.id;
      st.courseId = c.q.courseId;
      return this.views.commentView(c.tx, cm.id, { user, isTeacher: c.isTeacher });
    });
    await this.notifier.newComment({
      courseId: st.courseId, questionId, answerId, commentId: st.id, parentId: dto.parentId ?? null, actorId: user.id,
    });
    return view;
  }

  // ------------------------------------------------------------------ 编辑 / 删除 / 管理

  async update(user: User, id: string, dto: UpdateCommentDto) {
    return this.inCommentTx(user, id, { write: true }, async (c) => {
      if (c.cm.authorId !== user.id) throw Errors.forbidden('只有追问作者本人可以修改追问');
      c.assertActive();
      await this.core.rateLimitWrite(user.id);
      const imageIds = this.core.checkMarkdown(dto.body, 'body', true);
      if (dto.body !== c.cm.body) await c.tx.comment.update({ where: { id }, data: { body: dto.body } });
      await this.attachments.bind(c.tx, {
        courseId: c.q.courseId, uploaderId: user.id, target: { type: 'comment', id },
        markdownIds: imageIds, extraIds: dto.attachmentIds,
      });
      return this.views.commentView(c.tx, id, { user, isTeacher: c.isTeacher });
    });
  }

  /** 软删：作者本人或本课老师（一律软删）；学生删别人的追问 403 */
  async remove(user: User, id: string): Promise<void> {
    await this.inCommentTx(user, id, { write: true, allowDeletedComment: true, allowDeletedAnswer: true }, async (c) => {
      if (c.cm.authorId !== user.id && !c.isTeacher) throw Errors.forbidden('只能删除自己的追问');
      c.assertActive();
      await this.applyState(c, c.cm, c.parentAnswer, { deleted: true });
    });
  }

  async changeState(user: User, id: string, action: CommentAction) {
    return this.inCommentTx(user, id, { write: true, allowDeletedComment: true, allowDeletedAnswer: true }, async (c) => {
      this.teacherOnly(c);
      c.assertActive();
      await this.applyState(
        c, c.cm, c.parentAnswer,
        action === 'hide' ? { hidden: true } : action === 'unhide' ? { hidden: false } : { deleted: false },
      );
      return this.views.commentView(c.tx, id, { user, isTeacher: true });
    });
  }

  async adminRestore(admin: User, id: string) {
    return this.inCommentTx(admin, id, { write: true, allowDeletedComment: true, allowDeletedAnswer: true, admin: true }, async (c) => {
      c.assertActive();
      await this.applyState(c, c.cm, c.parentAnswer, { hidden: false, deleted: false });
      return this.views.commentView(c.tx, id, { user: admin, isTeacher: true });
    });
  }
}
