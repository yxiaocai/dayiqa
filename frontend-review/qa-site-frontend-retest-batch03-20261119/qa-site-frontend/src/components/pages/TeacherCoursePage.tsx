"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import type { ClassGroup, Course, CourseMember, InviteCode } from "@/lib/types";
import {
  createClass,
  deleteClass,
  deleteCourse,
  getCourse,
  getInviteCode,
  listClasses,
  listMembers,
  patchMember,
  removeMember,
  resetInviteCode,
  restoreMember,
  addCourseTeacher,
  removeCourseTeacher,
  transferCourseOwner,
  updateClass,
  updateCourse,
} from "@/lib/api";
import { RoleGuard } from "@/components/RoleGuard";
import { ArchivedNotice } from "@/components/ArchivedNotice";
import { COURSE_ARCHIVED_NOTICE, COURSE_ROLE_LABEL, COURSE_STATUS_TRANSITION_NOTICE, errorMessage, formatDateTime, isArchivedCourse, isTeachingRole } from "@/lib/utils";

export function TeacherCoursePage() {
  return (
    <RoleGuard roles={["teacher"]} hint="仅任课老师可管理课程。">
      <CourseManage />
    </RoleGuard>
  );
}

function CourseManage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [course, setCourse] = useState<Course | null>(null);
  const [invite, setInvite] = useState<InviteCode | null>(null);
  const [days, setDays] = useState(7);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [members, setMembers] = useState<CourseMember[]>([]);
  const [newClass, setNewClass] = useState("");
  const [teacherEmail, setTeacherEmail] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);

  // 只拉数据，不 setState；初次加载与操作后刷新共用
  const fetchAll = useCallback(async () => {
    const [c, cls, mem, inv] = await Promise.all([
      getCourse(id),
      listClasses(id),
      listMembers(id, true),
      getInviteCode(id).catch(() => null),
    ]);
    return { course: c.data, classes: cls.data, members: mem.data, invite: inv?.data ?? null };
  }, [id]);

  const apply = useCallback((d: Awaited<ReturnType<typeof fetchAll>>) => {
    setCourse(d.course);
    setClasses(d.classes);
    setMembers(d.members);
    if (d.invite) setInvite(d.invite);
  }, []);

  const reload = useCallback(async () => {
    apply(await fetchAll());
  }, [apply, fetchAll]);

  useEffect(() => {
    let cancelled = false;
    fetchAll()
      .then((d) => {
        if (!cancelled) apply(d);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [fetchAll, apply]);

  if (!course) return <p className="px-4 py-16 text-sm text-slate-400">{error ?? "加载中…"}</p>;
  if (!isTeachingRole(course.myRole)) {
    return <p className="px-4 py-16 text-sm text-slate-500">你不是本课任课老师。</p>;
  }

  const archived = isArchivedCourse(course);
  const draft = course.status === "draft";
  const isOwner = course.myRole === "owner";
  const coTeachers = members.filter((m) => m.role === "teacher" && m.status !== "removed" && m.removalKind !== "removed");

  const act = async (fn: () => Promise<unknown>, invalidFallback?: string) => {
    setError(null);
    try {
      await fn();
      await reload();
    } catch (e) {
      setError(errorMessage(e, invalidFallback));
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6">
      <Link href="/teacher" className="inline-flex h-11 items-center text-xs text-slate-500">
        ← 老师工作台
      </Link>
      <h1 className="mt-3 text-2xl font-semibold break-words text-slate-900">{course.name}</h1>
      <p className="mt-1 text-sm text-slate-500">
        在籍学生 {course.studentCount ?? "—"} · 成员 {course.memberCount ?? "—"}
        {course.term ? ` · ${course.term}` : ""}
      </p>
      {archived && <div className="mt-3"><ArchivedNotice /></div>}
      {error && <p className="mt-3 break-words rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

      {draft && isOwner && (
        <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm text-amber-900">课程未发布，学生暂时无法加入</p>
          <button
            type="button"
            className="mt-3 inline-flex h-11 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white"
            onClick={() => void act(() => updateCourse(id, { status: "active" }), COURSE_STATUS_TRANSITION_NOTICE)}
          >
            发布课程
          </button>
        </section>
      )}
      {isOwner && course.status === "active" && (
        <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-semibold text-slate-900">归档课程</h2>
          <p className="mt-1 text-sm text-slate-600">归档后前台只读。不允许改回草稿。稍后可单独取消归档。</p>
          <button
            type="button"
            className="mt-3 inline-flex h-11 items-center rounded-lg border border-slate-300 px-4 text-sm"
            onClick={() => {
              if (!window.confirm("确认将课程归档？归档后该课程在前台只读。")) return;
              void act(() => updateCourse(id, { status: "archived" }), COURSE_STATUS_TRANSITION_NOTICE);
            }}
          >
            归档课程
          </button>
        </section>
      )}
      {isOwner && archived && (
        <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm text-amber-900">课程已归档。取消归档只会把状态改回进行中，不会同时修改名称或简介。</p>
          <button
            type="button"
            className="mt-3 inline-flex h-11 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white"
            onClick={() => void act(() => updateCourse(id, { status: "active" }), COURSE_STATUS_TRANSITION_NOTICE)}
          >
            取消归档
          </button>
        </section>
      )}

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold text-slate-900">邀请码</h2>
        {draft && <p className="mt-2 text-sm text-amber-800">课程未发布，学生暂时无法加入</p>}
        <p className="mt-2 break-all font-mono text-lg tracking-wide">{invite?.code ?? "—"}</p>
        {invite?.expiresAt && <p className="mt-1 text-xs text-slate-500">有效期至 {formatDateTime(invite.expiresAt)}</p>}
        {!archived ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="text-sm text-slate-600">
              有效天数
              <input type="number" min={1} value={days} onChange={(e) => setDays(Number(e.target.value) || 7)} className="ml-2 h-11 w-20 rounded-lg border px-2 text-sm" />
            </label>
            <button type="button" className="inline-flex h-11 items-center rounded-lg bg-indigo-600 px-3 text-sm text-white" onClick={() => void act(() => resetInviteCode(id, days).then((r) => setInvite(r.data)))}>
              重置邀请码
            </button>
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-500">{COURSE_ARCHIVED_NOTICE}</p>
        )}
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold text-slate-900">班级</h2>
        {archived && <p className="mt-1 text-xs text-slate-500">{COURSE_ARCHIVED_NOTICE}</p>}
        <ul className="mt-3 space-y-2">
          {classes.map((c) => (
            <li key={c.id} className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 break-words">{c.name}</span>
              {!archived && (
                <button type="button" className="inline-flex h-11 items-center px-2 text-indigo-600" onClick={() => {
                  const name = window.prompt("班级新名称", c.name);
                  if (name) void act(() => updateClass(c.id, name));
                }}>
                  重命名
                </button>
              )}
              {!archived && (
                <button type="button" className="inline-flex h-11 items-center px-2 text-rose-600" onClick={() => void act(() => deleteClass(c.id))}>
                  删除
                </button>
              )}
            </li>
          ))}
        </ul>
        {!archived && (
          <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (newClass.trim()) void act(async () => { await createClass(id, newClass.trim()); setNewClass(""); }); }}>
            <input value={newClass} onChange={(e) => setNewClass(e.target.value)} placeholder="新班级名称" className="h-11 min-w-0 flex-1 rounded-lg border px-3 text-sm" />
            <button type="submit" className="h-11 rounded-lg border px-3 text-sm">添加班级</button>
          </form>
        )}
      </section>

      {isOwner && (
        <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-semibold text-slate-900">共同授课老师</h2>
          <p className="mt-1 text-xs text-slate-500">仅课程负责人可添加或取消共同授课老师。添加时输入对方老师邮箱（精确匹配，将规范为小写）。归档后仍可管理共同授课老师与转让负责权。</p>
          <form
            className="mt-3 flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              const email = teacherEmail.trim().toLowerCase();
              if (!email) return;
              void act(async () => {
                await addCourseTeacher(id, { email });
                setTeacherEmail("");
              });
            }}
          >
            <input
              type="email"
              value={teacherEmail}
              onChange={(e) => setTeacherEmail(e.target.value)}
              placeholder="老师邮箱"
              className="h-11 min-w-0 flex-1 rounded-lg border px-3 text-sm"
            />
            <button type="submit" className="inline-flex h-11 items-center rounded-lg bg-indigo-600 px-3 text-sm text-white">
              添加共同授课老师
            </button>
          </form>
          <ul className="mt-3 space-y-2">
            {coTeachers.map((m) => (
              <li key={m.userId} className="flex min-w-0 flex-col gap-2 border-b border-slate-100 pb-2 text-sm last:border-0 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium">{m.user.displayName ?? m.userId}</p>
                  {m.user.email && <p className="break-all text-xs text-slate-500">{m.user.email}</p>}
                </div>
                <button type="button" className="inline-flex h-11 items-center text-rose-600" onClick={() => void act(() => removeCourseTeacher(id, m.userId))}>
                  取消共同授课
                </button>
                <button type="button" className="inline-flex h-11 items-center text-indigo-600" onClick={() => void act(() => transferCourseOwner(id, m.userId))}>
                  转让负责权
                </button>
              </li>
            ))}
            {coTeachers.length === 0 && (
              <li className="text-xs text-slate-400">暂无共同授课老师</li>
            )}
          </ul>
        </section>
      )}

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold text-slate-900">成员</h2>
        <p className="mt-1 text-xs text-slate-500">主动退出的学生不会出现在本列表中，须使用当前有效邀请码重新加入。</p>
        {archived && <p className="mt-1 text-xs text-slate-500">归档后仍可移出学生；调班与恢复成员{COURSE_ARCHIVED_NOTICE.replace("课程已归档，只读", "为只读")}。</p>}
        <ul className="mt-3 space-y-3">
          {members.map((m) => {
            const removed = m.status === "removed" || m.removalKind === "removed";
            return (
              <li key={m.userId} className="flex min-w-0 flex-col gap-2 border-b border-slate-100 pb-3 text-sm last:border-0 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium text-slate-800">{m.user.displayName ?? m.userId}</p>
                  <p className="text-xs text-slate-500">
                    {COURSE_ROLE_LABEL[m.role] ?? m.role}
                    {removed ? " · 已移除" : ""}
                    {m.user.email ? ` · ${m.user.email}` : ""}
                  </p>
                </div>
                {!removed && m.role === "student" && !archived && (
                  <select
                    className="h-11 rounded-lg border px-2 text-sm"
                    value={m.classId ?? ""}
                    onChange={(e) => void act(() => patchMember(id, m.userId, { classId: e.target.value || null }))}
                  >
                    <option value="">未分班</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                )}
                {!removed && m.role === "student" && archived && (
                  <span className="text-xs text-slate-400">{COURSE_ARCHIVED_NOTICE}</span>
                )}
                {!removed && m.role === "student" && (
                  <button type="button" className="inline-flex h-11 items-center text-rose-600" onClick={() => void act(() => removeMember(id, m.userId))}>
                    移出
                  </button>
                )}
                {removed && !archived && (
                  <button type="button" className="inline-flex h-11 items-center rounded-lg bg-indigo-600 px-3 text-white" onClick={() => void act(() => restoreMember(id, m.userId))}>
                    恢复成员
                  </button>
                )}
                {removed && archived && (
                  <span className="text-xs text-slate-400">{COURSE_ARCHIVED_NOTICE}</span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {isOwner && (
        <section className="mt-6 rounded-xl border border-rose-200 bg-white p-4">
          <h2 className="font-semibold text-slate-900">删除课程</h2>
          <p className="mt-1 text-sm text-slate-600">删除后学生将无法再通过邀请码加入。请输入课程名称「{course.name}」以二次确认。</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="输入课程名称以确认"
              className="h-11 min-w-0 flex-1 rounded-lg border px-3 text-sm"
            />
            <button
              type="button"
              disabled={deleteConfirm !== course.name}
              className="inline-flex h-11 items-center rounded-lg bg-rose-600 px-3 text-sm text-white disabled:opacity-40"
              onClick={() => {
                if (deleteConfirm !== course.name) return;
                if (!window.confirm(`确认删除课程「${course.name}」？此操作不可撤销。`)) return;
                void (async () => {
                  setError(null);
                  try {
                    await deleteCourse(id);
                    router.push("/teacher");
                  } catch (e) {
                    setError(errorMessage(e));
                  }
                })();
              }}
            >
              删除课程
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
