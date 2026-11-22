import type { Question, QuestionListParams, QuestionStatus } from "@/lib/types";
import { USE_MOCK, apiFetch, currentUser, requireUser, withAuthRetry } from "@/lib/api/client";
import { mockAnswers, mockModeration, mockQuestions } from "@/mocks/handlers";

/**
 * 无关键词时走 GET /questions（默认「我加入的所有课程」）。
 * 仅当 q 非空时才调用 GET /search。
 */
export async function listQuestions(params: QuestionListParams = {}) {
  const keyword = params.q?.trim();
  if (keyword) return searchQuestions({ ...params, q: keyword });
  if (USE_MOCK) {
    return withAuthRetry(() => mockQuestions.list(requireUser(), { ...params, q: undefined }));
  }
  const query = new URLSearchParams();
  if (params.courseId) query.set("courseId", params.courseId);
  if (params.classId) query.set("classId", params.classId);
  if (params.tag) query.set("tag", params.tag);
  query.set("sort", params.sort ?? "latest");
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  // 规则 v1.0.7 第 10 条：仅本课老师可用（教师管理入口传 courseId）；软删项带 deletedAt，不影响计数
  if (params.includeDeleted) query.set("includeDeleted", "true");
  // 规则 v1.0.7 第 13 条：includeDeleted 只在课程内列表 GET /courses/:courseId/questions 上支持
  if (params.includeDeleted) {
    if (!params.courseId) throw new Error("includeDeleted 需要 courseId");
    query.delete("courseId");
    const cqs = query.toString();
    return apiFetch<Question[]>(`/courses/${params.courseId}/questions${cqs ? `?${cqs}` : ""}`);
  }
  const qs = query.toString();
  return apiFetch<Question[]>(`/questions${qs ? `?${qs}` : ""}`);
}

export async function searchQuestions(params: QuestionListParams & { q: string }) {
  if (USE_MOCK) {
    return withAuthRetry(() => mockQuestions.list(requireUser(), params));
  }
  const query = new URLSearchParams();
  query.set("q", params.q);
  query.set("type", "question");
  if (params.courseId) query.set("courseId", params.courseId);
  if (params.classId) query.set("classId", params.classId);
  if (params.tag) query.set("tag", params.tag);
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  return apiFetch<Question[]>(`/search?${query.toString()}`);
}

export async function getQuestion(id: string) {
  if (USE_MOCK) return withAuthRetry(() => mockQuestions.detail(currentUser(), id));
  return apiFetch<Question>(`/questions/${id}`);
}

export async function createQuestion(input: {
  title: string;
  body: string;
  courseId: string;
  classId?: string | null;
  tagIds?: string[];
  isAnonymous?: boolean;
}) {
  if (USE_MOCK) return withAuthRetry(() => mockQuestions.create(requireUser(), input));
  return apiFetch<Question>(`/courses/${input.courseId}/questions`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function voteQuestion(id: string, voted: boolean) {
  if (USE_MOCK) return withAuthRetry(() => mockQuestions.vote(requireUser(), id, voted));
  return apiFetch<{ voted: boolean; voteCount: number }>(`/questions/${id}/vote`, {
    method: voted ? "PUT" : "DELETE",
  });
}

export async function acceptAnswer(questionId: string, answerId: string | null) {
  if (USE_MOCK) return withAuthRetry(() => mockAnswers.accept(requireUser(), questionId, answerId));
  if (answerId === null) {
    return apiFetch<{ acceptedAnswerId: string | null; status: QuestionStatus }>(
      `/questions/${questionId}/accepted-answer`,
      { method: "DELETE" },
    );
  }
  return apiFetch<{ acceptedAnswerId: string | null; status: QuestionStatus }>(
    `/questions/${questionId}/accepted-answer`,
    { method: "POST", body: JSON.stringify({ answerId }) },
  );
}


export async function updateQuestion(id: string, patch: { title?: string; body?: string; classId?: string | null; status?: "closed" | "open" }) {
  if (USE_MOCK) return withAuthRetry(() => mockModeration.updateQuestion(requireUser(), id, patch));
  return apiFetch<Question>(`/questions/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export async function pinQuestion(id: string, pinned: boolean) {
  if (USE_MOCK) return withAuthRetry(() => mockModeration.pin(requireUser(), id, pinned));
  return apiFetch<Question>(`/questions/${id}/pin`, { method: pinned ? "POST" : "DELETE" });
}

export async function hideQuestion(id: string, hidden: boolean) {
  if (USE_MOCK) return withAuthRetry(() => mockModeration.hide(requireUser(), id, hidden));
  return apiFetch<Question>(`/questions/${id}/${hidden ? "hide" : "unhide"}`, { method: "POST" });
}

export async function deleteQuestion(id: string) {
  if (USE_MOCK) return withAuthRetry(() => mockModeration.softDelete(requireUser(), id));
  return apiFetch<null>(`/questions/${id}`, { method: "DELETE" });
}

export async function restoreQuestion(id: string) {
  if (USE_MOCK) return withAuthRetry(() => mockModeration.restore(requireUser(), id));
  return apiFetch<Question>(`/questions/${id}/restore`, { method: "POST" });
}

export async function setAnswerOfficial(id: string, official: boolean) {
  if (USE_MOCK) return withAuthRetry(() => mockModeration.official(requireUser(), id, official));
  return apiFetch<import("@/lib/types").Answer>(`/answers/${id}/official`, { method: official ? "PUT" : "DELETE" });
}
