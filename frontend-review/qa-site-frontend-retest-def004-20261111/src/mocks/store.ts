/**
 * 进程内可变 mock 仓库。刷新页面会回到 data.ts 的初始快照。
 * 之后接真实后端时，删除对本模块的引用即可。
 */
import type {
  Attachment,
  ClassGroup,
  Comment,
  Course,
  CourseRole,
  Question,
  Tag,
  User,
} from "@/lib/types";
import { collectAttachmentIds } from "@/lib/attachment-urls";
import {
  answers as seedAnswers,
  classes as seedClasses,
  comments as seedComments,
  courses as seedCourses,
  memberships as seedMemberships,
  notificationRecipients as seedRecipients,
  notifications as seedNotifications,
  questions as seedQuestions,
  tags as seedTags,
  users as seedUsers,
} from "@/mocks/data";

function clone<T>(value: T): T {
  return structuredClone(value);
}

export const db = {
  users: clone(seedUsers),
  courses: clone(seedCourses),
  memberships: clone(seedMemberships),
  classes: clone(seedClasses),
  tags: clone(seedTags),
  questions: clone(seedQuestions),
  answers: clone(seedAnswers),
  comments: clone(seedComments),
  notifications: clone(seedNotifications),
  recipients: { ...seedRecipients } as Record<string, string>,
  votes: {
    questions: {} as Record<string, Set<string>>,
    answers: {} as Record<string, Set<string>>,
  },
  attachments: [] as MockAttachment[],
  /** refresh token -> userId（配合 sessionStorage 模拟 Cookie） */
  refreshTokens: {} as Record<string, string>,
  blobs: {} as Record<string, File>,
};

export interface MockAttachment {
  id: string;
  uploaderId: string;
  filename: string;
  contentType: string;
  size: number;
  status: "pending" | "ready" | "attached" | "aborted";
  objectUrl?: string;
  expiresAt?: string;
  targetType?: string;
  targetId?: string;
}

export function getUser(id: string): User | undefined {
  return db.users.find((u) => u.id === id);
}

export function getCourse(id: string): Course | undefined {
  return db.courses.find((c) => c.id === id);
}

export function getQuestion(id: string): Question | undefined {
  return db.questions.find((q) => q.id === id);
}

export function memberRole(userId: string, courseId: string): CourseRole | undefined {
  return courseMyRole(userId, courseId) ?? undefined;
}

export function courseMyRole(userId: string, courseId: string): CourseRole | null {
  const course = getCourse(courseId);
  const m = db.memberships.find((x) => x.userId === userId && x.courseId === courseId && !x.removalKind);
  if (!m && !(course && course.ownerId === userId)) return null;
  if (course?.ownerId === userId) return "owner";
  return m?.role === "teacher" ? "teacher" : "student";
}

/**
 * 计数口径（规则 v1.0.7 第 8 条、api.md 第 7.2 节）：answerCount / commentCount 只统计「未隐藏且未软删」的内容，
 * 所有查看者看到的数字相同。隐藏与软删是两个独立状态，两者都解除才重新计入；重复操作不会重复计数。
 *
 * 这是 Mock 的服务端行为：所有变更（建回答/追问、hide、unhide、restore、后台恢复）与读取前都调用这一个 helper，
 * 由库内状态推导计数，不做增减，因此天然幂等且不会出现负数。前端组件只展示服务端返回值，不自行重算。
 */
export function isCountable(x: { hiddenAt?: string | null; deletedAt?: string | null; deleted?: boolean }): boolean {
  return !x.hiddenAt && !x.deletedAt && !x.deleted;
}

export function syncCounts(questionId?: string): void {
  const targets = questionId ? db.questions.filter((q) => q.id === questionId) : db.questions;
  for (const q of targets) {
    const answers = db.answers.filter((a) => a.questionId === q.id);
    // 回答自身的 commentCount：只统计它下面未隐藏且未软删的追问（与回答本身是否被隐藏无关）
    for (const a of answers) {
      a.commentCount = db.comments.filter((c) => c.answerId === a.id && isCountable(c)).length;
    }
    q.answerCount = answers.filter(isCountable).length;
    // 问题的 commentCount：问题下的追问 + 其回答下的追问；追问自身与所属回答都须未隐藏且未软删
    const direct = db.comments.filter((c) => !c.answerId && c.questionId === q.id && isCountable(c)).length;
    const underAnswers = answers.filter(isCountable).reduce((n, a) => n + a.commentCount, 0);
    q.commentCount = direct + underAnswers;
  }
}

