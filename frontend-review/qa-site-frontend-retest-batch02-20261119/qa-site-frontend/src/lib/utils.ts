import { clsx, type ClassValue } from "clsx";
import type { CourseRole, CourseStatus, GlobalRole, UserSummary } from "@/lib/types";
export { hasExternalImages, collectReferencedAttachmentIds, parseMarkdown } from "@/lib/external-images";
import { hasExternalImages } from "@/lib/external-images";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const now = Date.now();
  const diff = now - date.getTime();
  const sec = Math.round(diff / 1000);
  if (sec < 60) return "刚刚";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} 分钟前`;
  const hour = Math.round(min / 60);
  if (hour < 24) return `${hour} 小时前`;
  const day = Math.round(hour / 24);
  if (day < 30) return `${day} 天前`;
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  return name.slice(0, 1).toUpperCase();
}

export const ROLE_LABEL: Record<GlobalRole | string, string> = {
  student: "学生",
  teacher: "老师",
  admin: "管理员",
  owner: "课程负责人",
};

export const COURSE_ROLE_LABEL: Record<CourseRole, string> = {
  owner: "课程负责人",
  teacher: "共同授课老师",
  student: "学生",
};

export const STATUS_LABEL: Record<string, string> = {
  open: "待解决",
  answered: "已解答",
  closed: "已关闭",
  hidden: "已隐藏",
  draft: "草稿",
  active: "进行中",
  archived: "已归档",
};

export const COURSE_ARCHIVED_NOTICE = "课程已归档，只读";
export const COURSE_DRAFT_NOTICE = "课程未发布，暂不能提问/回答";
export const QUESTION_CLOSED_NOTICE = "问题已关闭，不能回答或追问";
/** 规则第 15 条第 8 款：只允许 draft→active、active→archived、archived→active */
export const COURSE_STATUS_TRANSITION_NOTICE = "课程状态只允许：草稿改为进行中、进行中改为已归档、已归档改回进行中。";

export const COURSE_STATUS_TRANSITIONS: Record<CourseStatus, CourseStatus[]> = {
  draft: ["active"],
  active: ["archived"],
  archived: ["active"],
};

/** 同状态不算迁移（archived→archived 仍由归档只放行单独取消归档的规则处理） */
export function isAllowedCourseStatusTransition(from: CourseStatus, to: CourseStatus): boolean {
  if (from === to) return true;
  return (COURSE_STATUS_TRANSITIONS[from] ?? []).includes(to);
}

/** 状态下拉：当前值 + 合法下一状态，不提供改回 draft 等非法选项 */
export function allowedCourseStatusOptions(current: CourseStatus): CourseStatus[] {
  const next = COURSE_STATUS_TRANSITIONS[current] ?? [];
  return [current, ...next.filter((s) => s !== current)];
}

export const COURSE_NAME_MIN = 2;
export const COURSE_NAME_MAX = 60;
export const COURSE_DESCRIPTION_MAX = 10000;
export const COURSE_TERM_MAX = 32;

export function charCount(s: string): number {
  return [...(s ?? "")].length;
}

export function courseFieldClientErrors(input: {
  name?: string;
  description?: string;
  term?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.name !== undefined) {
    const n = [...input.name.trim()].length;
    if (n < COURSE_NAME_MIN || n > COURSE_NAME_MAX) {
      errors.name = `课程名称须为 ${COURSE_NAME_MIN}–${COURSE_NAME_MAX} 字`;
    }
  }
  if (input.description !== undefined && charCount(input.description) > COURSE_DESCRIPTION_MAX) {
    errors.description = `简介最多 ${COURSE_DESCRIPTION_MAX} 字`;
  } else if (input.description) {
    // 与提问/回答/追问同一套：引用式图片显示修改提示（DEF-004）
    const imgErr = rejectExternalImages(input.description);
    if (imgErr) errors.description = imgErr;
  }
  if (input.term !== undefined && charCount(input.term.trim()) > COURSE_TERM_MAX) {
    errors.term = `学期最多 ${COURSE_TERM_MAX} 字`;
  }
  return errors;
}

export function firstFieldError(err: unknown, ...fields: string[]): string | null {
  // 外链图片错误按 details[0].reason 选文案，不展示 details[].message（规则第 14 条，DEF-004）
  const code = err && typeof err === "object" && "code" in err ? String((err as { code: string }).code) : "";
  if (code === "EXTERNAL_IMAGE_NOT_ALLOWED") return externalImageMessage(imageRejectReason(err));
  const map = fieldErrors(err);
  for (const f of fields) {
    if (map[f]) return map[f];
  }
  return null;
}

export function isArchivedCourse(course?: { status?: string } | null): boolean {
  return course?.status === "archived";
}

export function isDraftCourse(course?: { status?: string } | null): boolean {
  return course?.status === "draft";
}

export function isClosedQuestion(question?: { status?: string } | null): boolean {
  return question?.status === "closed";
}

/** 按当前页面场景选择 409 INVALID_STATE 文案，不解析服务端 message（规则第 15 条） */
export function invalidStateMessage(opts?: {
  course?: { status?: string } | null;
  question?: { status?: string } | null;
}): string {
  if (opts?.course?.status === "archived") return COURSE_ARCHIVED_NOTICE;
  if (opts?.course?.status === "draft") return COURSE_DRAFT_NOTICE;
  if (opts?.question?.status === "closed") return QUESTION_CLOSED_NOTICE;
  return ERROR_MESSAGES.INVALID_STATE;
}

export const NOTIFICATION_LABEL: Record<string, string> = {
  new_answer: "收到新回答",
  new_comment: "收到追问",
  answer_accepted: "回答被采纳",
  acceptance_changed: "采纳已更改",
  acceptance_revoked: "采纳已取消",
  member_removed: "已移出课程",
};

/** 按 clickable 决定是否跳转；不可点击时不得带上问题链接（api.md §12） */
export function notificationHref(n: { clickable?: boolean; payload?: { questionId?: string } }): string | undefined {
  if (n.clickable === false) return undefined;
  const qid = n.payload?.questionId;
  return qid ? `/q/${qid}` : undefined;
}

/** 不可点击时只展示打码文案，不展示标题或摘录；可点击时用标题，不附正文 */
export function notificationSummary(n: {
  clickable?: boolean;
  type?: string;
  payload?: { questionTitle?: string; message?: string; excerpt?: string | null };
}): string {
  if (n.clickable === false) return n.payload?.message || "该内容已不可访问";
  return n.payload?.questionTitle || n.payload?.message || (n.type ? NOTIFICATION_LABEL[n.type] : "") || "";
}

/** 匿名字段缺失或打码时一律显示「匿名同学」，不得抛错或露出空白作者 */
export function authorLabel(author?: UserSummary | null, isAnonymous?: boolean): string {
  if (isAnonymous || author?.isAnonymous) return "匿名同学";
  return author?.displayName ?? "用户";
}

export function isAnonymousAuthor(author?: UserSummary | null, isAnonymous?: boolean): boolean {
  return !!(isAnonymous || author?.isAnonymous);
}

export function isTeachingRole(role?: CourseRole | null): boolean {
  return role === "owner" || role === "teacher";
}

/** 规则 11：标题合法时，正文可为空，但须含图片、代码块或公式 */
export function hasRichContent(markdown: string): boolean {
  const text = markdown ?? "";
  if (/attachment:\/\//.test(text)) return true;
  if (/```/.test(text) || /~~~/.test(text)) return true;
  if (/\$\$[\s\S]+\$\$/.test(text) || /\\\([\s\S]+\\\)/.test(text) || /\\\[[\s\S]+\\\]/.test(text)) return true;
  return false;
}

