import type { ClassGroup, Course, CourseMember, InviteCode, Tag } from "@/lib/types";
import { USE_MOCK, apiFetch, requireUser, withAuthRetry } from "@/lib/api/client";
import { mockCourses, mockInvite, mockMembers } from "@/mocks/handlers";

export async function listCourses() {
  if (USE_MOCK) return withAuthRetry(() => mockCourses.list(requireUser()));
  return apiFetch<Course[]>("/courses");
}

export async function getCourse(id: string) {
  if (USE_MOCK) return withAuthRetry(() => mockCourses.detail(requireUser(), id));
  return apiFetch<Course>(`/courses/${id}`);
}

export async function listClasses(courseId: string) {
  if (USE_MOCK) return withAuthRetry(() => mockCourses.classes(courseId));
  return apiFetch<ClassGroup[]>(`/courses/${courseId}/classes`);
}

export async function createClass(courseId: string, name: string) {
  if (USE_MOCK) return withAuthRetry(() => mockCourses.createClass(requireUser(), courseId, name));
  return apiFetch<ClassGroup>(`/courses/${courseId}/classes`, { method: "POST", body: JSON.stringify({ name }) });
}

export async function updateClass(classId: string, name: string) {
  if (USE_MOCK) return withAuthRetry(() => mockCourses.updateClass(requireUser(), classId, name));
  return apiFetch<ClassGroup>(`/classes/${classId}`, { method: "PATCH", body: JSON.stringify({ name }) });
}

export async function deleteClass(classId: string) {
  if (USE_MOCK) return withAuthRetry(() => mockCourses.deleteClass(requireUser(), classId));
  return apiFetch<null>(`/classes/${classId}`, { method: "DELETE" });
}

export async function listTags(courseId: string) {
  if (USE_MOCK) return withAuthRetry(() => mockCourses.tags(courseId));
  return apiFetch<Tag[]>(`/courses/${courseId}/tags`);
}

export async function createCourse(input: { name: string; description?: string; term?: string }) {
  if (USE_MOCK) return withAuthRetry(() => mockCourses.create(requireUser(), input));
  return apiFetch<Course>("/courses", { method: "POST", body: JSON.stringify(input) });
}

export async function transferCourseOwner(courseId: string, userId: string) {
  if (USE_MOCK) return withAuthRetry(() => mockCourses.transfer(requireUser(), courseId, userId));
  return apiFetch<Course>(`/courses/${courseId}/owner/transfer`, { method: "POST", body: JSON.stringify({ userId }) });
}

export async function joinCourse(inviteCode: string) {
  if (USE_MOCK) return withAuthRetry(() => mockInvite.join(requireUser(), inviteCode));
  return apiFetch<Course>("/courses/join", { method: "POST", body: JSON.stringify({ inviteCode }) });
}

export async function getInviteCode(courseId: string) {
  if (USE_MOCK) return withAuthRetry(() => mockInvite.get(requireUser(), courseId));
  return apiFetch<InviteCode>(`/courses/${courseId}/invite-code`);
}

export async function resetInviteCode(courseId: string, expiresInDays = 7) {
  if (USE_MOCK) return withAuthRetry(() => mockInvite.reset(requireUser(), courseId, expiresInDays));
  return apiFetch<InviteCode>(`/courses/${courseId}/invite-code/reset`, {
    method: "POST",
    body: JSON.stringify({ expiresInDays }),
  });
}

export async function listMembers(courseId: string, includeRemoved = false) {
  if (USE_MOCK) return withAuthRetry(() => mockMembers.list(requireUser(), courseId, includeRemoved));
  const qs = includeRemoved ? "?includeRemoved=true" : "";
  return apiFetch<CourseMember[]>(`/courses/${courseId}/members${qs}`);
}

export async function restoreMember(courseId: string, userId: string) {
  if (USE_MOCK) return withAuthRetry(() => mockMembers.restore(requireUser(), courseId, userId));
  return apiFetch<CourseMember>(`/courses/${courseId}/members/${userId}/restore`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function removeMember(courseId: string, userId: string) {
  if (USE_MOCK) return withAuthRetry(() => mockMembers.remove(requireUser(), courseId, userId));
  return apiFetch<null>(`/courses/${courseId}/members/${userId}`, { method: "DELETE" });
}

/** 学生主动退出：DELETE /courses/:id/members/:userId（自己），不发 member_removed，旧通知读取时打码 */
export async function leaveCourse(courseId: string) {
  const me = requireUser();
  if (USE_MOCK) return withAuthRetry(() => mockMembers.remove(me, courseId, me.id));
  return apiFetch<null>(`/courses/${courseId}/members/${me.id}`, { method: "DELETE" });
}

export async function patchMember(courseId: string, userId: string, patch: { classId?: string | null }) {
  if (USE_MOCK) return withAuthRetry(() => mockMembers.patch(requireUser(), courseId, userId, patch));
  return apiFetch<CourseMember>(`/courses/${courseId}/members/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function addCourseTeacher(courseId: string, input: { email?: string; userId?: string }) {
  if (USE_MOCK) return withAuthRetry(() => mockCourses.addTeacher(requireUser(), courseId, input));
  return apiFetch<CourseMember>(`/courses/${courseId}/teachers`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function removeCourseTeacher(courseId: string, userId: string) {
  if (USE_MOCK) return withAuthRetry(() => mockCourses.removeTeacher(requireUser(), courseId, userId));
  return apiFetch<null>(`/courses/${courseId}/teachers/${userId}`, { method: "DELETE" });
}

export async function updateCourse(
  courseId: string,
  input: { name?: string; description?: string | null; term?: string | null; status?: Course["status"] },
) {
  if (USE_MOCK) return withAuthRetry(() => mockCourses.update(requireUser(), courseId, input));
  return apiFetch<Course>(`/courses/${courseId}`, { method: "PATCH", body: JSON.stringify(input) });
}

export async function deleteCourse(courseId: string) {
  if (USE_MOCK) return withAuthRetry(() => mockCourses.remove(requireUser(), courseId));
  return apiFetch<null>(`/courses/${courseId}`, { method: "DELETE" });
}
