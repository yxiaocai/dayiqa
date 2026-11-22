/**
 * 提问 / 回答 / 编辑问题的本地草稿（MVP 无服务端草稿接口）。
 * 只把文本和 attachment id 写入 localStorage，禁止写入 token 或会话。
 * key 按当前登录用户 id + 页面/问题隔离。
 * 登出时只清除该用户前缀的草稿；关标签或刷新（未登出）可恢复；提交成功后清除。
 */
import { collectAttachmentIds } from "@/lib/attachment-urls";

const PREFIX = "qa-site.draft:";

export interface EditorDraft {
  title?: string;
  body: string;
  courseId?: string;
  classId?: string | null;
  attachmentIds?: string[];
  savedAt: string;
}

export function draftKey(userId: string, scope: string): string {
  return `${PREFIX}${userId}:${scope}`;
}

export function loadDraft(userId: string, scope: string): EditorDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(draftKey(userId, scope));
    if (!raw) return null;
    return JSON.parse(raw) as EditorDraft;
  } catch {
    return null;
  }
}

export function saveDraft(userId: string, scope: string, draft: Omit<EditorDraft, "savedAt" | "attachmentIds"> & { attachmentIds?: string[] }) {
  if (typeof window === "undefined") return;
  const attachmentIds = draft.attachmentIds ?? collectAttachmentIds(draft.body ?? "");
  const payload: EditorDraft = {
    title: draft.title,
    body: draft.body,
    courseId: draft.courseId,
    classId: draft.classId ?? null,
    attachmentIds,
    savedAt: new Date().toISOString(),
  };
  window.localStorage.setItem(draftKey(userId, scope), JSON.stringify(payload));
}

export function clearDraft(userId: string, scope: string) {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(draftKey(userId, scope));
}

/** 登出时清除该用户全部草稿，不影响其他用户、也不触碰会话相关存储 */
export function clearUserDrafts(userId: string) {
  if (typeof window === "undefined") return;
  const prefix = `${PREFIX}${userId}:`;
  const keys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k && k.startsWith(prefix)) keys.push(k);
  }
  keys.forEach((k) => window.localStorage.removeItem(k));
}
