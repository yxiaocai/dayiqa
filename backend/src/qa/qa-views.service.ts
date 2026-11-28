import { Injectable } from '@nestjs/common';
import type { User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Errors } from '../common/errors/app-exception';
import { AttachmentsService } from '../uploads/attachments.service';
import { QaCore } from './qa-core';
import { Tx } from './qa-counters';
import {
  AnswerRow, CommentRow, QuestionRow, answerInclude, commentInclude, questionInclude,
  toAnswerView, toCommentView, toQuestionView,
} from './qa-view';

type Db = PrismaService | Tx;

export interface Viewer {
  user: User;
  /** 前台：本课在任老师；管理后台：true */
  isTeacher: boolean;
}

/** 把数据库行装配成对外视图（作者打码、voted、课内角色都在这里统一决定） */
@Injectable()
export class QaViews {
  constructor(
    private readonly core: QaCore,
    private readonly prisma: PrismaService,
    private readonly attachments: AttachmentsService,
  ) {}

  async votedSet(db: Db, userId: string, type: 'question' | 'answer', ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const rows = await db.vote.findMany({
      where: { userId, targetType: type, targetId: { in: ids } },
      select: { targetId: true },
    });
    return new Set(rows.map((r) => r.targetId));
  }

  /** 单个问题详情（带正文） */
  async questionDetail(db: Db, questionId: string, viewer: Viewer) {
    const row = await db.question.findUnique({ where: { id: questionId }, include: questionInclude });
    if (!row) throw Errors.notFound();
    const voted = await this.votedSet(db, viewer.user.id, 'question', [questionId]);
    const atts = await this.attachments.forTargets(db, [{ type: 'question', id: questionId }]);
    return toQuestionView(row, {
      viewerId: viewer.user.id, revealAuthor: viewer.isTeacher, voted: voted.has(questionId), withBody: true,
    }, atts.get(`question:${questionId}`) ?? []);
  }

  /** 问题列表项（不带正文）；teacherCourses 为调用者在其中任教的课程集合 */
  async questionItems(
    rows: QuestionRow[], viewer: { user: User; teacherCourses: Set<string>; admin?: boolean }, withBody = false,
  ) {
    const voted = await this.votedSet(this.prisma, viewer.user.id, 'question', rows.map((r) => r.id));
    const atts = withBody
      ? await this.attachments.forTargets(this.prisma, rows.map((r) => ({ type: 'question' as const, id: r.id })))
      : new Map<string, unknown[]>();
    return rows.map((r) =>
      toQuestionView(r, {
        viewerId: viewer.user.id,
        revealAuthor: viewer.admin === true || viewer.teacherCourses.has(r.courseId),
        voted: voted.has(r.id),
        withBody,
      }, atts.get(`question:${r.id}`) ?? []),
    );
  }

  async answerViews(
    db: Db,
    rows: AnswerRow[],
    q: { courseId: string; authorId: string; isAnonymous: boolean; acceptedAnswerId: string | null; course?: { ownerId: string } },
    viewer: Viewer,
  ) {
    const ownerId = q.course?.ownerId ?? (await this.prisma.course.findUniqueOrThrow({ where: { id: q.courseId }, select: { ownerId: true } })).ownerId;
    const roleOf = await this.core.roleResolver(q.courseId, ownerId, rows.map((r) => r.authorId));
    const voted = await this.votedSet(db, viewer.user.id, 'answer', rows.map((r) => r.id));
    const atts = await this.attachments.forTargets(db, rows.map((r) => ({ type: 'answer' as const, id: r.id })));
    return rows.map((a) =>
      toAnswerView(
        a,
        {
          viewerId: viewer.user.id, revealAuthor: viewer.isTeacher,
          question: { authorId: q.authorId, isAnonymous: q.isAnonymous, acceptedAnswerId: q.acceptedAnswerId },
          courseRoleOf: roleOf,
        },
        voted.has(a.id),
        atts.get(`answer:${a.id}`) ?? [],
      ),
    );
  }

  async answerView(db: Db, answerId: string, viewer: Viewer) {
    const a = await db.answer.findUnique({ where: { id: answerId }, include: answerInclude });
    if (!a) throw Errors.notFound();
    const q = await db.question.findUniqueOrThrow({
      where: { id: a.questionId },
      select: { courseId: true, authorId: true, isAnonymous: true, acceptedAnswerId: true, course: { select: { ownerId: true } } },
    });
    return (await this.answerViews(db, [a], q, viewer))[0];
  }

  async commentViews(
    db: Db,
    rows: CommentRow[],
    q: { courseId: string; authorId: string; isAnonymous: boolean; acceptedAnswerId: string | null },
    viewer: Viewer,
  ) {
    const owner = await this.prisma.course.findUniqueOrThrow({ where: { id: q.courseId }, select: { ownerId: true } });
    const roleOf = await this.core.roleResolver(q.courseId, owner.ownerId, rows.map((r) => r.authorId));
    const atts = await this.attachments.forTargets(db, rows.map((r) => ({ type: 'comment' as const, id: r.id })));
    return rows.map((c) =>
      toCommentView(c, {
        viewerId: viewer.user.id, revealAuthor: viewer.isTeacher,
        question: { authorId: q.authorId, isAnonymous: q.isAnonymous, acceptedAnswerId: q.acceptedAnswerId },
        courseRoleOf: roleOf,
      }, atts.get(`comment:${c.id}`) ?? []),
    );
  }

  async commentView(db: Db, commentId: string, viewer: Viewer) {
    const c = await db.comment.findUnique({ where: { id: commentId }, include: commentInclude });
    if (!c) throw Errors.notFound();
    const qid = c.questionId ?? (await db.answer.findUniqueOrThrow({ where: { id: c.answerId as string }, select: { questionId: true } })).questionId;
    const q = await db.question.findUniqueOrThrow({
      where: { id: qid }, select: { courseId: true, authorId: true, isAnonymous: true, acceptedAnswerId: true },
    });
    return (await this.commentViews(db, [c], q, viewer))[0];
  }
}
