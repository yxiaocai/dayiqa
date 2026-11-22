import type { AdminStats, Course, Question, TemporaryPasswordResult, User } from "@/lib/types";
import { USE_MOCK, apiFetch, requireUser, withAuthRetry } from "@/lib/api/client";
import { mockAdmin, mockModeration } from "@/mocks/handlers";

/** GET /admin/search：全站搜标题和正文；可含隐藏，软删需 includeDeleted=true；作者真名可见 */
export async function adminSearch(params: {
  q: string;
  courseId?: string;
  classId?: string;
  tag?: string;
  page?: number;
  pageSize?: number;
  includeDeleted?: boolean;
}) {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.search(requireUser(), params));
  const query = new URLSearchParams();
  query.set("q", params.q);
  if (params.courseId) query.set("courseId", params.courseId);
  if (params.classId) query.set("classId", params.classId);
  if (params.tag) query.set("tag", params.tag);
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  if (params.includeDeleted) query.set("includeDeleted", "true");
  return apiFetch<Question[]>(`/admin/search?${query.toString()}`);
}

export async function getAdminStats() {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.stats(requireUser()));
  return apiFetch<AdminStats>("/admin/stats");
}

export async function getAdminQuestionQueue(
  params: { courseId?: string; classId?: string; page?: number; pageSize?: number } = {},
) {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.queue(requireUser(), params));
  const query = new URLSearchParams();
  if (params.courseId) query.set("courseId", params.courseId);
  if (params.classId) query.set("classId", params.classId);
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  const qs = query.toString();
  return apiFetch<Question[]>(`/admin/question-queue${qs ? `?${qs}` : ""}`);
}

export async function listAdminUsers(params: { q?: string; role?: string } = {}) {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.users(requireUser(), params.q, params.role));
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.role) query.set("role", params.role);
  const qs = query.toString();
  return apiFetch<User[]>(`/admin/users${qs ? `?${qs}` : ""}`);
}

export async function createTeacherAccount(input: { email: string; displayName: string }) {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.createTeacher(requireUser(), input));
  return apiFetch<TemporaryPasswordResult>("/admin/teachers", { method: "POST", body: JSON.stringify(input) });
}

export async function createAdminAccount(input: { email: string; displayName: string }) {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.createAdmin(requireUser(), input));
  return apiFetch<TemporaryPasswordResult>("/admin/admins", { method: "POST", body: JSON.stringify(input) });
}

export async function resetUserPassword(userId: string) {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.resetPassword(requireUser(), userId));
  return apiFetch<TemporaryPasswordResult>(`/admin/users/${userId}/reset-password`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function listAdminCourses() {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.courses(requireUser()));
  return apiFetch<Course[]>("/admin/courses");
}

export async function adminTransferOwner(courseId: string, userId: string) {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.transfer(requireUser(), courseId, userId));
  return apiFetch<Course>(`/admin/courses/${courseId}/owner/transfer`, {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
}

export async function listAdminContent() {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.hiddenOrDeleted(requireUser()));
  return apiFetch<Question[]>("/admin/questions?status=hidden");
}

export async function adminRestoreQuestion(id: string) {
  if (USE_MOCK) return withAuthRetry(() => mockModeration.restore(requireUser(), id));
  return apiFetch<Question>(`/admin/questions/${id}/restore`, { method: "POST" });
}

export async function adminRestoreAnswer(id: string) {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.restoreAnswer(requireUser(), id));
  return apiFetch(`/admin/answers/${id}/restore`, { method: "POST" });
}

export async function adminRestoreComment(id: string) {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.restoreComment(requireUser(), id));
  return apiFetch(`/admin/comments/${id}/restore`, { method: "POST" });
}

export async function createAdminCourse(input: { name: string; description?: string; term?: string; ownerId: string }) {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.createCourse(requireUser(), input));
  return apiFetch<Course>("/admin/courses", { method: "POST", body: JSON.stringify(input) });
}

export async function updateAdminCourse(
  courseId: string,
  input: { name?: string; description?: string | null; term?: string | null; status?: Course["status"] },
) {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.updateCourse(requireUser(), courseId, input));
  return apiFetch<Course>(`/admin/courses/${courseId}`, { method: "PATCH", body: JSON.stringify(input) });
}

export async function addAdminCourseTeacher(courseId: string, input: { email?: string; userId?: string }) {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.addTeacher(requireUser(), courseId, input));
  return apiFetch(`/admin/courses/${courseId}/teachers`, { method: "POST", body: JSON.stringify(input) });
}

export async function deleteAdminCourse(courseId: string) {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.deleteCourse(requireUser(), courseId));
  return apiFetch<null>(`/admin/courses/${courseId}`, { method: "DELETE" });
}

export async function removeAdminCourseTeacher(courseId: string, userId: string) {
  if (USE_MOCK) return withAuthRetry(() => mockAdmin.removeTeacher(requireUser(), courseId, userId));
  return apiFetch<null>(`/admin/courses/${courseId}/teachers/${userId}`, { method: "DELETE" });
}
