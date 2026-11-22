import type { Answer, Question, User } from "@/lib/types";
import { USE_MOCK, apiFetch, requireUser, withAuthRetry } from "@/lib/api/client";
import { mockMe, mockTeacher, mockUsers } from "@/mocks/handlers";
import { patchCurrentUser } from "@/lib/session";

export async function getMe() {
  if (USE_MOCK) return withAuthRetry(() => mockUsers.me(requireUser({ allowMustChange: true })));
  return apiFetch<User>("/users/me");
}

export async function updateMe(patch: Partial<Pick<User, "displayName" | "bio" | "avatarUrl">>) {
  const res = USE_MOCK
    ? await withAuthRetry(() => mockUsers.updateMe(requireUser(), patch))
    : await apiFetch<User>("/users/me", { method: "PATCH", body: JSON.stringify(patch) });
  patchCurrentUser(res.data);
  return res;
}

export async function listMyQuestions(params: { page?: number; pageSize?: number } = {}) {
  if (USE_MOCK) return withAuthRetry(() => mockMe.questions(requireUser(), params));
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  const qs = query.toString();
  return apiFetch<Question[]>(`/users/me/questions${qs ? `?${qs}` : ""}`);
}

export async function listMyAnswers(params: { page?: number; pageSize?: number } = {}) {
  if (USE_MOCK) return withAuthRetry(() => mockMe.answers(requireUser(), params));
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  const qs = query.toString();
  return apiFetch<Answer[]>(`/users/me/answers${qs ? `?${qs}` : ""}`);
}

export async function getTeacherQueue(
  params: { courseId?: string; classId?: string; page?: number; pageSize?: number } = {},
) {
  if (USE_MOCK) return withAuthRetry(() => mockTeacher.queue(requireUser(), params));
  const query = new URLSearchParams();
  if (params.courseId) query.set("courseId", params.courseId);
  if (params.classId) query.set("classId", params.classId);
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  const qs = query.toString();
  return apiFetch<Question[]>(`/teacher/queue${qs ? `?${qs}` : ""}`);
}