export function titleLength(s: string): number {
  return [...s.trim()].length;
}

/** 外链图片校验见 @/lib/external-images（CommonMark/GFM 解析，代码节点豁免） */

export const ERROR_MESSAGES: Record<string, string> = {
  EXTERNAL_IMAGE_NOT_ALLOWED: "正文不能包含外链图片，请先上传后再用 attachment:// 引用。",
  IMAGE_UPLOAD_HINT: "正文不能包含外链图片、data: 图片或图片类 HTML 标签，请上传图片后插入。",
  IMAGE_REFERENCE_HINT:
    "正文含有引用式图片写法（如 ![文字] 或 ![文字][ref]），不允许使用。如果这里的「!」不是要插图，请把 ! 换成全角「！」、在 ! 和 [ 之间加空格，或写成 \\!；如需插图，请上传图片后插入。",
  ANONYMOUS_NOT_ALLOWED: "只有学生可以匿名提问。",
  MEMBER_REMOVED: "你已被移出该课程，请联系老师在成员管理中恢复。",
  PASSWORD_CHANGE_REQUIRED: "请先修改密码后再继续使用。",
  PIN_LIMIT_REACHED: "每门课程最多置顶 3 条。",
  ADMIN_CANNOT_BE_COURSE_TEACHER: "管理员不能成为课内老师",
  QUESTION_LOCKED: "问题已有被采纳的回答，不能删除。",
  INVALID_STATE: "当前状态不允许该操作。",
  CANNOT_ACCEPT_OWN_ANSWER: "不能采纳自己写的回答",
  ANSWER_LOCKED: "已被采纳的回答已锁定，须先取消采纳后再编辑或删除",
  CANNOT_VOTE_OWN: "不能给自己的内容点赞。",
  INVALID_CREDENTIALS: "账号或密码错误",
  INVALID_REFRESH_TOKEN: "登录已过期，请重新登录。",
  FORBIDDEN: "没有权限执行该操作。",
  NOT_FOUND: "课程或成员不存在",
  USER_NOT_FOUND: "未找到该老师",
  CONFLICT: "该老师已是本课程负责人或共同授课老师",
  RATE_LIMITED: "尝试次数过多，请稍后再试",
  INVITE_CODE_INVALID: "邀请码无效或已过期",
  ATTACHMENT_INVALID: "附件无效，请重新上传",
  ALREADY_MEMBER: "已是课程成员",
};

