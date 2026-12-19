import type {
  Answer,
  ApiSuccess,
  AuthSession,
  ClassGroup,
  Comment,
  Course,
  Notification,
  Question,
  QuestionListParams,
  Attachment,
  TemporaryPasswordResult,
  UploadPresign,
  User,
  UserSummary,
} from "@/lib/types";
import { UNASSIGNED_CLASS_ID } from "@/lib/types";
import type { AdminStats, CourseMember, InviteCode } from "@/lib/types";
import { collectReferencedAttachmentIds, hasExternalImages, hasRichContent, isAllowedCourseStatusTransition, isTeachingRole } from "@/lib/utils";
import { mockPasswords, users as seedUsers } from "@/mocks/data";
import { clearMockRefreshCookie, getMockRefreshCookie, setMockRefreshCookie } from "@/mocks/refresh-cookie";
import {
  issueMockAccess,
  isMockRefreshRevoked,
  revokeAllMockRefreshForUser,
  revokeMockAccessForUser,
  revokeMockRefresh,
} from "@/mocks/tokens";
import {
  attachmentsFromMarkdown,
  coursesForUser,
  db,
  decorateCourse,
  getCourse,
  getQuestion,
  getUser,
  memberRole,
  nestComments,
  nextId,
  signedAttachment,
  isCourseTeacher,
  courseMyRole,
  syncCounts,
  isCountable,
  taughtCourseIds,
} from "@/mocks/store";
import { COURSE_DESCRIPTION_MAX, COURSE_NAME_MAX, COURSE_NAME_MIN, COURSE_TERM_MAX } from "@/lib/utils";

export class MockApiError extends Error {
  status: number;
  code: string;
  details: { field: string; message: string }[] | null;
  retryAfter: number | null;

  constructor(
    status: number,
    code: string,
    message: string,
    details: { field: string; message: string }[] | null = null,
    retryAfter: number | null = null,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfter = retryAfter;
  }
}

function ok<T>(data: T, meta?: ApiSuccess<T>["meta"]): ApiSuccess<T> {
  return meta ? { success: true, data, meta } : { success: true, data };
}

function paginate<T>(items: T[], page = 1, pageSize = 20) {
  const start = (page - 1) * pageSize;
  return {
    slice: items.slice(start, start + pageSize),
    meta: { page, pageSize, total: items.length },
  };
}

function toSummary(user: User, isAnonymous = false): UserSummary {
  if (isAnonymous) {
    return { id: null, displayName: null, avatarUrl: null, role: "student", isAnonymous: true };
  }
  return {
    id: user.id,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    role: user.role,
    isAnonymous: false,
  };
}

function visibleAuthor(question: Question, viewer: User | null): Question {
  if (!question.isAnonymous) return question;
  const canSee =
    !!viewer &&
    (viewer.id === question.author?.id || isCourseTeacher(viewer.id, question.courseId));
  if (canSee) return question;
  // 学生可达接口不返回作者标识（规则 10）
  return {
    ...question,
    author: { id: null, displayName: null, avatarUrl: null, role: "student", isAnonymous: true },
  };
}

function applyVoteFlags(question: Question, userId?: string): Question {
  const voted = !!(userId && db.votes.questions[question.id]?.has(userId));
  return { ...question, voted };
}

/** 已被旋转的 refresh：10 秒内再提交返回 409 REFRESH_SUPERSEDED，超过则按复用吊销全部会话。 */
const recentlyRotatedRefresh: Record<string, { userId: string; at: number }> = {};
const SUPERSEDE_GRACE_MS = 10_000;

const registerFailAt: number[] = [];
const passwordFailAt: Record<string, number[]> = {};

function issueSession(user: User, opts: { revokeOtherAccess?: boolean } = {}): AuthSession {
  const previous = getMockRefreshCookie();
  if (previous && db.refreshTokens[previous]) {
    recentlyRotatedRefresh[previous] = { userId: user.id, at: Date.now() };
    delete db.refreshTokens[previous];
    revokeMockRefresh(previous);
  }
  const refreshToken = `mock-refresh.${user.id}.${Math.random().toString(36).slice(2, 10)}`;
  if (opts.revokeOtherAccess) {
    for (const [token, uid] of Object.entries(db.refreshTokens)) {
      if (uid === user.id && token !== refreshToken) {
        delete db.refreshTokens[token];
        revokeMockRefresh(token);
      }
    }
    revokeMockAccessForUser(user.id);
  }
  db.refreshTokens[refreshToken] = user.id;
  setMockRefreshCookie(refreshToken);
  const accessToken = issueMockAccess(user.id);
  return {
    user,
    accessToken,
    expiresIn: 900,
  };
}

function userIdFromRefreshToken(token: string | null): string | null {
  if (!token) return null;
  if (isMockRefreshRevoked(token)) return null;
  if (db.refreshTokens[token]) return db.refreshTokens[token];
  const parts = token.split(".");
  if (parts[0] === "mock-refresh" && parts[1]) return parts[1];
  return null;
}

function pruneWindow(times: number[], windowMs: number) {
  const now = Date.now();
  return times.filter((t) => now - t < windowMs);
}

function applyClassFilter<T extends { classId?: string | null }>(items: T[], classId?: string): T[] {
  if (!classId || classId.toLowerCase() === "all") return items;
  const key = classId.toLowerCase();
  if (key === "none" || key === "unassigned" || classId === UNASSIGNED_CLASS_ID) {
    return items.filter((q) => !q.classId);
  }
  return items.filter((q) => q.classId === classId);
}

export const INVITE_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateInviteCode(length = 10): string {
  return Array.from({ length }, () => INVITE_CODE_ALPHABET[Math.floor(Math.random() * INVITE_CODE_ALPHABET.length)]).join("");
}

export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidInviteCodeFormat(code: string): boolean {
  const c = normalizeInviteCode(code);
  return c.length >= 10 && [...c].every((ch) => INVITE_CODE_ALPHABET.includes(ch));
}

function assertNoExternalImages(markdown: string) {
  if (hasExternalImages(markdown)) {
    throw new MockApiError(
      400,
      "EXTERNAL_IMAGE_NOT_ALLOWED",
      "不可使用外链图片，请先上传后再用 attachment:// 引用",
    );
  }
}

function assertAttachmentsValid(markdown: string) {
  for (const id of collectReferencedAttachmentIds(markdown)) {
    const att = db.attachments.find((a) => a.id === id);
    if (!att || !signedAttachment(att)) {
      throw new MockApiError(400, "ATTACHMENT_INVALID", "附件无效，请重新上传");
    }
  }
}

function assertMarkdownContent(markdown: string) {
  assertNoExternalImages(markdown);
  assertAttachmentsValid(markdown);
}


function assertCourseNotArchived(courseId: string) {
  const course = getCourse(courseId);
  if (course?.deletedAt) {
    throw new MockApiError(404, "NOT_FOUND", "课程不存在");
  }
  if (course?.status === "archived") {
    throw new MockApiError(409, "INVALID_STATE", "课程已归档，只读");
  }
}

/** 草稿课程不可新建提问/回答/追问（规则第 15 条第 3 款）；已归档仍走 assertCourseNotArchived */
function assertCourseAllowsNewContent(courseId: string) {
  assertCourseNotArchived(courseId);
  const course = getCourse(courseId);
  if (course?.status === "draft") {
    throw new MockApiError(409, "INVALID_STATE", "课程未发布，暂不能提问/回答");
  }
}

/** 已关闭的问题不可新建回答或追问（规则第 15 条第 4 款）；采纳不受此限 */
function assertQuestionAllowsNewContent(q: Question) {
  if (q.status === "closed") {
    throw new MockApiError(409, "INVALID_STATE", "问题已关闭，不能回答或追问");
  }
}

/** 规则第 15 条第 8 款 / api.md §5.2：状态迁移与归档后只放行单独的 status: active */
function assertCourseStatusUpdate(
  course: Course,
  input: { name?: string; description?: string | null; term?: string | null; status?: Course["status"] },
) {
  const hasOther = input.name !== undefined || input.description !== undefined || input.term !== undefined;
  if (input.status !== undefined && !["draft", "active", "archived"].includes(input.status)) {
    throw new MockApiError(400, "VALIDATION_ERROR", "状态须为 draft、active 或 archived");
  }
  if (course.status === "archived") {
    const onlyUnarchive = input.status === "active" && !hasOther;
    if (!onlyUnarchive) {
      throw new MockApiError(409, "INVALID_STATE", "课程已归档，只读");
    }
    return;
  }
  if (input.status !== undefined && input.status !== course.status && !isAllowedCourseStatusTransition(course.status, input.status)) {
    throw new MockApiError(409, "INVALID_STATE", "课程状态不能这样变更");
  }
}


/**
 * 问题可见性与可操作性（规则 v1.0.7 第 9 条第 5 点、第 10 条）：
 * - 已隐藏：只有作者与本课老师能看到、能操作；其他学生一律 404。
 * - 已软删：本课老师可读（详情带 deletedAt，供恢复）；前台所有写操作一律 404，唯一例外是老师恢复（mode="restore"）。
 */
function assertQuestionAccess(user: User | null, q: Question, mode: "read" | "write" | "restore" = "read") {
  const notFound = () => new MockApiError(404, "NOT_FOUND", "问题不存在");
  const teaching = !!user && isCourseTeacher(user.id, q.courseId);
  const author = !!user && q.author?.id === user.id;
  if (mode !== "restore" && q.deletedAt && !(mode === "read" && teaching)) throw notFound();
  if (q.status === "hidden" && !author && !teaching) throw notFound();
}

/** includeDeleted=true 仅本课老师可用：未登录 401，非成员 404，本课学生 403（规则 v1.0.7 第 10 条，与 includeRemoved 一致） */
function assertIncludeDeletedAllowed(user: User | null, courseId: string) {
  if (!user) throw new MockApiError(401, "UNAUTHORIZED", "请先登录");
  const role = courseMyRole(user.id, courseId);
  if (!role) throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
  if (role === "student") throw new MockApiError(403, "FORBIDDEN", "无权查看已删除内容");
}

/** 本课负责人或共同授课老师：非成员 404，本课学生 403 */
function assertCourseTeacherAccess(user: User, courseId: string) {
  const role = courseMyRole(user.id, courseId);
  if (!role) throw new MockApiError(404, "NOT_FOUND", "内容不存在");
  if (role === "student") throw new MockApiError(403, "FORBIDDEN", "无权执行该操作");
}

/** Mock 内部记录：隐藏前的问题状态，取消隐藏时还原（避免把 answered/closed 一律打回 open） */
const statusBeforeHide = new Map<string, Question["status"]>();
function setQuestionHidden(q: Question, hidden: boolean) {
  if (hidden && q.status !== "hidden") {
    statusBeforeHide.set(q.id, q.status);
    q.status = "hidden";
  } else if (!hidden && q.status === "hidden") {
    q.status = statusBeforeHide.get(q.id) ?? (q.hasAcceptedAnswer ? "answered" : "open");
    statusBeforeHide.delete(q.id);
  }
}

function assertCourseFieldLengths(input: { name?: string; description?: string | null; term?: string | null }) {
  const details: { field: string; message: string }[] = [];
  if (input.name !== undefined) {
    const n = [...input.name.trim()].length;
    if (n < COURSE_NAME_MIN || n > COURSE_NAME_MAX) {
      details.push({ field: "name", message: `课程名称须为 ${COURSE_NAME_MIN}–${COURSE_NAME_MAX} 字` });
    }
  }
  if (input.description !== undefined && input.description != null) {
    if ([...input.description].length > COURSE_DESCRIPTION_MAX) {
      details.push({ field: "description", message: `简介最多 ${COURSE_DESCRIPTION_MAX} 字` });
    }
  }
  if (input.term !== undefined && input.term != null) {
    if ([...String(input.term).trim()].length > COURSE_TERM_MAX) {
      details.push({ field: "term", message: `学期最多 ${COURSE_TERM_MAX} 字` });
    }
  }
  if (details.length) {
    throw new MockApiError(400, "VALIDATION_ERROR", details[0].message, details);
  }
}

