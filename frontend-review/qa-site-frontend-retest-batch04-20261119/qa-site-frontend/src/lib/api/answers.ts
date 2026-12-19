import type { Answer } from "@/lib/types";
import { USE_MOCK, apiFetch, currentUser, requireUser, withAuthRetry } from "@/lib/api/client";
import { mockAnswers, mockModeration } from "@/mocks/handlers";

/** includeDeleted=true（规则 v1.0.7 第 10 条）：仅本课老师可用，软删回答带 deletedAt、正文照常返回；非成员 404、本课学生 403 */
export async function listAnswers(
  questionId: string,
  sort: "createdAt" | "voteCount" = "createdAt",
  opts: { includeDeleted?: boolean } = {},
) {
  if (USE_MOCK) return withAuthRetry(() => mockAnswers.list(currentUser(), questionId, sort, opts));
  const q = (sort === "voteCount" ? "sort=voteCount:desc" : "sort=createdAt:asc") + (opts.includeDeleted ? "&includeDeleted=true" : "");
  return apiFetch<Answer[]>(`/questions/${questionId}/answers?${q}`);
}

export async function createAnswer(questionId: string, body: string) {
  if (USE_MOCK) return withAuthRetry(() => mockAnswers.create(requireUser(), questionId, body));
  return apiFetch<Answer>(`/questions/${questionId}/answers`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
}

export async function voteAnswer(id: string, voted: boolean) {
  if (USE_MOCK) return withAuthRetry(() => mockAnswers.vote(requireUser(), id, voted));
  return apiFetch<{ voted: boolean; voteCount: number }>(`/answers/${id}/vote`, {
    method: voted ? "PUT" : "DELETE",
  });
}

/** POST /answers/:id/hide | unhide（规则 v1.0.7 第 6 条；本课老师；归档 409；隐藏已采纳回答会自动取消采纳） */
export async function hideAnswer(id: string, hidden: boolean) {
  if (USE_MOCK) return withAuthRetry(() => mockModeration.hideAnswer(requireUser(), id, hidden));
  return apiFetch<Answer>(`/answers/${id}/${hidden ? "hide" : "unhide"}`, { method: "POST" });
}

/** POST /answers/:id/restore：从软删恢复（教师管理入口） */
export async function restoreAnswer(id: string) {
  if (USE_MOCK) return withAuthRetry(() => mockModeration.restoreAnswer(requireUser(), id));
  return apiFetch<Answer>(`/answers/${id}/restore`, { method: "POST" });
}

/** PATCH /answers/:id：作者编辑回答；已采纳 403 ANSWER_LOCKED；归档 409 */
export async function updateAnswer(id: string, body: string) {
  if (USE_MOCK) return withAuthRetry(() => mockAnswers.update(requireUser(), id, body));
  return apiFetch<Answer>(`/answers/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ body }),
  });
}

/** DELETE /answers/:id：作者未采纳可软删；已采纳作者 403 ANSWER_LOCKED；本课老师软删，已采纳则先取消采纳 */
export async function deleteAnswer(id: string) {
  if (USE_MOCK) return withAuthRetry(() => mockAnswers.remove(requireUser(), id));
  return apiFetch<null>(`/answers/${id}`, { method: "DELETE" });
}