export function courseHeadcount(courseId: string): { studentCount: number; memberCount: number } {
  const rows = db.memberships.filter((m) => m.courseId === courseId && !m.removalKind);
  const studentCount = rows.filter((m) => m.role === "student").length;
  return { studentCount, memberCount: rows.length };
}

export function courseTeachers(courseId: string, ownerId?: string) {
  const owner = ownerId ?? getCourse(courseId)?.ownerId;
  return db.memberships
    .filter((m) => m.courseId === courseId && !m.removalKind && m.role === "teacher" && m.userId !== owner)
    .map((m) => {
      const u = getUser(m.userId);
      return { id: m.userId, displayName: u?.displayName ?? m.userId, email: u?.email ?? null };
    });
}

export function decorateCourse(
  c: Course,
  opts?: { includeTeachers?: boolean; role?: Course["myRole"] },
): Course {
  const counts = courseHeadcount(c.id);
  return {
    ...c,
    ...counts,
    ...(opts?.role ? { myRole: opts.role } : {}),
    ...(opts?.includeTeachers ? { teachers: courseTeachers(c.id, c.ownerId) } : {}),
  };
}

export function coursesForUser(user: User): Course[] {
  // 前台不因全局管理员身份列出全部课程（规则 13）
  return db.courses
    .filter((c) => !c.deletedAt && courseMyRole(user.id, c.id))
    .map((c) => {
      const role = courseMyRole(user.id, c.id)!;
      const teaching = role === "owner" || role === "teacher";
      return decorateCourse({
        ...c,
        myRole: role,
        joinCode: teaching ? c.joinCode : undefined,
        joinCodeExpiresAt: teaching ? c.joinCodeExpiresAt : undefined,
      });
    });
}

export function classesForCourse(courseId: string): ClassGroup[] {
  return db.classes.filter((c) => c.courseId === courseId);
}

export function tagsForCourse(courseId: string): Tag[] {
  const tagIds = new Set(
    db.questions.filter((q) => q.courseId === courseId).flatMap((q) => q.tags.map((t) => t.id)),
  );
  return db.tags.filter((t) => tagIds.has(t.id) || t.slug);
}

export function nextId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function nestComments(list: Comment[]): Comment[] {
  const top = list.filter((c) => !c.parentId).map((c) => ({ ...c, replies: [] as Comment[] }));
  const byId = new Map(top.map((c) => [c.id, c]));
  for (const c of list) {
    if (c.parentId) {
      const parent = byId.get(c.parentId);
      if (parent) parent.replies = [...(parent.replies ?? []), c];
    }
  }
  return top;
}

/** 任教课程（负责人或共同授课老师） */
export function taughtCourseIds(user: User): Set<string> {
  return new Set(db.courses.filter((c) => {
    const r = courseMyRole(user.id, c.id);
    return r === "owner" || r === "teacher";
  }).map((c) => c.id));
}

/** 前台老师工作台范围：仅任教课程。未任教管理员不得借此看全站。 */
export function teacherScopeCourseIds(user: User): Set<string> {
  return taughtCourseIds(user);
}

export function isCourseTeacher(userId: string, courseId: string): boolean {
  const r = courseMyRole(userId, courseId);
  return r === "owner" || r === "teacher";
}

export function signedAttachment(att: MockAttachment): Attachment | null {
  if ((att.status !== "attached" && att.status !== "ready") || !att.objectUrl) return null;
  return {
    id: att.id,
    filename: att.filename,
    contentType: att.contentType,
    size: att.size,
    url: att.objectUrl,
    urlExpiresAt: att.expiresAt,
  };
}

export function attachmentsFromMarkdown(markdown: string | undefined): Attachment[] {
  if (!markdown) return [];
  const ids = collectAttachmentIds(markdown);
  return ids
    .map((id) => db.attachments.find((a) => a.id === id))
    .flatMap((a) => {
      const signed = a ? signedAttachment(a) : null;
      return signed ? [signed] : [];
    });
}