const JOIN_FAIL_WINDOW_MS = 15 * 60 * 1000;
const JOIN_FAIL_MAX = 5;
const joinFailLog = new Map<string, number[]>();

function assertJoinRateLimit(userId: string) {
  const now = Date.now();
  const recent = (joinFailLog.get(userId) ?? []).filter((ts) => now - ts < JOIN_FAIL_WINDOW_MS);
  joinFailLog.set(userId, recent);
  if (recent.length >= JOIN_FAIL_MAX) {
    const retryAfter = Math.max(1, Math.ceil((recent[0] + JOIN_FAIL_WINDOW_MS - now) / 1000));
    throw new MockApiError(429, "RATE_LIMITED", "尝试次数过多，请稍后再试", null, retryAfter);
  }
}

function recordJoinFail(userId: string) {
  const now = Date.now();
  const recent = (joinFailLog.get(userId) ?? []).filter((ts) => now - ts < JOIN_FAIL_WINDOW_MS);
  recent.push(now);
  joinFailLog.set(userId, recent);
}

function throwInviteCodeInvalid(userId: string): never {
  recordJoinFail(userId);
  throw new MockApiError(400, "INVITE_CODE_INVALID", "邀请码无效或已过期");
}

function temporaryPassword() {
  return `Tt${Math.random().toString(36).slice(2, 10)}1a`;
}