export function errorMessage(err: unknown, fallback = "操作失败"): string {
  const code = err && typeof err === "object" && "code" in err ? String((err as { code: string }).code) : "";
  const server = err instanceof Error ? err.message : "";
  // 外链图片：按 details.reason 选文案（产品经理 2026-11-11 裁定），不解析 message；拿不到 reason 用通用提示
  if (code === "EXTERNAL_IMAGE_NOT_ALLOWED") return externalImageMessage(imageRejectReason(err));
  if (code === "RATE_LIMITED") return rateLimitMessage(err) ?? server ?? ERROR_MESSAGES.RATE_LIMITED;
  if (code === "INVALID_CREDENTIALS") return ERROR_MESSAGES.INVALID_CREDENTIALS;
  if (code === "ADMIN_CANNOT_BE_COURSE_TEACHER") return ERROR_MESSAGES.ADMIN_CANNOT_BE_COURSE_TEACHER;
  if (code === "INVITE_CODE_INVALID") return ERROR_MESSAGES.INVITE_CODE_INVALID;
  if (code === "ATTACHMENT_INVALID") return ERROR_MESSAGES.ATTACHMENT_INVALID;
  if (code === "CANNOT_ACCEPT_OWN_ANSWER") return ERROR_MESSAGES.CANNOT_ACCEPT_OWN_ANSWER;
  if (code === "ANSWER_LOCKED") return ERROR_MESSAGES.ANSWER_LOCKED;
  // 409 INVALID_STATE：不解析服务端 message；调用处可按场景传入文案，否则用通用提示（规则第 15 条）
  if (code === "INVALID_STATE") return fallback !== "操作失败" ? fallback : ERROR_MESSAGES.INVALID_STATE;
  if (code === "NOT_FOUND") return server || ERROR_MESSAGES.NOT_FOUND;
  if (server) return server;
  if (code && ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
  return fallback;
}

export type ImageRejectReason = "EXTERNAL_URL" | "DATA_URI" | "IMAGE_REFERENCE" | "HTML_TAG";

/** 读取 400 EXTERNAL_IMAGE_NOT_ALLOWED 的 details.reason；兼容 details 为对象或数组项 */
export function imageRejectReason(err: unknown): ImageRejectReason | null {
  if (!err || typeof err !== "object" || !("details" in err)) return null;
  const d = (err as { details?: unknown }).details;
  const pick = (v: unknown) =>
    v && typeof v === "object" && "reason" in v ? String((v as { reason: unknown }).reason) : null;
  const r = Array.isArray(d) ? d.map(pick).find(Boolean) ?? null : pick(d);
  return r === "EXTERNAL_URL" || r === "DATA_URI" || r === "IMAGE_REFERENCE" || r === "HTML_TAG" ? r : null;
}

export function externalImageMessage(reason: ImageRejectReason | null): string {
  if (reason === "IMAGE_REFERENCE") return ERROR_MESSAGES.IMAGE_REFERENCE_HINT;
  if (reason) return ERROR_MESSAGES.IMAGE_UPLOAD_HINT;
  return ERROR_MESSAGES.EXTERNAL_IMAGE_NOT_ALLOWED;
}

/** 提交前整单拦截外链图片，不静默删除 */
export function rejectExternalImages(markdown: string): string | null {
  if (!hasExternalImages(markdown ?? "")) return null;
  // 规则 v1.0.7 第 14 条：引用式图片（![x][ref]、![ref][]、![ref]）一律拒绝，提示用户怎么改
  if (/!\[[^\]]*\](?!\()/.test(markdown)) return ERROR_MESSAGES.IMAGE_REFERENCE_HINT;
  return ERROR_MESSAGES.EXTERNAL_IMAGE_NOT_ALLOWED;
}

export function fieldErrors(err: unknown): Record<string, string> {
  if (!err || typeof err !== "object" || !("details" in err)) return {};
  const details = (err as { details?: { field: string; message: string }[] | null }).details;
  if (!Array.isArray(details)) return {};
  const code = "code" in err ? String((err as { code: string }).code) : "";
  const map: Record<string, string> = {};
  for (const item of details) {
    if (!item?.field) continue;
    if (code === "EXTERNAL_IMAGE_NOT_ALLOWED") {
      // 按该项 reason 选文案，不展示服务端 message（规则第 14 条，DEF-004）
      map[item.field] = externalImageMessage(imageRejectReason({ details: [item] }));
    } else if (item.message) map[item.field] = item.message;
  }
  return map;
}

export function rateLimitMessage(err: unknown, fallback = "尝试次数过多，请稍后再试"): string | null {
  const code = err && typeof err === "object" && "code" in err ? String((err as { code: string }).code) : "";
  if (code !== "RATE_LIMITED") return null;
  const retryAfter =
    err && typeof err === "object" && "retryAfter" in err
      ? Number((err as { retryAfter?: number | null }).retryAfter)
      : NaN;
  if (Number.isFinite(retryAfter) && retryAfter > 0) {
    if (retryAfter >= 60) {
      const minutes = Math.max(1, Math.ceil(retryAfter / 60));
      return `尝试次数过多，请 ${minutes} 分钟后再试`;
    }
    return `尝试次数过多，请 ${Math.ceil(retryAfter)} 秒后再试`;
  }
  const server = err instanceof Error ? err.message : "";
  return server || fallback;
}
