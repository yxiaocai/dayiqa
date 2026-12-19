import type { Comment } from "@/lib/types";
import { USE_MOCK, apiFetch, currentUser, requireUser, withAuthRetry } from "@/lib/api/client";
import { mockComments, mockModeration } from "@/mocks/handlers";

/** includeDeleted=true（规则 v1.0.7 第 10 条）：仅本课老师可用，软删追问带 deletedAt、正文照常返回；非成员 404、本课学生 403 */
export async function listComments(opts: { questionId?: string; answerId?: string; includeDeleted?: boolean }) {
  if (USE_MOCK) {
    return withAuthRetry(() =>
      mockComments.list(currentUser(), opts.questionId, opts.answerId, { includeDeleted: opts.includeDeleted }),
    );
  }
  const path = opts.answerId
    ? `/answers/${opts.answerId}/comments`
    : `/questions/${opts.questionId}/comments`;
  return apiFetch<Comment[]>(opts.includeDeleted ? `${path}?includeDeleted=true` : path);
}

export async function createComment(input: {
  body: string;
  questionId?: string;
  answerId?: string;
  parentId?: string | null;
}) {
  if (USE_MOCK) return withAuthRetry(() => mockComments.create(requireUser(), input));
  const path = input.answerId
    ? `/answers/${input.answerId}/comments`
    : `/questions/${input.questionId}/comments`;
  return apiFetch<Comment>(path, {
    method: "POST",
    body: JSON.stringify({ body: input.body, parentId: input.parentId ?? null }),
  });
}

/** PATCH /comments/:id：作者编辑追问；归档/关闭 409 */
export async function updateComment(id: string, body: string) {
  if (USE_MOCK) return withAuthRetry(() => mockComments.update(requireUser(), id, body));
  return apiFetch<Comment>(`/comments/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ body }),
  });
}

/** DELETE /comments/:id：作者或本课老师软删追问；归档 409 */
export async function deleteComment(id: string) {
  if (USE_MOCK) return withAuthRetry(() => mockComments.remove(requireUser(), id));
  return apiFetch<null>(`/comments/${id}`, { method: "DELETE" });
}

/** POST /comments/:id/hide | unhide（规则 v1.0.7 第 6 条；本课老师；归档 409） */
export async function hideComment(id: string, hidden: boolean) {
  if (USE_MOCK) return withAuthRetry(() => mockModeration.hideComment(requireUser(), id, hidden));
  return apiFetch<Comment>(`/comments/${id}/${hidden ? "hide" : "unhide"}`, { method: "POST" });
}

/** POST /comments/:id/restore：从软删恢复（教师管理入口） */
export async function restoreComment(id: string) {
  if (USE_MOCK) return withAuthRetry(() => mockModeration.restoreComment(requireUser(), id));
  return apiFetch<Comment>(`/comments/${id}/restore`, { method: "POST" });
}