export const mockAuth = {
  login(email: string, password: string): ApiSuccess<AuthSession> {
    const user = db.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (!user || mockPasswords[user.email] !== password) {
      throw new MockApiError(401, "INVALID_CREDENTIALS", "账号或密码错误");
    }
    return ok(issueSession(user, { revokeOtherAccess: true }));
  },

  loginAs(userId: string): ApiSuccess<AuthSession> {
    const user = getUser(userId);
    if (!user) throw new MockApiError(404, "NOT_FOUND", "用户不存在");
    return ok(issueSession(user, { revokeOtherAccess: true }));
  },

  register(email: string, password: string, displayName: string): ApiSuccess<AuthSession> {
    const fails = pruneWindow(registerFailAt, 60 * 60 * 1000);
    registerFailAt.length = 0;
    registerFailAt.push(...fails);
    if (fails.length >= 20) {
      throw new MockApiError(429, "RATE_LIMITED", "注册尝试过于频繁，请稍后再试", null, 3600);
    }
    const fail = () => {
      registerFailAt.push(Date.now());
    };
    if (db.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
      fail();
      throw new MockApiError(409, "EMAIL_TAKEN", "该邮箱已被注册");
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      fail();
      throw new MockApiError(400, "VALIDATION_ERROR", "密码至少 8 位，且须同时包含字母和数字", [
        { field: "password", message: "密码至少 8 位，且须同时包含字母和数字" },
      ]);
    }
    const user: User = {
      id: nextId("u"),
      email,
      displayName,
      avatarUrl: null,
      role: "student",
      bio: null,
      mustChangePassword: false,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    mockPasswords[email] = password;
    return ok(issueSession(user, { revokeOtherAccess: true }));
  },

  refresh(): ApiSuccess<AuthSession> {
    const token = getMockRefreshCookie();
    if (token && recentlyRotatedRefresh[token]) {
      const rec = recentlyRotatedRefresh[token];
      if (Date.now() - rec.at <= SUPERSEDE_GRACE_MS) {
        throw new MockApiError(409, "REFRESH_SUPERSEDED", "并发刷新已由其他请求完成，请稍后重试");
      }
      revokeMockAccessForUser(rec.userId);
      revokeAllMockRefreshForUser(rec.userId, db.refreshTokens);
      for (const [tok, uid] of Object.entries(db.refreshTokens)) {
        if (uid === rec.userId) delete db.refreshTokens[tok];
      }
      clearMockRefreshCookie();
      throw new MockApiError(401, "INVALID_REFRESH_TOKEN", "登录已过期，请重新登录");
    }
    const userId = userIdFromRefreshToken(token);
    const user = userId ? getUser(userId) : undefined;
    if (!user) {
      clearMockRefreshCookie();
      throw new MockApiError(401, "INVALID_REFRESH_TOKEN", "登录已过期，请重新登录");
    }
    if (user.mustChangePassword) {
      throw new MockApiError(403, "PASSWORD_CHANGE_REQUIRED", "请先修改密码后再继续使用");
    }
    return ok(issueSession(user));
  },

  logout() {
    const token = getMockRefreshCookie();
    if (token) {
      const uid = db.refreshTokens[token] ?? userIdFromRefreshToken(token);
      delete db.refreshTokens[token];
      revokeMockRefresh(token);
      if (uid) revokeMockAccessForUser(uid);
    }
    clearMockRefreshCookie();
    return ok(null);
  },

  demoAccounts() {
    return seedUsers.map((u) => ({
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      role: u.role,
    }));
  },
};

export const mockUsers = {
  me(user: User) {
    return ok(user);
  },
  updateMe(user: User, patch: Partial<Pick<User, "displayName" | "bio" | "avatarUrl">>) {
    const target = getUser(user.id);
    if (!target) throw new MockApiError(404, "NOT_FOUND", "用户不存在");
    if (patch.displayName !== undefined) target.displayName = patch.displayName;
    if (patch.bio !== undefined) target.bio = patch.bio;
    if (patch.avatarUrl !== undefined) target.avatarUrl = patch.avatarUrl;
    return ok({ ...target });
  },
};

export const mockCourses = {
  list(user: User) {
    return ok(coursesForUser(user));
  },
  detail(user: User, id: string) {
    const course = getCourse(id);
    if (!course || course.deletedAt) throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    const role = courseMyRole(user.id, id);
    if (!role) throw new MockApiError(403, "FORBIDDEN", "无权访问该课程");
    return ok(decorateCourse({
      ...course,
      myRole: role,
      joinCode: isTeachingRole(role) ? course.joinCode : undefined,
      joinCodeExpiresAt: isTeachingRole(role) ? course.joinCodeExpiresAt : undefined,
    }));
  },
  classes(courseId: string) {
    return ok(db.classes.filter((c) => c.courseId === courseId));
  },
  tags(courseId: string) {
    const used = new Set(
      db.questions.filter((q) => q.courseId === courseId).flatMap((q) => q.tags.map((t) => t.id)),
    );
    // 课程标签：已被该课问题使用的，以及预置的同课相关标签。
    const byCourseHint: Record<string, string[]> = {
      "c-ds": ["tag-tree", "tag-rbtree", "tag-sort"],
      "c-os": ["tag-process", "tag-memory"],
      "c-math": ["tag-series"],
    };
    const allowed = new Set([...(byCourseHint[courseId] ?? []), ...used]);
    return ok(db.tags.filter((t) => allowed.has(t.id)));
  },
  create(user: User, input: { name: string; description?: string; term?: string }) {
    if (user.role === "admin") {
      throw new MockApiError(403, "ADMIN_CANNOT_BE_COURSE_TEACHER", "管理员不能成为课内老师");
    }
    if (user.role !== "teacher") {
      throw new MockApiError(403, "FORBIDDEN", "只有老师可以创建课程");
    }
    assertCourseFieldLengths({ name: input.name, description: input.description ?? null, term: input.term ?? null });
    if (input.description) assertMarkdownContent(input.description);
    const course: Course = {
      id: nextId("c"),
      name: input.name.trim(),
      description: input.description?.trim() ? input.description : null,
      term: input.term?.trim() ? input.term.trim() : null,
      status: "draft",
      joinCode: generateInviteCode(10),
      joinCodeExpiresAt: new Date(Date.now() + 7 * 864e5).toISOString(),
      myRole: "owner",
      ownerId: user.id,
      studentCount: 0,
      memberCount: 1,
      questionCount: 0,
      createdById: user.id,
      createdAt: new Date().toISOString(),
    };
    db.courses.push(course);
    db.memberships.push({ userId: user.id, courseId: course.id, role: "teacher" });
    return ok(decorateCourse(course, { role: "owner" }));
  },
  update(user: User, courseId: string, input: { name?: string; description?: string | null; term?: string | null; status?: Course["status"] }) {
    const course = getCourse(courseId);
    if (!course || course.deletedAt) throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    const role = courseMyRole(user.id, courseId);
    if (!role) throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    if (role !== "owner") throw new MockApiError(403, "FORBIDDEN", "仅课程负责人可修改课程");
    assertCourseStatusUpdate(course, input);
    assertCourseFieldLengths(input);
    if (input.name !== undefined) course.name = input.name.trim();
    if (input.description !== undefined) {
      const description = input.description ?? "";
      assertMarkdownContent(description);
      course.description = description.trim() ? description : null;
    }
    if (input.term !== undefined) {
      const term = (input.term ?? "").trim();
      course.term = term || null;
    }
    if (input.status !== undefined) course.status = input.status;
    return ok(decorateCourse(course, { role: "owner" }));
  },
  remove(user: User, courseId: string) {
    const course = getCourse(courseId);
    if (!course || course.deletedAt) throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    const role = courseMyRole(user.id, courseId);
    if (!role) throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    if (role !== "owner") throw new MockApiError(403, "FORBIDDEN", "仅课程负责人可删除课程");
    course.deletedAt = new Date().toISOString();
    course.joinCode = undefined;
    course.joinCodeExpiresAt = undefined;
    return ok(null);
  },
  createClass(user: User, courseId: string, name: string): ApiSuccess<ClassGroup> {
    assertCourseNotArchived(courseId);
    if (!isCourseTeacher(user.id, courseId)) throw new MockApiError(403, "FORBIDDEN", "无权管理班级");
    const trimmed = name.trim();
    if (!trimmed || [...trimmed].length > 40) {
      throw new MockApiError(400, "VALIDATION_ERROR", "班级名为 1–40 字");
    }
    const group: ClassGroup = { id: nextId("cls"), courseId, name: trimmed };
    db.classes.push(group);
    return ok(group);
  },
  updateClass(user: User, classId: string, name: string): ApiSuccess<ClassGroup> {
    const group = db.classes.find((c) => c.id === classId);
    if (!group) throw new MockApiError(404, "NOT_FOUND", "班级不存在");
    assertCourseNotArchived(group.courseId);
    if (!isCourseTeacher(user.id, group.courseId)) throw new MockApiError(403, "FORBIDDEN", "无权管理班级");
    const trimmed = name.trim();
    if (!trimmed || [...trimmed].length > 40) {
      throw new MockApiError(400, "VALIDATION_ERROR", "班级名为 1–40 字");
    }
    group.name = trimmed;
    db.questions.filter((q) => q.classId === classId).forEach((q) => {
      q.className = trimmed;
    });
    return ok(group);
  },
  deleteClass(user: User, classId: string) {
    const idx = db.classes.findIndex((c) => c.id === classId);
    if (idx < 0) throw new MockApiError(404, "NOT_FOUND", "班级不存在");
    const group = db.classes[idx];
    assertCourseNotArchived(group.courseId);
    if (!isCourseTeacher(user.id, group.courseId)) throw new MockApiError(403, "FORBIDDEN", "无权管理班级");
    db.classes.splice(idx, 1);
    db.questions.filter((q) => q.classId === classId).forEach((q) => {
      q.classId = null;
      q.className = null;
    });
    db.memberships.filter((m) => m.classId === classId).forEach((m) => {
      m.classId = null;
    });
    return ok(null);
  },
  transfer(user: User, courseId: string, targetUserId: string) {
    const course = getCourse(courseId);
    if (!course || course.deletedAt) throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    if (course.ownerId !== user.id) throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
    const target = getUser(targetUserId);
    if (!target) throw new MockApiError(404, "USER_NOT_FOUND", "未找到该老师");
    if (target.role === "admin") {
      throw new MockApiError(403, "ADMIN_CANNOT_BE_COURSE_TEACHER", "管理员不能成为课内老师");
    }
    if (courseMyRole(targetUserId, courseId) !== "teacher") {
      throw new MockApiError(409, "INVALID_STATE", "目标必须已是本课程共同授课老师");
    }
    course.ownerId = targetUserId;
    course.myRole = user.id === targetUserId ? "owner" : course.myRole;
    return ok(decorateCourse({ ...course, myRole: "owner", ownerId: targetUserId }));
  },
  addTeacher(user: User, courseId: string, input: { userId?: string; email?: string }) {
    const course = getCourse(courseId);
    if (!course || course.deletedAt) throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
    if (course.ownerId !== user.id) throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
    const row = addCoTeacherToCourse(courseId, input);
    return ok(toMember(row, user));
  },
  removeTeacher(user: User, courseId: string, userId: string) {
    const course = getCourse(courseId);
    if (!course || course.deletedAt) throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
    if (course.ownerId !== user.id) throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
    if (course.ownerId === userId) throw new MockApiError(409, "INVALID_STATE", "不能移除课程负责人，须先转让负责权");
    const idx = db.memberships.findIndex((m) => m.courseId === courseId && m.userId === userId && !m.removalKind && m.role === "teacher");
    if (idx < 0) throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
    db.memberships.splice(idx, 1);
    return ok(null);
  },
};

export const mockQuestions = {
  list(user: User, params: QuestionListParams = {}): ApiSuccess<Question[]> {
    syncCounts();
    if (params.includeDeleted && params.courseId) assertIncludeDeletedAllowed(user, params.courseId);
    const courseIds = new Set(coursesForUser(user).map((c) => c.id));
    // api.md：学生看不到他人的隐藏问题（作者与本课老师可见）；软删不进默认列表；includeDeleted 仅本课老师（规则 v1.0.7 第 10、13 条）
    let items = db.questions.filter(
      (q) =>
        courseIds.has(q.courseId) &&
        (!q.deletedAt || (params.includeDeleted && !!params.courseId && isCourseTeacher(user.id, q.courseId))) &&
        (q.status !== "hidden" || q.author?.id === user.id || isCourseTeacher(user.id, q.courseId)),
    );
    if (params.courseId) items = items.filter((q) => q.courseId === params.courseId);
    items = applyClassFilter(items, params.classId);
    if (params.tag) items = items.filter((q) => q.tags.some((t) => t.id === params.tag || t.slug === params.tag));
    if (params.q?.trim()) {
      const kw = params.q.trim().toLowerCase();
      items = items.filter(
        (q) =>
          q.title.toLowerCase().includes(kw) || (q.body ?? "").toLowerCase().includes(kw),
      );
    }
    if (params.sort === "hot") {
      items = [...items].sort((a, b) => b.voteCount + b.viewCount - (a.voteCount + a.viewCount));
    } else if (params.sort === "unsolved") {
      items = items
        .filter((q) => !q.hasAcceptedAnswer && q.status === "open")
        .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    } else {
      // latest
      items = [...items].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    }
    const { slice, meta } = paginate(items, params.page, params.pageSize);
    const data = slice.map((q) => {
      const { body: _body, ...rest } = applyVoteFlags(visibleAuthor(q, user), user?.id);
      void _body;
      return rest;
    });
    return ok(data, meta);
  },

  search(
    user: User,
    params: { q: string; courseId?: string; classId?: string; tag?: string; page?: number; pageSize?: number },
  ): ApiSuccess<Question[]> {
    const kw = (params.q ?? "").trim();
    if (!kw) throw new MockApiError(400, "INVALID_STATE", "请输入关键词");
    assertSearchRateLimit(user.id);
    const items = filterSearchQuestions(user, { ...params, q: kw, admin: false });
    const { slice, meta } = paginate(items, params.page, params.pageSize ?? 20);
    return ok(slice.map((q) => toSearchHit(q, user, kw, false)), meta);
  },

  detail(user: User | null, id: string): ApiSuccess<Question> {
    const q = getQuestion(id);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
    assertQuestionAccess(user, q, "read");
    syncCounts(q.id);
    q.viewCount += 1;
    const attachments = attachmentsFromMarkdown(q.body);
    return ok({ ...applyVoteFlags(visibleAuthor(q, user), user?.id), attachments });
  },

  create(
    user: User,
    input: {
      title: string;
      body: string;
      courseId: string;
      classId?: string | null;
      tagIds?: string[];
      isAnonymous?: boolean;
    },
  ): ApiSuccess<Question> {
    const course = getCourse(input.courseId);
    if (!course) throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    assertCourseAllowsNewContent(course.id);
    if (!memberRole(user.id, input.courseId)) {
      throw new MockApiError(403, "FORBIDDEN", "无权在该课程提问");
    }
    if (!input.title.trim() || input.title.trim().length < 5) {
      throw new MockApiError(400, "VALIDATION_ERROR", "标题建议 5–80 字", [
        { field: "title", message: "标题至少 5 个字" },
      ]);
    }
    if (!input.body.trim() && !hasRichContent(input.body ?? "")) {
      throw new MockApiError(400, "VALIDATION_ERROR", "请填写问题正文，或添加图片、代码或公式");
    }
    assertMarkdownContent(input.body ?? "");
    if (input.isAnonymous && (isCourseTeacher(user.id, input.courseId) || user.role !== "student")) {
      throw new MockApiError(403, "ANONYMOUS_NOT_ALLOWED", "只有学生可以匿名提问");
    }
    const classGroup = input.classId
      ? db.classes.find((c) => c.id === input.classId)
      : undefined;
    const selectedTags = db.tags.filter((t) => input.tagIds?.includes(t.id));
    const q: Question = {
      id: nextId("q"),
      courseId: course.id,
      courseName: course.name,
      classId: classGroup?.id ?? null,
      className: classGroup?.name ?? null,
      title: input.title.trim(),
      body: input.body,
      status: "open",
      isAnonymous: !!input.isAnonymous,
      author: toSummary(user, false),
      tags: selectedTags,
      voteCount: 0,
      answerCount: 0,
      commentCount: 0,
      viewCount: 0,
      hasAcceptedAnswer: false,
      acceptedAnswerId: null,
      voted: false,
      editedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      attachments: attachmentsFromMarkdown(input.body),
    };
    db.questions.unshift(q);
    course.questionCount = (course.questionCount ?? 0) + 1;
    return ok(q);
  },

  vote(user: User, id: string, voted: boolean): ApiSuccess<{ voted: boolean; voteCount: number }> {
    const q = getQuestion(id);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
    assertQuestionAccess(user, q, "write");
    assertCourseNotArchived(q.courseId);
    if (q.author?.id === user.id) throw new MockApiError(403, "CANNOT_VOTE_OWN", "不能给自己的内容点赞");
    const set = db.votes.questions[id] ?? new Set<string>();
    if (voted) {
      if (!set.has(user.id)) {
        set.add(user.id);
        q.voteCount += 1;
      }
    } else if (set.has(user.id)) {
      set.delete(user.id);
      q.voteCount = Math.max(0, q.voteCount - 1);
    }
    db.votes.questions[id] = set;
    return ok({ voted, voteCount: q.voteCount });
  },
};

export const mockAnswers = {
  list(
    user: User | null,
    questionId: string,
    sort: "createdAt" | "voteCount" = "createdAt",
    opts: { includeDeleted?: boolean } = {},
  ) {
    const q = getQuestion(questionId);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
    assertQuestionAccess(user, q, "read");
    if (opts.includeDeleted) assertIncludeDeletedAllowed(user, q.courseId);
    syncCounts(q.id);
    const teaching = !!user && isCourseTeacher(user.id, q.courseId);
    // 被隐藏：其他学生不可见，作者与本课老师可见；软删：不进默认列表，本课老师用 includeDeleted 查看（第 13 条，无详情接口）
    let items = db.answers.filter(
      (a) =>
        a.questionId === questionId &&
        (!a.deletedAt || (opts.includeDeleted && teaching)) &&
        (!a.hiddenAt || teaching || (!!user && a.author?.id === user.id)),
    );
    items = [...items].sort((a, b) => {
      if (a.isAccepted !== b.isAccepted) return a.isAccepted ? -1 : 1;
      if (sort === "voteCount") return b.voteCount - a.voteCount;
      return +new Date(a.createdAt) - +new Date(b.createdAt);
    });
    const data = items.map((a) => ({
      ...a,
      isOfficial: !!a.isOfficial,
      hiddenAt: a.hiddenAt ?? null,
      deletedAt: a.deletedAt ?? null,
      author: a.author
        ? { ...a.author, courseRole: a.author.courseRole ?? (a.author?.id && q ? courseMyRole(a.author?.id, q.courseId) ?? undefined : undefined) }
        : a.author,
      attachments: attachmentsFromMarkdown(a.body),
      voted: !!(user && db.votes.answers[a.id]?.has(user.id)),
      isAccepted: q.acceptedAnswerId === a.id,
    }));
    return ok(data);
  },

  create(user: User, questionId: string, body: string): ApiSuccess<Answer> {
    const q = getQuestion(questionId);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
    assertQuestionAccess(user, q, "write");
    assertCourseAllowsNewContent(q.courseId);
    assertQuestionAllowsNewContent(q);
    if (!body.trim() && !hasRichContent(body ?? "")) {
      throw new MockApiError(400, "VALIDATION_ERROR", "回答不能为空", [
        { field: "body", message: "回答不能为空" },
      ]);
    }
    assertMarkdownContent(body ?? "");
    const role = memberRole(user.id, q.courseId);
    const answer: Answer = {
      id: nextId("a"),
      questionId,
      body,
      author: { ...toSummary(user), courseRole: role },
      voteCount: 0,
      commentCount: 0,
      voted: false,
      isAccepted: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      attachments: attachmentsFromMarkdown(body),
    };
    db.answers.push(answer);
    syncCounts(q.id);
    q.updatedAt = answer.createdAt;
    pushNotification({
      type: "new_answer",
      entityType: "answer",
      entityId: answer.id,
      questionId: q.id,
      actor: user,
      recipientId: q.author?.id,
    });
    return ok(answer);
  },

  vote(user: User, id: string, voted: boolean) {
    const a = db.answers.find((x) => x.id === id);
    if (!a) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
    const aq = getQuestion(a.questionId);
    if (aq) assertQuestionAccess(user, aq, "write");
    if (aq) assertCourseNotArchived(aq.courseId);
    if (a.author?.id === user.id) throw new MockApiError(403, "CANNOT_VOTE_OWN", "不能给自己的内容点赞");
    const set = db.votes.answers[id] ?? new Set<string>();
    if (voted) {
      if (!set.has(user.id)) {
        set.add(user.id);
        a.voteCount += 1;
      }
    } else if (set.has(user.id)) {
      set.delete(user.id);
      a.voteCount = Math.max(0, a.voteCount - 1);
    }
    db.votes.answers[id] = set;
    return ok({ voted, voteCount: a.voteCount });
  },

  accept(user: User, questionId: string, answerId: string | null) {
    const q = getQuestion(questionId);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
    assertQuestionAccess(user, q, "write");
    assertCourseNotArchived(q.courseId);
    const isAuthor = q.author?.id === user.id;
    const isTeacher = isCourseTeacher(user.id, q.courseId); // 负责人或共同授课老师；管理员不走前台（规则 13）
    if (answerId) {
      const a = db.answers.find((x) => x.id === answerId && x.questionId === questionId);
      if (!a || !isAnswerVisibleTo(user, a, q.courseId)) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
      if (!isAuthor && !isTeacher) throw new MockApiError(403, "FORBIDDEN", "无权采纳该回答");
      // 具备采纳权限且目标可见时，隐藏/软删统一 409；不可见已在上面 404（api.md §10，变更记录第 18 项）
      if (a.hiddenAt || a.deletedAt) {
        throw new MockApiError(409, "INVALID_STATE", "已隐藏或已删除的回答不能被采纳");
      }
      if (a.author?.id === user.id) {
        throw new MockApiError(409, "CANNOT_ACCEPT_OWN_ANSWER", "不能采纳自己写的回答");
      }
      const prevId = q.acceptedAnswerId ?? null;
      const prevAns = prevId ? db.answers.find((x) => x.id === prevId) : undefined;
      db.answers.filter((x) => x.questionId === questionId).forEach((x) => (x.isAccepted = x.id === answerId));
      q.acceptedAnswerId = answerId;
      q.hasAcceptedAnswer = true;
      // 已关闭的问题仍可采纳，状态保持 closed（规则第 15 条第 5 款）
      if (q.status !== "closed") q.status = "answered";
      emitAcceptanceNotifications(
        user,
        q,
        prevAns ? { id: prevAns.id, authorId: prevAns.author?.id } : null,
        { id: a.id, authorId: a.author?.id },
      );
    } else {
      if (!isAuthor && !isTeacher) throw new MockApiError(403, "FORBIDDEN", "无权采纳该回答");
      const prevId = q.acceptedAnswerId ?? null;
      const prevAns = prevId ? db.answers.find((x) => x.id === prevId) : undefined;
      db.answers.filter((x) => x.questionId === questionId).forEach((x) => (x.isAccepted = false));
      q.acceptedAnswerId = null;
      q.hasAcceptedAnswer = false;
      // 取消采纳后，已关闭的问题仍保持 closed（规则第 15 条第 5 款）
      if (q.status !== "closed") q.status = "open";
      emitAcceptanceNotifications(
        user,
        q,
        prevAns ? { id: prevAns.id, authorId: prevAns.author?.id } : null,
        null,
      );
    }
    return ok({ acceptedAnswerId: q.acceptedAnswerId ?? null, status: q.status });
  },

  /** PATCH /answers/:id：作者编辑回答；已采纳 403 ANSWER_LOCKED；归档 409 */
  update(user: User, answerId: string, body: string): ApiSuccess<Answer> {
    const a = db.answers.find((x) => x.id === answerId);
    if (!a || a.deletedAt) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
    const q = getQuestion(a.questionId);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
    assertQuestionAccess(user, q, "write");
    assertCourseNotArchived(q.courseId);
    assertQuestionAllowsNewContent(q);
    if (a.author?.id !== user.id) throw new MockApiError(403, "FORBIDDEN", "只能编辑自己的回答");
    if (a.isAccepted || q.acceptedAnswerId === a.id) {
      throw new MockApiError(403, "ANSWER_LOCKED", "已被采纳的回答已锁定，须先取消采纳后再编辑或删除");
    }
    if (!body.trim() && !hasRichContent(body ?? "")) {
      throw new MockApiError(400, "VALIDATION_ERROR", "回答不能为空", [
        { field: "body", message: "回答不能为空" },
      ]);
    }
    assertMarkdownContent(body ?? "");
    a.body = body;
    a.updatedAt = new Date().toISOString();
    return ok({
      ...a,
      attachments: attachmentsFromMarkdown(a.body),
      voted: !!db.votes.answers[a.id]?.has(user.id),
      isAccepted: q.acceptedAnswerId === a.id,
    });
  },

  /** DELETE /answers/:id 软删（api.md §7）；作者未采纳可删，已采纳 403 ANSWER_LOCKED；本课老师可软删，已采纳则先取消并补发 acceptance_revoked */
  remove(user: User, answerId: string) {
    const a = db.answers.find((x) => x.id === answerId);
    if (!a) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
    const q = getQuestion(a.questionId);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
    assertQuestionAccess(user, q, "write");
    assertCourseNotArchived(q.courseId);
    const teaching = isCourseTeacher(user.id, q.courseId);
    const isAuthor = a.author?.id === user.id;
    if (!courseMyRole(user.id, q.courseId)) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
    if (!teaching && !isAuthor) throw new MockApiError(403, "FORBIDDEN", "无权删除该回答");
    const accepted = !!(a.isAccepted || q.acceptedAnswerId === a.id);
    if (isAuthor && !teaching && accepted) {
      throw new MockApiError(403, "ANSWER_LOCKED", "已被采纳的回答已锁定，须先取消采纳后再编辑或删除");
    }
    if (!a.deletedAt) {
      if (accepted) {
        const prev = { id: a.id, authorId: a.author?.id };
        db.answers.filter((x) => x.questionId === q.id).forEach((x) => (x.isAccepted = false));
        q.acceptedAnswerId = null;
        q.hasAcceptedAnswer = false;
        if (q.status === "answered") q.status = "open";
        a.isAccepted = false;
        emitAcceptanceNotifications(user, q, prev, null);
      }
      a.deletedAt = new Date().toISOString();
      syncCounts(q.id);
    }
    return ok(null);
  },
};

function withCommentAttachments(comment: Comment): Comment {
  return {
    ...comment,
    attachments: attachmentsFromMarkdown(comment.body ?? undefined),
    replies: comment.replies?.map(withCommentAttachments),
  };
}

export const mockComments = {
  list(user: User | null, questionId?: string, answerId?: string, opts: { includeDeleted?: boolean } = {}) {
    const host = questionId
      ? getQuestion(questionId)
      : getQuestion(db.answers.find((x) => x.id === answerId)?.questionId ?? "");
    if (!host) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
    assertQuestionAccess(user, host, "read");
    if (opts.includeDeleted) assertIncludeDeletedAllowed(user, host.courseId);
    syncCounts(host.id);
    const teaching = !!user && isCourseTeacher(user.id, host.courseId);
    // 被隐藏的追问：其他学生不可见，作者与本课老师可见；软删：本课老师用 includeDeleted 查看（第 13 条，无详情接口）
    const items = db.comments.filter(
      (c) =>
        (answerId ? c.answerId === answerId : c.questionId === questionId && !c.answerId) &&
        (!c.deletedAt || (opts.includeDeleted && teaching)) &&
        (!c.hiddenAt || teaching || (!!user && c.author?.id === user.id)),
    );
    return ok(
      nestComments(items).map((c) => ({
        ...withCommentAttachments(c),
        hiddenAt: c.hiddenAt ?? null,
        deletedAt: c.deletedAt ?? null,
      })),
    );
  },
  create(
    user: User,
    input: { body: string; questionId?: string; answerId?: string; parentId?: string | null },
  ): ApiSuccess<Comment> {
    if (!input.body.trim()) {
      throw new MockApiError(400, "VALIDATION_ERROR", "追问不能为空");
    }
    assertMarkdownContent(input.body);
    let host: Question | undefined;
    if (input.answerId) {
      const ans = db.answers.find((x) => x.id === input.answerId);
      if (!ans) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
      host = getQuestion(ans.questionId);
      if (!host) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
      assertQuestionAccess(user, host, "write");
      if (ans.deletedAt || !isAnswerVisibleTo(user, ans, host.courseId)) {
        throw new MockApiError(404, "NOT_FOUND", "回答不存在");
      }
    } else if (input.questionId) {
      host = getQuestion(input.questionId);
      if (!host) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
      assertQuestionAccess(user, host, "write");
    } else {
      throw new MockApiError(400, "VALIDATION_ERROR", "须指定问题或回答");
    }
    assertCourseAllowsNewContent(host.courseId);
    assertQuestionAllowsNewContent(host);
    const comment: Comment = {
      id: nextId("cm"),
      author: toSummary(user),
      questionId: host.id,
      answerId: input.answerId ?? null,
      parentId: input.parentId ?? null,
      body: input.body.trim(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      attachments: attachmentsFromMarkdown(input.body),
    };
    db.comments.push(comment);
    syncCounts(host.id);
    emitCommentNotifications(user, host, comment);
    return ok({ ...comment, hiddenAt: null, deletedAt: null });
  },
  update(user: User, commentId: string, body: string): ApiSuccess<Comment> {
    const c = db.comments.find((x) => x.id === commentId);
    if (!c || c.deletedAt) throw new MockApiError(404, "NOT_FOUND", "追问不存在");
    const host = getQuestion(c.questionId ?? "");
    if (!host) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
    assertQuestionAccess(user, host, "write");
    assertCourseNotArchived(host.courseId);
    assertQuestionAllowsNewContent(host);
    if (c.author?.id !== user.id) throw new MockApiError(403, "FORBIDDEN", "只能编辑自己的追问");
    if (!body.trim()) throw new MockApiError(400, "VALIDATION_ERROR", "追问不能为空");
    assertMarkdownContent(body);
    c.body = body.trim();
    c.updatedAt = new Date().toISOString();
    return ok({
      ...c,
      attachments: attachmentsFromMarkdown(c.body),
      hiddenAt: c.hiddenAt ?? null,
      deletedAt: c.deletedAt ?? null,
    });
  },
  remove(user: User, commentId: string) {
    const c = db.comments.find((x) => x.id === commentId);
    if (!c) throw new MockApiError(404, "NOT_FOUND", "追问不存在");
    const host = getQuestion(c.questionId ?? "");
    if (!host) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
    assertQuestionAccess(user, host, "write");
    assertCourseNotArchived(host.courseId);
    const teaching = isCourseTeacher(user.id, host.courseId);
    const isAuthor = c.author?.id === user.id;
    if (!courseMyRole(user.id, host.courseId)) throw new MockApiError(404, "NOT_FOUND", "追问不存在");
    if (!teaching && !isAuthor) throw new MockApiError(403, "FORBIDDEN", "无权删除该追问");
    if (!c.deletedAt) {
      c.deletedAt = new Date().toISOString();
      syncCounts(host.id);
    }
    return ok(null);
  },
};



function isAnswerVisibleTo(user: User | null, answer: { author?: { id?: string | null } | null; hiddenAt?: string | null; deletedAt?: string | null }, courseId: string) {
  if (!user) return false;
  const teaching = isCourseTeacher(user.id, courseId);
  if (answer.deletedAt) return teaching;
  if (answer.hiddenAt) return teaching || answer.author?.id === user.id;
  return true;
}

function maskedAnonymousAuthor(): UserSummary {
  return { id: null, displayName: null, avatarUrl: null, role: "student", isAnonymous: true };
}

function serializeActor(viewer: User, n: Notification, question?: Question): UserSummary | null | undefined {
  const actor = n.actor;
  if (!actor) return actor;
  if (!question?.isAnonymous || !actor.id) return actor;
  const realAuthorId = question.author?.id;
  if (realAuthorId && actor.id === realAuthorId) {
    const canSee = viewer.id === realAuthorId || isCourseTeacher(viewer.id, question.courseId);
    if (!canSee) return maskedAnonymousAuthor();
  }
  return actor;
}

/** 搜索摘要：空白压成空格；正文命中取前后各 40 字；仅标题命中取正文开头 80 字；截断加 …（api.md §14） */
function searchSnippet(title: string, body: string, rawQ: string): string {
  const norm = (t: string) => t.replace(/\s+/g, " ").trim();
  const t = norm(title ?? "");
  const b = norm(body ?? "");
  const kw = norm(rawQ);
  if (!kw) return "";
  const kl = kw.toLowerCase();
  const titleHit = t.toLowerCase().includes(kl);
  const bodyIdx = b.toLowerCase().indexOf(kl);
  const clip = (text: string, start: number, end: number) => {
    const from = Math.max(0, start);
    const to = Math.min(text.length, end);
    const slice = text.slice(from, to);
    return `${from > 0 ? "…" : ""}${slice}${to < text.length ? "…" : ""}`;
  };
  if (bodyIdx >= 0) {
    return clip(b, bodyIdx - 40, bodyIdx + kw.length + 40);
  }
  if (titleHit) {
    return clip(b, 0, 80);
  }
  return "";
}

const searchHitsAt: Record<string, number[]> = {};
const SEARCH_MAX_PER_MINUTE = 30;

function assertSearchRateLimit(userId: string) {
  const now = Date.now();
  const windowStart = now - 60_000;
  const hits = (searchHitsAt[userId] ?? []).filter((t) => t > windowStart);
  if (hits.length >= SEARCH_MAX_PER_MINUTE) {
    throw new MockApiError(429, "RATE_LIMITED", "尝试次数过多，请稍后再试");
  }
  hits.push(now);
  searchHitsAt[userId] = hits;
}

function filterSearchQuestions(
  user: User,
  params: { courseId?: string; classId?: string; tag?: string; q: string; includeDeleted?: boolean; admin?: boolean },
): Question[] {
  const kw = params.q.trim();
  let items: Question[];
  if (params.admin) {
    items = db.questions.filter((q) => {
      if (q.deletedAt && !params.includeDeleted) return false;
      return true;
    });
  } else {
    const courseIds = new Set(coursesForUser(user).map((c) => c.id));
    items = db.questions.filter(
      (q) =>
        courseIds.has(q.courseId) &&
        !q.deletedAt &&
        (q.status !== "hidden" || q.author?.id === user.id || isCourseTeacher(user.id, q.courseId)),
    );
  }
  if (params.courseId) {
    if (!params.admin && !coursesForUser(user).some((c) => c.id === params.courseId)) {
      throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    }
    if (params.admin && !getCourse(params.courseId)) {
      throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    }
    items = items.filter((q) => q.courseId === params.courseId);
  }
  if (params.classId && params.classId !== "all" && params.courseId && params.classId !== "none" && params.classId !== "unassigned") {
    const cls = db.classes.find((c) => c.id === params.classId);
    if (!cls || cls.courseId !== params.courseId) {
      throw new MockApiError(400, "VALIDATION_ERROR", "班级不属于该课程");
    }
  }
  items = applyClassFilter(items, params.classId);
  if (params.tag) items = items.filter((q) => q.tags.some((t) => t.id === params.tag));
  const needle = kw.toLowerCase();
  items = items.filter((q) => q.title.toLowerCase().includes(needle) || (q.body ?? "").toLowerCase().includes(needle));
  items = [...items].sort((a, b) => {
    const aTitle = a.title.toLowerCase().includes(needle) ? 0 : 1;
    const bTitle = b.title.toLowerCase().includes(needle) ? 0 : 1;
    if (aTitle !== bTitle) return aTitle - bTitle;
    return +new Date(b.createdAt) - +new Date(a.createdAt);
  });
  return items;
}

function toSearchHit(q: Question, user: User, kw: string, unmaskAuthor: boolean): Question {
  const viewed = unmaskAuthor ? q : visibleAuthor(q, user);
  const { body: _body, ...rest } = applyVoteFlags(viewed, user.id);
  void _body;
  return { ...rest, snippet: searchSnippet(q.title, q.body ?? "", kw) };
}

/** 写入通知：只存 id，不存标题/摘录快照；不通知操作者自己（api.md §12） */
function pushNotification(input: {
  type: Notification["type"];
  entityType: string | null;
  entityId: string | null;
  questionId?: string;
  actor: User;
  recipientId?: string | null;
}) {
  if (!input.recipientId || input.recipientId === input.actor.id) return null;
  const nid = nextId("n");
  db.notifications.unshift({
    id: nid,
    type: input.type,
    entityType: input.entityType,
    entityId: input.entityId,
    payload: input.questionId ? { questionId: input.questionId } : {},
    actor: toSummary(input.actor),
    readAt: null,
    createdAt: new Date().toISOString(),
  });
  db.recipients[nid] = input.recipientId;
  return nid;
}

function emitCommentNotifications(actor: User, host: Question, comment: Comment) {
  const recipients = new Set<string>();
  if (comment.answerId) {
    const a = db.answers.find((x) => x.id === comment.answerId);
    if (a?.author?.id) recipients.add(a.author.id);
  } else {
    for (const a of db.answers.filter((x) => x.questionId === host.id && !x.deletedAt)) {
      if (a.author?.id) recipients.add(a.author.id);
    }
  }
  if (host.author?.id && actor.id !== host.author.id) recipients.add(host.author.id);
  for (const recipientId of recipients) {
    pushNotification({
      type: "new_comment",
      entityType: "comment",
      entityId: comment.id,
      questionId: host.id,
      actor,
      recipientId,
    });
  }
}

/**
 * 按最终采纳结果补发通知（api.md §10、§12）：
 * - 新被采纳回答作者：answer_accepted
 * - 被换掉且与新作者不同：acceptance_changed（entityId 指向原回答）
 * - 单纯取消或因隐藏/软删被动取消：acceptance_revoked
 * - 重复采纳同一回答、本来就没有采纳：不发
 * - 不通知操作者自己
 */
function emitAcceptanceNotifications(
  actor: User,
  question: Question,
  previous: { id: string; authorId?: string | null } | null,
  next: { id: string; authorId?: string | null } | null,
) {
  if (previous?.id && next?.id && previous.id === next.id) return;
  if (!previous && !next) return;
  if (next?.id) {
    pushNotification({
      type: "answer_accepted",
      entityType: "answer",
      entityId: next.id,
      questionId: question.id,
      actor,
      recipientId: next.authorId,
    });
  }
  if (previous?.id && next?.id && previous.authorId && previous.authorId !== next.authorId) {
    pushNotification({
      type: "acceptance_changed",
      entityType: "answer",
      entityId: previous.id,
      questionId: question.id,
      actor,
      recipientId: previous.authorId,
    });
  } else if (previous?.id && !next) {
    pushNotification({
      type: "acceptance_revoked",
      entityType: "answer",
      entityId: previous.id,
      questionId: question.id,
      actor,
      recipientId: previous.authorId,
    });
  }
}

function serializeNotification(user: User, n: Notification): Notification {
  if (n.type === "member_removed") {
    return {
      ...n,
      payload: { message: "你已被移出课程", excerpt: null },
      clickable: false,
    };
  }
  const relatedComment = n.entityType === "comment" && n.entityId ? db.comments.find((c) => c.id === n.entityId) : undefined;
  const questionId =
    n.payload?.questionId ??
    (n.entityType === "answer"
      ? db.answers.find((a) => a.id === n.entityId)?.questionId
      : relatedComment
        ? questionIdOfComment(relatedComment)
        : undefined);
  const q = questionId ? getQuestion(questionId) : undefined;
  let blockedMessage: string | null = null;
  if (!q) {
    blockedMessage = "该内容已不可访问";
  } else {
    const role = courseMyRole(user.id, q.courseId);
    if (!role) {
      const row = db.memberships.find((m) => m.userId === user.id && m.courseId === q.courseId);
      blockedMessage = row?.removalKind === "removed" ? "你已被移出课程" : "该内容已不可访问";
    } else {
      const teaching = isCourseTeacher(user.id, q.courseId);
      const author = q.author?.id === user.id;
      if (q.deletedAt && !teaching) blockedMessage = "该内容已不可访问";
      else if (q.status === "hidden" && !author && !teaching) blockedMessage = "该内容已不可访问";
      else if (n.entityType === "answer" && n.entityId) {
        const a = db.answers.find((x) => x.id === n.entityId);
        if (!a || !isAnswerVisibleTo(user, a, q.courseId)) blockedMessage = "该内容已不可访问";
      } else if (n.entityType === "comment" && n.entityId) {
        const c = db.comments.find((x) => x.id === n.entityId);
        if (!c) blockedMessage = "该内容已不可访问";
        else if (c.deletedAt && !teaching) blockedMessage = "该内容已不可访问";
        else if (c.hiddenAt && c.author?.id !== user.id && !teaching) blockedMessage = "该内容已不可访问";
        else if (c.answerId) {
          const a = db.answers.find((x) => x.id === c.answerId);
          if (!a || !isAnswerVisibleTo(user, a, q.courseId)) blockedMessage = "该内容已不可访问";
        }
      }
    }
  }
  const actor = serializeActor(user, n, q);
  if (blockedMessage) {
    return {
      ...n,
      actor,
      payload: { questionId, questionTitle: undefined, excerpt: null, message: blockedMessage },
      clickable: false,
    };
  }
  return {
    ...n,
    actor,
    payload: { questionId, questionTitle: q?.title, excerpt: null },
    clickable: true,
  };
}

export const mockNotifications = {
  list(user: User, unreadOnly = false) {
    let items = db.notifications.filter((n) => db.recipients[n.id] === user.id);
    if (unreadOnly) items = items.filter((n) => !n.readAt);
    items = [...items].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    const unreadCount = db.notifications.filter(
      (n) => db.recipients[n.id] === user.id && !n.readAt,
    ).length;
    return ok(items.map((n) => serializeNotification(user, n)), { page: 1, pageSize: 20, total: items.length, unreadCount });
  },
  unreadCount(user: User) {
    const unreadCount = db.notifications.filter(
      (n) => db.recipients[n.id] === user.id && !n.readAt,
    ).length;
    return ok({ unreadCount });
  },
  markRead(user: User, id: string) {
    const n = db.notifications.find((x) => x.id === id && db.recipients[x.id] === user.id);
    if (!n) throw new MockApiError(404, "NOT_FOUND", "通知不存在");
    n.readAt = n.readAt ?? new Date().toISOString();
    return ok(serializeNotification(user, n));
  },
  markAll(user: User) {
    let updated = 0;
    for (const n of db.notifications) {
      if (db.recipients[n.id] === user.id && !n.readAt) {
        n.readAt = new Date().toISOString();
        updated += 1;
      }
    }
    return ok({ updated });
  },
  remove(user: User, id: string) {
    const idx = db.notifications.findIndex((x) => x.id === id && db.recipients[x.id] === user.id);
    if (idx < 0) throw new MockApiError(404, "NOT_FOUND", "通知不存在");
    db.notifications.splice(idx, 1);
    delete db.recipients[id];
    return ok(null);
  },
};


function plusHours(hours: number) {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

export const mockUploads = {
  presign(
    user: User,
    input: { originalName?: string; mimeType?: string; sizeBytes?: number; filename?: string; contentType?: string; size?: number; courseId?: string },
  ): ApiSuccess<UploadPresign> {
    const allowed = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    if (!allowed.includes(input.contentType || input.mimeType || "")) {
      throw new MockApiError(415, "FILE_TYPE_NOT_ALLOWED", "仅支持 JPG / PNG / WebP / GIF");
    }
    if ((input.size ?? input.sizeBytes ?? 0) > 5 * 1024 * 1024) {
      throw new MockApiError(413, "FILE_TOO_LARGE", "单张图片不超过 5 MB");
    }
    const attachmentId = nextId("att");
    db.attachments.push({
      id: attachmentId,
      uploaderId: user.id,
      filename: input.filename || input.originalName || "image",
      contentType: input.contentType || input.mimeType || "image/png",
      size: input.size ?? input.sizeBytes ?? 0,
      status: "pending",
      expiresAt: plusHours(1 / 6),
    });
    return ok({
      attachmentId,
      // mock 下不会对这个 URL 发真实请求，由 mockUploads.put 接收文件
      uploadUrl: `/mock-upload/${attachmentId}`,
      method: "PUT" as const,
      headers: { "Content-Type": input.contentType || input.mimeType || "application/octet-stream" },
      expiresAt: plusHours(1 / 6),
    });
  },

  put(attachmentId: string, file: File) {
    const att = db.attachments.find((a) => a.id === attachmentId);
    if (!att || att.status !== "pending") {
      throw new MockApiError(404, "NOT_FOUND", "上传凭证无效或已过期");
    }
    if (att.objectUrl) URL.revokeObjectURL(att.objectUrl);
    att.objectUrl = URL.createObjectURL(file);
    att.size = file.size;
    att.contentType = file.type || att.contentType;
    att.filename = file.name || att.filename;
    db.blobs[attachmentId] = file;
  },

  complete(user: User, attachmentId: string): ApiSuccess<Attachment> {
    const att = db.attachments.find((a) => a.id === attachmentId);
    if (!att || att.uploaderId !== user.id) {
      throw new MockApiError(404, "NOT_FOUND", "附件不存在");
    }
    if (!att.objectUrl || !db.blobs[attachmentId]) {
      throw new MockApiError(400, "INVALID_STATE", "文件尚未上传完成");
    }
    att.status = "ready";
    att.expiresAt = plusHours(1);
    const signed = signedAttachment(att);
    if (!signed) throw new MockApiError(500, "INTERNAL_ERROR", "无法签发附件地址");
    return ok(signed);
  },

  refreshUrl(user: User, id: string): ApiSuccess<{ url: string; expiresAt: string }> {
    const att = db.attachments.find((a) => a.id === id);
    if (!att || att.status !== "attached") {
      throw new MockApiError(404, "NOT_FOUND", "附件不存在");
    }
    const file = db.blobs[id];
    if (file) {
      if (att.objectUrl) URL.revokeObjectURL(att.objectUrl);
      att.objectUrl = URL.createObjectURL(file);
    }
    if (!att.objectUrl) throw new MockApiError(404, "NOT_FOUND", "附件不存在");
    att.expiresAt = plusHours(1);
    return ok({ url: att.objectUrl, expiresAt: att.expiresAt });
  },
};

export const mockTeacher = {
  queue(user: User, params: { courseId?: string; classId?: string; page?: number; pageSize?: number } = {}) {
    if (user.role === "admin") {
      throw new MockApiError(403, "FORBIDDEN", "管理员请使用管理后台");
    }
    const courseIds = taughtCourseIds(user);
    if (courseIds.size === 0) {
      throw new MockApiError(403, "FORBIDDEN", "未任教任何课程，无法使用老师工作台");
    }
    if (params.courseId && !courseIds.has(params.courseId)) {
      throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    }
    const items = applyClassFilter(
      db.questions
        .filter((q) => courseIds.has(q.courseId) && q.status === "open" && !q.hasAcceptedAnswer && !q.deletedAt)
        .filter((q) => !params.courseId || q.courseId === params.courseId),
      params.classId,
    ).sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
    const { slice, meta } = paginate(items, params.page, params.pageSize);
    return ok(slice, meta);
  },
  stats() {
    throw new MockApiError(501, "NOT_IMPLEMENTED", "老师课程统计不在 MVP 范围，请使用管理后台汇总");
  },
};

export const mockMe = {
  questions(user: User, params: { page?: number; pageSize?: number } = {}) {
    const items = db.questions
      .filter((q) => q.author?.id === user.id)
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    const { slice, meta } = paginate(items, params.page, params.pageSize);
    return ok(slice, meta);
  },
  answers(user: User, params: { page?: number; pageSize?: number } = {}) {
    const items = db.answers
      .filter((a) => a.author?.id === user.id)
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
      .map((a) => {
        const q = getQuestion(a.questionId);
        return {
          ...a,
          attachments: attachmentsFromMarkdown(a.body),
          question: q
            ? { id: q.id, title: q.title, courseId: q.courseId, courseName: q.courseName }
            : undefined,
        };
      });
    const { slice, meta } = paginate(items, params.page, params.pageSize);
    return ok(slice, meta);
  },
};

function requireCourseTeacherOr404(user: User, courseId: string) {
  if (!isCourseTeacher(user.id, courseId)) {
    throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
  }
}

function toMember(m: (typeof db.memberships)[number], viewer?: User | null): CourseMember {
  const u = getUser(m.userId)!;
  const course = getCourse(m.courseId);
  const role = course?.ownerId === m.userId ? "owner" : m.role === "teacher" ? "teacher" : "student";
  const removed = m.removalKind === "removed";
  const summary = toSummary(u);
  const teaching = !!viewer && isCourseTeacher(viewer.id, m.courseId);
  return {
    userId: m.userId,
    courseId: m.courseId,
    role,
    classId: m.classId ?? null,
    joinedAt: "2026-09-01T02:00:00.000Z",
    status: removed ? "removed" : "active",
    removalKind: removed ? "removed" : null,
    deletedAt: removed ? (m.deletedAt ?? new Date().toISOString()) : null,
    user: teaching ? { ...summary, email: u.email } : summary,
  };
}

function resolveTeacherCandidate(input: { userId?: string; email?: string }): User {
  const id = input.userId?.trim();
  const email = input.email?.trim();
  if ((!id && !email) || (id && email)) {
    throw new MockApiError(400, "VALIDATION_ERROR", "请只提供 email 或 userId 其中一项");
  }
  const target = id
    ? getUser(id)
    : db.users.find((u) => u.email.toLowerCase() === email!.toLowerCase());
  if (target?.role === "admin") {
    throw new MockApiError(403, "ADMIN_CANNOT_BE_COURSE_TEACHER", "管理员不能成为课内老师");
  }
  if (!target || target.role !== "teacher") {
    throw new MockApiError(404, "USER_NOT_FOUND", "未找到该老师");
  }
  return target;
}

function addCoTeacherToCourse(courseId: string, input: { userId?: string; email?: string }) {
  const course = getCourse(courseId);
  if (!course) throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
  const target = resolveTeacherCandidate(input);
  if (course.ownerId === target.id) {
    throw new MockApiError(409, "CONFLICT", "该老师已是本课程负责人或共同授课老师");
  }
  const existing = db.memberships.find((m) => m.courseId === courseId && m.userId === target.id);
  if (existing && !existing.removalKind && existing.role === "teacher") {
    throw new MockApiError(409, "CONFLICT", "该老师已是本课程负责人或共同授课老师");
  }
  if (existing) {
    existing.removalKind = null;
    existing.deletedAt = null;
    existing.role = "teacher";
  } else {
    db.memberships.push({ userId: target.id, courseId, role: "teacher" });
  }
  const row = db.memberships.find((m) => m.courseId === courseId && m.userId === target.id)!;
  return row;
}

export const mockMembers = {
  list(
    user: User,
    courseId: string,
    includeRemoved = false,
    params: { role?: string; classId?: string; q?: string; page?: number; pageSize?: number } = {},
  ) {
    if (!courseMyRole(user.id, courseId) && !isCourseTeacher(user.id, courseId)) {
      throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
    }
    if (includeRemoved && !isCourseTeacher(user.id, courseId)) {
      throw new MockApiError(403, "FORBIDDEN", "无权查看已移除成员");
    }
    let rows = db.memberships.filter((m) => {
      if (m.courseId !== courseId) return false;
      if (!m.removalKind) return true;
      return includeRemoved && m.removalKind === "removed";
    });
    if (params.role) rows = rows.filter((m) => (getCourse(courseId)?.ownerId === m.userId ? "owner" : m.role) === params.role);
    if (params.classId) {
      if (params.classId.toLowerCase() === "none" || params.classId.toLowerCase() === "unassigned") {
        rows = rows.filter((m) => !m.classId);
      } else if (params.classId.toLowerCase() !== "all") {
        rows = rows.filter((m) => m.classId === params.classId);
      }
    }
    if (params.q?.trim()) {
      const kw = params.q.trim().toLowerCase();
      rows = rows.filter((m) => {
        const u = getUser(m.userId);
        return (u?.displayName ?? "").toLowerCase().includes(kw) || (u?.email ?? "").toLowerCase().includes(kw);
      });
    }
    const { slice, meta } = paginate(rows, params.page, params.pageSize);
    return ok(slice.map((m) => toMember(m, user)), meta);
  },
  patch(actor: User, courseId: string, userId: string, patch: { classId?: string | null }) {
    requireCourseTeacherOr404(actor, courseId);
    assertCourseNotArchived(courseId);
    const m = db.memberships.find((x) => x.courseId === courseId && x.userId === userId && !x.removalKind);
    if (!m) throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
    if (patch.classId !== undefined) {
      if (patch.classId === null || patch.classId === "") {
        m.classId = null;
      } else {
        const cls = db.classes.find((c) => c.id === patch.classId && c.courseId === courseId);
        if (!cls) throw new MockApiError(400, "VALIDATION_ERROR", "班级不属于该课程");
        m.classId = patch.classId;
      }
    }
    return ok(toMember(m, actor));
  },
  restore(actor: User, courseId: string, userId: string) {
    requireCourseTeacherOr404(actor, courseId);
    assertCourseNotArchived(courseId);
    const m = db.memberships.find((x) => x.courseId === courseId && x.userId === userId);
    if (!m) throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
    if (m.removalKind !== "removed") {
      throw new MockApiError(409, "INVALID_STATE", "仅已移除的学生可通过恢复成员回到课程");
    }
    m.removalKind = null;
    m.deletedAt = null;
    if (m.classId && !db.classes.some((c) => c.id === m.classId)) m.classId = null;
    return ok(toMember(m, actor));
  },
  remove(actor: User, courseId: string, userId: string) {
    const course = getCourse(courseId);
    if (!course || course.deletedAt) throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
    const isSelf = actor.id === userId;
    if (!isSelf) requireCourseTeacherOr404(actor, courseId);
    const m = db.memberships.find((x) => x.courseId === courseId && x.userId === userId && !x.removalKind);
    if (!m) throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
    if (!isSelf && m.role === "teacher") {
      throw new MockApiError(403, "FORBIDDEN", "不能经成员接口移除老师");
    }
    if (course.ownerId === userId) {
      throw new MockApiError(409, "INVALID_STATE", "须先转让负责权");
    }
    m.removalKind = isSelf ? "left" : "removed";
    m.deletedAt = new Date().toISOString();
    if (!isSelf && m.role === "student") {
      pushNotification({
        type: "member_removed",
        entityType: "course",
        entityId: courseId,
        actor,
        recipientId: userId,
      });
    }
    return ok(null);
  },
};

export const mockInvite = {
  get(user: User, courseId: string): ApiSuccess<InviteCode> {
    if (!isCourseTeacher(user.id, courseId)) throw new MockApiError(403, "FORBIDDEN", "无权查看邀请码");
    const c = getCourse(courseId);
    if (!c?.joinCode) throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    return ok({ code: c.joinCode, expiresAt: c.joinCodeExpiresAt ?? new Date(Date.now() + 7 * 864e5).toISOString() });
  },
  reset(user: User, courseId: string, expiresInDays = 7): ApiSuccess<InviteCode> {
    assertCourseNotArchived(courseId);
    if (!isCourseTeacher(user.id, courseId)) throw new MockApiError(403, "FORBIDDEN", "无权重置邀请码");
    const c = getCourse(courseId);
    if (!c) throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    c.joinCode = generateInviteCode(10);
    c.joinCodeExpiresAt = new Date(Date.now() + expiresInDays * 864e5).toISOString();
    return ok({ code: c.joinCode, expiresAt: c.joinCodeExpiresAt });
  },
  join(user: User, inviteCode: string) {
    if (user.role !== "student") {
      throw new MockApiError(403, "FORBIDDEN", "老师或管理员不能以学生身份加入课程");
    }
    assertJoinRateLimit(user.id);
    const code = normalizeInviteCode(inviteCode);
    if (!isValidInviteCodeFormat(code)) {
      throwInviteCodeInvalid(user.id);
    }
    const course = db.courses.find((c) => (c.joinCode ?? "").toUpperCase() === code);
    if (!course || course.deletedAt || course.status !== "active") {
      throwInviteCodeInvalid(user.id);
    }
    if (course.joinCodeExpiresAt && Date.parse(course.joinCodeExpiresAt) < Date.now()) {
      throwInviteCodeInvalid(user.id);
    }
    const existing = db.memberships.find((m) => m.courseId === course.id && m.userId === user.id);
    if (existing && !existing.removalKind) throw new MockApiError(409, "ALREADY_MEMBER", "已是课程成员");
    if (existing?.removalKind === "removed") {
      throw new MockApiError(403, "MEMBER_REMOVED", "你已被移出该课程，请联系老师在成员管理中恢复");
    }
    if (existing?.removalKind === "left") {
      existing.removalKind = null;
      existing.deletedAt = null;
    } else if (!existing) {
      db.memberships.push({ userId: user.id, courseId: course.id, role: "student" });
    }
    return ok(decorateCourse({ ...course, myRole: "student", joinCode: undefined, joinCodeExpiresAt: undefined }));
  },
};

function questionIdOfComment(c: Comment): string | undefined {
  return c.questionId ?? db.answers.find((x) => x.id === c.answerId)?.questionId;
}

function courseIdOfComment(c: Comment, user?: User): string {
  const qid = questionIdOfComment(c);
  const q = qid ? getQuestion(qid) : undefined;
  if (!q) throw new MockApiError(404, "NOT_FOUND", "追问不存在");
  if (user) assertQuestionAccess(user, q, "write");
  return q.courseId;
}

/** 回答/追问治理权限：非本课成员 404（含管理员走前台）；本课学生 403；归档 409 */
function assertModerationAccess(user: User, courseId: string) {
  const course = getCourse(courseId);
  if (!course || course.deletedAt) throw new MockApiError(404, "NOT_FOUND", "内容不存在");
  const role = courseMyRole(user.id, courseId);
  if (!role) throw new MockApiError(404, "NOT_FOUND", "内容不存在");
  if (role === "student") throw new MockApiError(403, "FORBIDDEN", "无权执行该操作");
  assertCourseNotArchived(courseId);
}

export const mockModeration = {
  pin(user: User, questionId: string, pinned: boolean) {
    const q = getQuestion(questionId);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
    assertQuestionAccess(user, q, "write");
    assertCourseTeacherAccess(user, q.courseId);
    assertCourseNotArchived(q.courseId);
    if (pinned) {
      const count = db.questions.filter((x) => x.courseId === q.courseId && x.pinnedAt).length;
      if (!q.pinnedAt && count >= 3) throw new MockApiError(409, "PIN_LIMIT_REACHED", "每门课程最多置顶 3 条");
      q.pinnedAt = new Date().toISOString();
    } else {
      q.pinnedAt = null;
    }
    return ok(q);
  },
  hide(user: User, questionId: string, hidden: boolean) {
    const q = getQuestion(questionId);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
    assertQuestionAccess(user, q, "write");
    assertCourseTeacherAccess(user, q.courseId);
    assertCourseNotArchived(q.courseId);
    setQuestionHidden(q, hidden); // 只设置/清除隐藏，与软删互相独立；对已处于目标状态幂等
    return ok(q);
  },
  softDelete(user: User, questionId: string) {
    const q = getQuestion(questionId);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
    assertQuestionAccess(user, q, "write");
    assertCourseNotArchived(q.courseId);
    const isAuthor = q.author?.id === user.id;
    if (!isAuthor) assertCourseTeacherAccess(user, q.courseId);
    if (isAuthor && q.hasAcceptedAnswer && !isCourseTeacher(user.id, q.courseId)) {
      throw new MockApiError(403, "QUESTION_LOCKED", "问题已有被采纳的回答，不能删除");
    }
    q.deletedAt = new Date().toISOString();
    return ok(null);
  },
  restore(user: User, questionId: string) {
    const q = getQuestion(questionId);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
    if (user.role === "admin" && !courseMyRole(user.id, q.courseId)) {
      // 后台 /admin/questions/:id/restore：一次清除隐藏与软删（规则 v1.0.7 第 9 条第 2 点）
      q.deletedAt = null;
      setQuestionHidden(q, false);
      return ok(q);
    }
    // 前台老师恢复：只清软删（隐藏另用 unhide）；已软删的问题仅此一个写操作放行
    assertQuestionAccess(user, q, "restore");
    assertCourseTeacherAccess(user, q.courseId);
    assertCourseNotArchived(q.courseId);
    q.deletedAt = null;
    return ok(q);
  },
  /**
   * 回答/追问的隐藏、取消隐藏、恢复（规则 v1.0.7 第 6 条，api.md 第 7.2、8.1 节）。
   * 权限：本课负责人或共同授课老师；非本课成员（含管理员走前台）404，本课学生 403；
   * 归档课程 409 INVALID_STATE；对已处于目标状态再次操作幂等（200，状态不变）。
   */
  hideAnswer(user: User, answerId: string, hidden: boolean) {
    const a = db.answers.find((x) => x.id === answerId);
    if (!a) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
    const q = getQuestion(a.questionId);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
    assertQuestionAccess(user, q, "write");
    assertModerationAccess(user, q.courseId);
    if (hidden && !a.hiddenAt) {
      a.hiddenAt = new Date().toISOString();
      // 隐藏已采纳的回答：先自动取消采纳，并补发取消采纳通知
      if (q.acceptedAnswerId === a.id) {
        q.acceptedAnswerId = null;
        q.hasAcceptedAnswer = false;
        if (q.status === "answered") q.status = "open";
        db.answers.filter((x) => x.questionId === q.id).forEach((x) => (x.isAccepted = false));
        emitAcceptanceNotifications(user, q, { id: a.id, authorId: a.author?.id }, null);
      }
    } else if (!hidden && a.hiddenAt) {
      a.hiddenAt = null;
    }
    syncCounts(q.id);
    return ok({ ...a, isAccepted: q.acceptedAnswerId === a.id, hiddenAt: a.hiddenAt ?? null, deletedAt: a.deletedAt ?? null });
  },
  restoreAnswer(user: User, answerId: string) {
    const a = db.answers.find((x) => x.id === answerId);
    if (!a) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
    const q = getQuestion(a.questionId);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
    assertQuestionAccess(user, q, "write");
    assertModerationAccess(user, q.courseId);
    a.deletedAt = null;
    syncCounts(q.id);
    return ok({ ...a, isAccepted: q.acceptedAnswerId === a.id, hiddenAt: a.hiddenAt ?? null, deletedAt: null });
  },
  hideComment(user: User, commentId: string, hidden: boolean) {
    const c = db.comments.find((x) => x.id === commentId);
    if (!c) throw new MockApiError(404, "NOT_FOUND", "追问不存在");
    assertModerationAccess(user, courseIdOfComment(c, user));
    if (hidden && !c.hiddenAt) c.hiddenAt = new Date().toISOString();
    else if (!hidden && c.hiddenAt) c.hiddenAt = null;
    syncCounts(questionIdOfComment(c));
    return ok({ ...c, hiddenAt: c.hiddenAt ?? null, deletedAt: c.deletedAt ?? null });
  },
  restoreComment(user: User, commentId: string) {
    const c = db.comments.find((x) => x.id === commentId);
    if (!c) throw new MockApiError(404, "NOT_FOUND", "追问不存在");
    assertModerationAccess(user, courseIdOfComment(c, user));
    c.deletedAt = null;
    c.deleted = false;
    syncCounts(questionIdOfComment(c));
    return ok({ ...c, hiddenAt: c.hiddenAt ?? null, deletedAt: null });
  },
  official(user: User, answerId: string, official: boolean) {
    const a = db.answers.find((x) => x.id === answerId);
    if (!a) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
    const q = getQuestion(a.questionId);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
    assertQuestionAccess(user, q, "write");
    assertCourseTeacherAccess(user, q.courseId);
    assertCourseNotArchived(q.courseId);
    a.isOfficial = official;
    return ok(a);
  },
  updateQuestion(user: User, questionId: string, patch: { title?: string; body?: string; classId?: string | null; status?: "closed" | "open" }) {
    const q = getQuestion(questionId);
    if (!q) throw new MockApiError(404, "NOT_FOUND", "问题不存在");
    assertQuestionAccess(user, q, "write");
    assertCourseNotArchived(q.courseId);
    const hasContent = patch.title !== undefined || patch.body !== undefined || patch.classId !== undefined;
    const hasStatus = patch.status !== undefined;
    // 隐藏期间任何含 status 的请求（含混入标题/正文）按 15.9 / 15.10：作者与本课老师 409，其他人已 404；须先于内容权限 403，以免老师混提交被误成 403
    if (hasStatus && q.status === "hidden") {
      throw new MockApiError(409, "INVALID_STATE", "当前状态不允许该操作");
    }
    // 改正文（含非隐藏时同时改 status）仅作者；只改 status 时作者或本课老师均可（规则第 15 条第 8、10 款，api.md §6.3）
    if (hasContent && q.author?.id !== user.id) throw new MockApiError(403, "FORBIDDEN", "老师不能改写学生正文");
    if (hasStatus) {
      if (q.author?.id !== user.id && !isCourseTeacher(user.id, q.courseId)) {
        throw new MockApiError(403, "FORBIDDEN", "无权关闭或重新打开该问题");
      }
      if (patch.status !== "closed" && patch.status !== "open") {
        throw new MockApiError(400, "VALIDATION_ERROR", "状态须为 closed 或 open");
      }
      if (patch.status === "closed") {
        q.status = "closed";
      } else {
        q.status = q.acceptedAnswerId || q.hasAcceptedAnswer ? "answered" : "open";
      }
    }
    if (patch.body !== undefined) assertMarkdownContent(patch.body);
    const changed =
      (patch.title !== undefined && patch.title !== q.title) ||
      (patch.body !== undefined && patch.body !== q.body);
    if (patch.title !== undefined) q.title = patch.title;
    if (patch.body !== undefined) q.body = patch.body;
    if (patch.classId !== undefined) {
      q.classId = patch.classId;
      q.className = db.classes.find((c) => c.id === patch.classId)?.name ?? null;
    }
    if (changed) q.editedAt = new Date().toISOString();
    q.updatedAt = new Date().toISOString();
    q.attachments = attachmentsFromMarkdown(q.body);
    return ok(q);
  },
};

export const mockAdmin = {
  search(
    user: User,
    params: { q: string; courseId?: string; classId?: string; tag?: string; page?: number; pageSize?: number; includeDeleted?: boolean },
  ): ApiSuccess<Question[]> {
    if (user.role !== "admin") throw new MockApiError(404, "NOT_FOUND", "不存在");
    const kw = (params.q ?? "").trim();
    if (!kw) throw new MockApiError(400, "INVALID_STATE", "请输入关键词");
    assertSearchRateLimit(user.id);
    const items = filterSearchQuestions(user, { ...params, q: kw, admin: true, includeDeleted: params.includeDeleted });
    const { slice, meta } = paginate(items, params.page, params.pageSize ?? 20);
    return ok(slice.map((q) => toSearchHit(q, user, kw, true)), meta);
  },
  queue(user: User, params: { courseId?: string; classId?: string; page?: number; pageSize?: number } = {}) {
    if (user.role !== "admin") throw new MockApiError(403, "FORBIDDEN", "仅管理员可访问");
    let items = db.questions.filter((q) => q.status === "open" && !q.hasAcceptedAnswer && !q.deletedAt);
    if (params.courseId) items = items.filter((q) => q.courseId === params.courseId);
    items = applyClassFilter(items, params.classId);
    items = [...items].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
    const { slice, meta } = paginate(items, params.page, params.pageSize);
    return ok(slice, meta);
  },
  stats(user: User): ApiSuccess<AdminStats> {
    if (user.role !== "admin") throw new MockApiError(403, "FORBIDDEN", "仅管理员可访问");
    return ok({
      userCount: db.users.length,
      courseCount: db.courses.filter((c) => !c.deletedAt).length,
      questionCount: db.questions.filter((q) => !q.deletedAt).length,
      // 与问题计数同一口径：只统计未隐藏且未软删的回答（api.md 未另行规定；PRD v1.0.7 第 8 条）
      answerCount: db.answers.filter(isCountable).length,
    });
  },
  users(user: User, q?: string, role?: string) {
    if (user.role !== "admin") throw new MockApiError(403, "FORBIDDEN", "仅管理员可访问");
    let items = db.users;
    if (role) items = items.filter((u) => u.role === role);
    if (q) {
      const kw = q.toLowerCase();
      items = items.filter((u) => u.email.includes(kw) || u.displayName.toLowerCase().includes(kw));
    }
    return ok(items);
  },
  courses(user: User) {
    if (user.role !== "admin") throw new MockApiError(403, "FORBIDDEN", "仅管理员可访问");
    return ok(db.courses.filter((c) => !c.deletedAt).map((c) => decorateCourse(c, { includeTeachers: true })));
  },
  hiddenOrDeleted(user: User) {
    if (user.role !== "admin") throw new MockApiError(403, "FORBIDDEN", "仅管理员可访问");
    return ok(db.questions.filter((q) => q.status === "hidden" || q.deletedAt));
  },
  createAccount(admin: User, input: { email: string; displayName: string }, role: "teacher" | "admin"): ApiSuccess<TemporaryPasswordResult> {
    if (admin.role !== "admin") throw new MockApiError(403, "FORBIDDEN", "仅管理员可访问");
    if (db.users.some((u) => u.email.toLowerCase() === input.email.toLowerCase())) {
      throw new MockApiError(409, "EMAIL_TAKEN", "该邮箱已被注册");
    }
    const password = temporaryPassword();
    const user: User = {
      id: nextId("u"),
      email: input.email.toLowerCase(),
      displayName: input.displayName,
      avatarUrl: null,
      role,
      bio: null,
      mustChangePassword: true,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    mockPasswords[user.email] = password;
    return ok({ user, temporaryPassword: password });
  },
  createCourse(admin: User, input: { name: string; description?: string; term?: string; ownerId: string }) {
    if (admin.role !== "admin") throw new MockApiError(403, "FORBIDDEN", "仅管理员可访问");
    if (!input.ownerId) throw new MockApiError(400, "VALIDATION_ERROR", "必须指定课程负责人 ownerId");
    const owner = getUser(input.ownerId);
    if (!owner || owner.role !== "teacher") {
      throw new MockApiError(403, "ADMIN_CANNOT_BE_COURSE_TEACHER", "管理员不能成为课内老师");
    }
    assertCourseFieldLengths({ name: input.name, description: input.description ?? null, term: input.term ?? null });
    if (input.description) assertMarkdownContent(input.description);
    const course: Course = {
      id: nextId("c"),
      name: input.name.trim(),
      description: input.description?.trim() ? input.description : null,
      term: input.term?.trim() ? input.term.trim() : null,
      status: "draft",
      joinCode: generateInviteCode(10),
      joinCodeExpiresAt: new Date(Date.now() + 7 * 864e5).toISOString(),
      myRole: "owner",
      ownerId: owner.id,
      studentCount: 0,
      memberCount: 1,
      questionCount: 0,
      createdById: admin.id,
      createdAt: new Date().toISOString(),
    };
    db.courses.push(course);
    db.memberships.push({ userId: owner.id, courseId: course.id, role: "teacher" });
    return ok(decorateCourse(course, { includeTeachers: true, role: "owner" }));
  },

  updateCourse(admin: User, courseId: string, input: { name?: string; description?: string | null; term?: string | null; status?: Course["status"] }) {
    if (admin.role !== "admin") throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    const course = getCourse(courseId);
    if (!course) throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    if (course.deletedAt) throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    assertCourseStatusUpdate(course, input);
    assertCourseFieldLengths(input);
    let nextName = course.name;
    if (input.name !== undefined) {
      nextName = input.name.trim();
    }
    let nextDescription = course.description;
    if (input.description !== undefined) {
      const description = input.description ?? "";
      assertMarkdownContent(description);
      nextDescription = description.trim() ? description : null;
    }
    let nextTerm = course.term;
    if (input.term !== undefined) {
      const term = (input.term ?? "").trim();
      nextTerm = term || null;
    }
    let nextStatus: Course["status"] = course.status;
    if (input.status !== undefined) nextStatus = input.status;
    course.name = nextName;
    course.description = nextDescription;
    course.term = nextTerm;
    course.status = nextStatus;
    return ok(decorateCourse(course, { includeTeachers: true }));
  },
  deleteCourse(admin: User, courseId: string) {
    if (admin.role !== "admin") throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    const course = getCourse(courseId);
    if (!course || course.deletedAt) throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    course.deletedAt = new Date().toISOString();
    course.joinCode = undefined;
    course.joinCodeExpiresAt = undefined;
    return ok(null);
  },
  removeTeacher(admin: User, courseId: string, userId: string) {
    if (admin.role !== "admin") throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    const course = getCourse(courseId);
    if (!course || course.deletedAt) throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    if (course.ownerId === userId) {
      throw new MockApiError(409, "INVALID_STATE", "不能移除课程负责人，须先转让负责权");
    }
    const idx = db.memberships.findIndex((m) => m.courseId === courseId && m.userId === userId && !m.removalKind && m.role === "teacher");
    if (idx < 0) throw new MockApiError(404, "NOT_FOUND", "课程或成员不存在");
    db.memberships.splice(idx, 1);
    return ok(null);
  },
  addTeacher(admin: User, courseId: string, input: { userId?: string; email?: string }) {
    if (admin.role !== "admin") throw new MockApiError(403, "FORBIDDEN", "仅管理员可访问");
    const row = addCoTeacherToCourse(courseId, input);
    return ok(toMember(row, admin));
  },
  createTeacher(admin: User, input: { email: string; displayName: string }) {
    return this.createAccount(admin, input, "teacher");
  },
  createAdmin(admin: User, input: { email: string; displayName: string }) {
    return this.createAccount(admin, input, "admin");
  },
  resetPassword(admin: User, userId: string): ApiSuccess<TemporaryPasswordResult> {
    if (admin.role !== "admin") throw new MockApiError(403, "FORBIDDEN", "仅管理员可访问");
    const user = getUser(userId);
    if (!user) throw new MockApiError(404, "NOT_FOUND", "用户不存在");
    const password = temporaryPassword();
    mockPasswords[user.email] = password;
    user.mustChangePassword = true;
    revokeMockAccessForUser(user.id);
    revokeAllMockRefreshForUser(user.id, db.refreshTokens);
    for (const [tok, uid] of Object.entries(db.refreshTokens)) {
      if (uid === user.id) delete db.refreshTokens[tok];
    }
    const cookie = getMockRefreshCookie();
    if (cookie && (db.refreshTokens[cookie] === user.id || isMockRefreshRevoked(cookie))) {
      clearMockRefreshCookie();
    }
    return ok({ user, temporaryPassword: password });
  },
  transfer(admin: User, courseId: string, targetUserId: string) {
    if (admin.role !== "admin") throw new MockApiError(403, "FORBIDDEN", "仅管理员可访问");
    const course = getCourse(courseId);
    if (!course || course.deletedAt) throw new MockApiError(404, "NOT_FOUND", "课程不存在");
    const target = getUser(targetUserId);
    if (!target) throw new MockApiError(404, "USER_NOT_FOUND", "未找到该老师");
    if (target.role === "admin") {
      throw new MockApiError(403, "ADMIN_CANNOT_BE_COURSE_TEACHER", "管理员不能成为课内老师");
    }
    if (courseMyRole(targetUserId, courseId) !== "teacher") {
      throw new MockApiError(409, "INVALID_STATE", "目标必须已是本课程共同授课老师");
    }
    course.ownerId = targetUserId;
    return ok(decorateCourse({ ...course, ownerId: targetUserId }, { includeTeachers: true }));
  },
  restoreAnswer(admin: User, id: string) {
    if (admin.role !== "admin") throw new MockApiError(403, "FORBIDDEN", "仅管理员可访问");
    const a = db.answers.find((x) => x.id === id);
    if (!a) throw new MockApiError(404, "NOT_FOUND", "回答不存在");
    // 后台恢复：恢复软删或取消隐藏（api.md 第 16 节）
    a.deletedAt = null;
    a.hiddenAt = null;
    syncCounts(a.questionId);
    return ok(a);
  },
  restoreComment(admin: User, id: string) {
    if (admin.role !== "admin") throw new MockApiError(403, "FORBIDDEN", "仅管理员可访问");
    const c = db.comments.find((x) => x.id === id);
    if (!c) throw new MockApiError(404, "NOT_FOUND", "评论不存在");
    c.deleted = false;
    c.deletedAt = null;
    c.hiddenAt = null;
    syncCounts(c.questionId ?? db.answers.find((x) => x.id === c.answerId)?.questionId);
    return ok(c);
  },
};

export const mockPassword = {
  change(user: User, oldPassword: string, newPassword: string) {
    const key = user.id;
    const fails = pruneWindow(passwordFailAt[key] ?? [], 15 * 60 * 1000);
    passwordFailAt[key] = fails;
    if (fails.length >= 5) {
      throw new MockApiError(429, "RATE_LIMITED", "尝试次数过多，请稍后再试", null, 15 * 60);
    }
    if (mockPasswords[user.email] !== oldPassword) {
      passwordFailAt[key] = [...fails, Date.now()];
      throw new MockApiError(400, "VALIDATION_ERROR", "原密码不正确", [
        { field: "oldPassword", message: "原密码不正确" },
      ]);
    }
    if (newPassword === oldPassword) {
      passwordFailAt[key] = [...fails, Date.now()];
      throw new MockApiError(400, "VALIDATION_ERROR", "新密码不能与原密码相同", [
        { field: "newPassword", message: "新密码不能与原密码相同" },
      ]);
    }
    if (newPassword.length < 8 || newPassword.length > 64 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      passwordFailAt[key] = [...fails, Date.now()];
      throw new MockApiError(400, "VALIDATION_ERROR", "密码须为 8–64 位且同时包含字母和数字", [
        { field: "newPassword", message: "密码须为 8–64 位且同时包含字母和数字" },
      ]);
    }
    passwordFailAt[key] = [];
    mockPasswords[user.email] = newPassword;
    user.mustChangePassword = false;
    const target = getUser(user.id);
    if (target) target.mustChangePassword = false;
    return ok(issueSession(user, { revokeOtherAccess: true }));
  },
};
