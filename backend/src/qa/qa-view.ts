import type { Answer, Comment, Prisma } from '@prisma/client';

/** 序列化层（api.md 4.5）：是否输出匿名提问的真实作者在这里统一决定，不靠前端藏字段。 */

const userSelect = { id: true, displayName: true, avatarUrl: true, role: true } as const;

export const questionInclude = {
  author: { select: userSelect },
  class: { select: { name: true } },
  course: { select: { name: true } },
  tags: { include: { tag: { select: { id: true, name: true, slug: true, deletedAt: true } } } },
} satisfies Prisma.QuestionInclude;
export type QuestionRow = Prisma.QuestionGetPayload<{ include: typeof questionInclude }>;

export const answerInclude = { author: { select: userSelect } } satisfies Prisma.AnswerInclude;
export type AnswerRow = Prisma.AnswerGetPayload<{ include: typeof answerInclude }>;

export const commentInclude = { author: { select: userSelect } } satisfies Prisma.CommentInclude;
export type CommentRow = Prisma.CommentGetPayload<{ include: typeof commentInclude }>;

export type CourseRoleView = 'owner' | 'teacher' | 'student';

export const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/** 问题对外 status：隐藏中（hidden_at 非空）统一输出 hidden，否则取 open / answered / closed */
export function questionStatus(q: { status: string; hiddenAt: Date | null }): 'open' | 'answered' | 'closed' | 'hidden' {
  return q.hiddenAt ? 'hidden' : (q.status as 'open' | 'answered' | 'closed');
}

export const MASKED_AUTHOR = {
  id: null, displayName: null, avatarUrl: null, role: 'student', isAnonymous: true,
} as const;

export interface QuestionViewOpts {
  viewerId: string | null;
  /** 本课在任老师（前台）或管理后台：可以看到匿名提问的真实作者 */
  revealAuthor: boolean;
  voted: boolean;
  withBody: boolean;
}

export function toQuestionView(q: QuestionRow, o: QuestionViewOpts, attachments: unknown[] = []) {
  const showAuthor = !q.isAnonymous || o.revealAuthor || (o.viewerId !== null && o.viewerId === q.authorId);
  const view: Record<string, unknown> = {
    id: q.id,
    courseId: q.courseId,
    courseName: q.course.name,
    classId: q.classId,
    className: q.class?.name ?? null,
    title: q.title,
    status: questionStatus(q),
    isAnonymous: q.isAnonymous,
    author: showAuthor
      ? {
          id: q.author.id, displayName: q.author.displayName, avatarUrl: q.author.avatarUrl,
          role: q.author.role, isAnonymous: q.isAnonymous,
        }
      : { ...MASKED_AUTHOR },
    tags: q.tags.filter((t) => !t.tag.deletedAt).map((t) => ({ id: t.tag.id, name: t.tag.name, slug: t.tag.slug })),
    acceptedAnswerId: q.acceptedAnswerId,
    hasAcceptedAnswer: q.acceptedAnswerId !== null,
    pinnedAt: iso(q.pinnedAt),
    editedAt: iso(q.editedAt),
    voteCount: q.voteCount,
    answerCount: q.answerCount,
    commentCount: q.commentCount,
    viewCount: q.viewCount,
    voted: o.voted,
    hiddenAt: iso(q.hiddenAt),
    deletedAt: iso(q.deletedAt),
    createdAt: q.createdAt.toISOString(),
    updatedAt: q.updatedAt.toISOString(),
  };
  if (o.withBody) {
    view.body = q.body;
    view.attachments = attachments;
  }
  return view;
}

export interface ContentViewCtx {
  viewerId: string | null;
  /** 本课在任老师或管理后台 */
  revealAuthor: boolean;
  /** 所属问题是匿名提问，且作者是提问者本人：其回答 / 追问也不能暴露身份 */
  question: { authorId: string; isAnonymous: boolean; acceptedAnswerId: string | null };
  courseRoleOf: (userId: string) => CourseRoleView;
}

function authorOf(
  u: { id: string; displayName: string; avatarUrl: string | null; role: string },
  ctx: ContentViewCtx,
) {
  const hideAsker =
    ctx.question.isAnonymous && u.id === ctx.question.authorId && !ctx.revealAuthor && u.id !== ctx.viewerId;
  if (hideAsker) return { ...MASKED_AUTHOR, courseRole: 'student' };
  return {
    id: u.id, displayName: u.displayName, avatarUrl: u.avatarUrl, role: u.role,
    courseRole: ctx.courseRoleOf(u.id),
    isAnonymous: false,
  };
}

export function toAnswerView(a: AnswerRow, ctx: ContentViewCtx, voted: boolean, attachments: unknown[] = []) {
  return {
    id: a.id,
    questionId: a.questionId,
    body: a.body,
    author: authorOf(a.author, ctx),
    isOfficial: a.isOfficial,
    isAccepted: ctx.question.acceptedAnswerId === a.id,
    voted,
    voteCount: a.voteCount,
    commentCount: a.commentCount,
    attachments,
    hiddenAt: iso(a.hiddenAt),
    deletedAt: iso(a.deletedAt),
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

export function toCommentView(c: CommentRow, ctx: ContentViewCtx, attachments: unknown[] = []) {
  return {
    id: c.id,
    questionId: c.questionId,
    answerId: c.answerId,
    parentId: c.parentId,
    body: c.body,
    author: authorOf(c.author, ctx),
    attachments,
    hiddenAt: iso(c.hiddenAt),
    deletedAt: iso(c.deletedAt),
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

/** 回答 / 评论「有效」= 未隐藏且未软删（计数口径，PRD v1.0.7 第 8、9 条） */
export const isValid = (x: { hiddenAt: Date | null; deletedAt: Date | null }) => !x.hiddenAt && !x.deletedAt;

export type { Answer, Comment };
