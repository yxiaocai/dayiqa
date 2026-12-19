"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import type { ClassGroup, Course, CourseMember, InviteCode } from "@/lib/types";
import {
  addCourseTeacher,
  createClass,
  deleteClass,
  deleteCourse,
  getCourse,
  getInviteCode,
  listClasses,
  listMembers,
  patchMember,
  removeCourseTeacher,
  removeMember,
  resetInviteCode,
  restoreMember,
  transferCourseOwner,
  updateClass,
  updateCourse,
} from "@/lib/api";
import { RoleGuard } from "@/components/RoleGuard";
import { ArchivedNotice } from "@/components/ArchivedNotice";
import { Avatar } from "@/components/Avatar";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DetailPageSkeleton } from "@/components/Skeleton";
import {
  CheckIcon,
  ChevronLeftIcon,
  CopyIcon,
  KeyIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
  UsersIcon,
} from "@/components/Icons";
import { useToast } from "@/context/ToastContext";
import {
  cn,
  COURSE_ARCHIVED_NOTICE,
  COURSE_ROLE_LABEL,
  COURSE_STATUS_TRANSITION_NOTICE,
  errorMessage,
  formatDateTime,
  isArchivedCourse,
  isTeachingRole,
  STATUS_LABEL,
} from "@/lib/utils";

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
  const toast = useToast();
  const [course, setCourse] = useState<Course | null>(null);
  const [invite, setInvite] = useState<InviteCode | null>(null);
  const [days, setDays] = useState(7);
  const [copied, setCopied] = useState(false);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [members, setMembers] = useState<CourseMember[]>([]);
  const [memberQuery, setMemberQuery] = useState("");
  const [newClass, setNewClass] = useState("");
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [editingClassName, setEditingClassName] = useState("");
  const [teacherEmail, setTeacherEmail] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone?: "danger" | "primary";
    onConfirm: () => Promise<void> | void;
  } | null>(null);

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
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchAll, apply]);

  const filteredMembers = useMemo(() => {
    const kw = memberQuery.trim().toLowerCase();
    if (!kw) return members;
    return members.filter(
      (m) =>
        (m.user.displayName ?? "").toLowerCase().includes(kw) ||
        (m.user.email ?? "").toLowerCase().includes(kw),
    );
  }, [members, memberQuery]);

  if (loading) return <DetailPageSkeleton />;
  if (!course) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-slate-500">
        {error ?? "未找到该课程"}
      </div>
    );
  }
  if (!isTeachingRole(course.myRole)) {
    return <p className="px-4 py-16 text-center text-sm text-slate-500">你不是本课任课老师。</p>;
  }

  const archived = isArchivedCourse(course);
  const draft = course.status === "draft";
  const isOwner = course.myRole === "owner";
  const coTeachers = members.filter(
    (m) => m.role === "teacher" && m.status !== "removed" && m.removalKind !== "removed",
  );

  const act = async (fn: () => Promise<unknown>, successMsg?: string, invalidFallback?: string) => {
    setError(null);
    try {
      await fn();
      await reload();
      if (successMsg) toast.success(successMsg);
    } catch (e) {
      setError(errorMessage(e, invalidFallback));
    }
  };

  const copyInvite = async () => {
    if (!invite?.code) return;
    try {
      await navigator.clipboard.writeText(invite.code);
      setCopied(true);
      toast.success("邀请码已复制到剪贴板");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.info(`邀请码：${invite.code}`);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6 sm:px-5">
      <Link
        href="/teacher"
        className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-white hover:text-indigo-700"
      >
        <ChevronLeftIcon size={15} />
        返回老师工作台
      </Link>

      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <h1 className="text-2xl font-bold tracking-tight break-words text-slate-900">{course.name}</h1>
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 text-xs font-medium",
            course.status === "active"
              ? "bg-emerald-50 text-emerald-700"
              : course.status === "archived"
                ? "bg-slate-200 text-slate-700"
                : "bg-amber-50 text-amber-700",
          )}
        >
          {STATUS_LABEL[course.status]}
        </span>
      </div>
      <p className="mt-1 text-sm text-slate-500">
        在籍学生 {course.studentCount ?? "—"} · 成员 {course.memberCount ?? "—"}
        {course.term ? ` · ${course.term}` : ""}
      </p>

      {archived && (
        <div className="mt-4">
          <ArchivedNotice />
        </div>
      )}
      {error && (
        <p className="mt-4 break-words rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      )}

      {/* 课程状态管理 */}
      {draft && isOwner && (
        <section className="mt-5 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-amber-950">草稿状态</h2>
            <p className="mt-0.5 text-sm text-amber-900">课程未发布，学生暂时无法通过邀请码加入。</p>
          </div>
          <button
            type="button"
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
            onClick={() =>
              void act(
                () => updateCourse(id, { status: "active" }),
                "课程已发布",
                COURSE_STATUS_TRANSITION_NOTICE,
              )
            }
          >
            立即发布课程
          </button>
        </section>
      )}

      {isOwner && course.status === "active" && (
        <section className="qa-card mt-5 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-900">课程归档</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              归档后前台只读，不能改回草稿；后续可随时单独取消归档。
            </p>
          </div>
          <button
            type="button"
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            onClick={() =>
              setConfirmState({
                title: "归档课程",
                message: "确认将课程归档吗？归档后该课程在前台变为只读状态。",
                confirmLabel: "确认归档",
                tone: "primary",
                onConfirm: () =>
                  act(
                    () => updateCourse(id, { status: "archived" }),
                    "课程已归档",
                    COURSE_STATUS_TRANSITION_NOTICE,
                  ),
              })
            }
          >
            归档课程
          </button>
        </section>
      )}

      {isOwner && archived && (
        <section className="mt-5 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-amber-950">取消归档</h2>
            <p className="mt-0.5 text-sm text-amber-900">
              取消归档只会把状态改回进行中，不会同时修改名称或简介。
            </p>
          </div>
          <button
            type="button"
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
            onClick={() =>
              void act(
                () => updateCourse(id, { status: "active" }),
                "已取消归档，课程恢复进行中",
                COURSE_STATUS_TRANSITION_NOTICE,
              )
            }
          >
            取消归档
          </button>
        </section>
      )}

      {/* 邀请码卡片 */}
      <section className="qa-card mt-5 p-5">
        <div className="flex items-center gap-2">
          <KeyIcon size={17} className="text-indigo-600" />
          <h2 className="font-semibold text-slate-900">学生邀请码</h2>
        </div>
        {draft && (
          <p className="mt-2 text-xs text-amber-800">提示：课程发布后，学生才可使用此邀请码加入。</p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-2 font-mono text-xl font-bold tracking-widest text-indigo-800">
            {invite?.code ?? "—"}
          </span>
          {invite?.code && (
            <button
              type="button"
              onClick={() => void copyInvite()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {copied ? <CheckIcon size={14} className="text-emerald-600" /> : <CopyIcon size={14} />}
              {copied ? "已复制" : "复制邀请码"}
            </button>
          )}
        </div>
        {invite?.expiresAt && (
          <p className="mt-2 text-xs text-slate-500">有效期至 {formatDateTime(invite.expiresAt)}</p>
        )}
        {!archived ? (
          <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3.5">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
              有效天数
              <input
                type="number"
                min={1}
                max={365}
                value={days}
                onChange={(e) => setDays(Number(e.target.value) || 7)}
                className="h-10 w-20 rounded-xl border border-slate-200 px-3 text-sm text-slate-900"
              />
            </label>
            <button
              type="button"
              className="inline-flex h-10 items-center rounded-xl bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-700"
              onClick={() =>
                void act(
                  () => resetInviteCode(id, days).then((r) => setInvite(r.data)),
                  "已重置邀请码",
                )
              }
            >
              重置邀请码
            </button>
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-500">{COURSE_ARCHIVED_NOTICE}</p>
        )}
      </section>

      {/* 班级管理 */}
      <section className="qa-card mt-5 p-5">
        <h2 className="font-semibold text-slate-900">班级管理</h2>
        {archived && <p className="mt-1 text-xs text-slate-500">{COURSE_ARCHIVED_NOTICE}</p>}
        <ul className="mt-3 divide-y divide-slate-100">
          {classes.length === 0 && (
            <li className="py-3 text-xs text-slate-400">暂无班级，可在下方添加。</li>
          )}
          {classes.map((c) => (
            <li key={c.id} className="flex min-w-0 flex-wrap items-center gap-2 py-2.5 text-sm">
              {editingClassId === c.id ? (
                <form
                  className="flex flex-1 flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = editingClassName.trim();
                    if (!trimmed) return;
                    void act(async () => {
                      await updateClass(c.id, trimmed);
                      setEditingClassId(null);
                    }, "班级名称已更新");
                  }}
                >
                  <input
                    value={editingClassName}
                    onChange={(e) => setEditingClassName(e.target.value)}
                    className="h-9 min-w-0 flex-1 rounded-lg border border-indigo-300 px-3 text-sm"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-9 items-center rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white"
                  >
                    保存
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingClassId(null)}
                    className="inline-flex h-9 items-center rounded-lg border border-slate-200 px-3 text-xs text-slate-600"
                  >
                    取消
                  </button>
                </form>
              ) : (
                <>
                  <span className="min-w-0 flex-1 font-medium break-words text-slate-800">{c.name}</span>
                  {!archived && (
                    <button
                      type="button"
                      className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                      onClick={() => {
                        setEditingClassId(c.id);
                        setEditingClassName(c.name);
                      }}
                    >
                      <PencilIcon size={12} />
                      重命名
                    </button>
                  )}
                  {!archived && (
                    <button
                      type="button"
                      className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                      onClick={() =>
                        setConfirmState({
                          title: "删除班级",
                          message: `确认删除班级「${c.name}」吗？该班级成员将变为未分班。`,
                          confirmLabel: "确认删除",
                          onConfirm: () => act(() => deleteClass(c.id), "已删除班级"),
                        })
                      }
                    >
                      <TrashIcon size={12} />
                      删除
                    </button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
        {!archived && (
          <form
            className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (newClass.trim()) {
                void act(async () => {
                  await createClass(id, newClass.trim());
                  setNewClass("");
                }, "已添加班级");
              }
            }}
          >
            <input
              value={newClass}
              onChange={(e) => setNewClass(e.target.value)}
              placeholder="输入新班级名称（例如：3 班）"
              className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3.5 text-sm"
            />
            <button
              type="submit"
              disabled={!newClass.trim()}
              className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45"
            >
              <PlusIcon size={15} />
              添加班级
            </button>
          </form>
        )}
      </section>

      {/* 共同授课老师 */}
      {isOwner && (
        <section className="qa-card mt-5 p-5">
          <h2 className="font-semibold text-slate-900">共同授课老师</h2>
          <p className="mt-1 text-xs text-slate-500">
            仅课程负责人可添加或取消共同授课老师。输入对方老师邮箱（精确匹配）。归档后仍可管理与转让负责权。
          </p>
          <form
            className="mt-3 flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              const email = teacherEmail.trim().toLowerCase();
              if (!email) return;
              void act(async () => {
                await addCourseTeacher(id, { email });
                setTeacherEmail("");
              }, "已添加共同授课老师");
            }}
          >
            <input
              type="email"
              value={teacherEmail}
              onChange={(e) => setTeacherEmail(e.target.value)}
              placeholder="输入老师邮箱"
              className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3.5 text-sm"
            />
            <button
              type="submit"
              disabled={!teacherEmail.trim()}
              className="inline-flex h-10 items-center justify-center rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-45"
            >
              添加共同授课老师
            </button>
          </form>
          <ul className="mt-3 divide-y divide-slate-100">
            {coTeachers.map((m) => (
              <li
                key={m.userId}
                className="flex min-w-0 flex-col gap-2 py-3 text-sm sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Avatar name={m.user.displayName ?? m.userId} src={m.user.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <p className="break-words font-medium text-slate-800">
                      {m.user.displayName ?? m.userId}
                    </p>
                    {m.user.email && (
                      <p className="break-all text-xs text-slate-500">{m.user.email}</p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="inline-flex h-9 items-center rounded-lg border border-indigo-200 bg-white px-3 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                    onClick={() =>
                      setConfirmState({
                        title: "转让课程负责权",
                        message: `确认将课程负责权转让给「${m.user.displayName ?? m.userId}」吗？转让后你将变为共同授课老师。`,
                        confirmLabel: "确认转让",
                        tone: "primary",
                        onConfirm: () =>
                          act(() => transferCourseOwner(id, m.userId), "已转让课程负责权"),
                      })
                    }
                  >
                    转让负责权
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-9 items-center rounded-lg border border-rose-200 bg-white px-3 text-xs font-medium text-rose-600 hover:bg-rose-50"
                    onClick={() =>
                      void act(() => removeCourseTeacher(id, m.userId), "已取消共同授课")
                    }
                  >
                    取消共同授课
                  </button>
                </div>
              </li>
            ))}
            {coTeachers.length === 0 && (
              <li className="py-3 text-xs text-slate-400">暂无共同授课老师</li>
            )}
          </ul>
        </section>
      )}

      {/* 成员管理 */}
      <section className="qa-card mt-5 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-1.5 font-semibold text-slate-900">
              <UsersIcon size={17} className="text-indigo-600" />
              课程成员 ({members.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              主动退出的学生不会出现在本列表中，须使用当前有效邀请码重新加入。
            </p>
          </div>
          <div className="relative w-full sm:w-56">
            <SearchIcon
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
              placeholder="搜索成员姓名或邮箱…"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-8 pr-3 text-xs focus:border-indigo-400 focus:bg-white"
            />
          </div>
        </div>
        {archived && (
          <p className="mt-2 text-xs text-slate-500">
            归档后仍可移出学生；调班与恢复成员为只读。
          </p>
        )}

        <ul className="mt-3 divide-y divide-slate-100">
          {filteredMembers.length === 0 && (
            <li className="py-6 text-center text-xs text-slate-400">没有匹配的成员</li>
          )}
          {filteredMembers.map((m) => {
            const removed = m.status === "removed" || m.removalKind === "removed";
            return (
              <li
                key={m.userId}
                className="flex min-w-0 flex-col gap-2 py-3 text-sm sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Avatar name={m.user.displayName ?? m.userId} src={m.user.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <p className="break-words font-medium text-slate-800">
                      {m.user.displayName ?? m.userId}
                    </p>
                    <p className="text-xs text-slate-500">
                      {COURSE_ROLE_LABEL[m.role] ?? m.role}
                      {removed && (
                        <span className="ml-1.5 rounded bg-rose-50 px-1.5 py-0.5 text-rose-700">
                          已移除
                        </span>
                      )}
                      {m.user.email ? ` · ${m.user.email}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!removed && m.role === "student" && !archived && (
                    <select
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
                      value={m.classId ?? ""}
                      onChange={(e) =>
                        void act(
                          () => patchMember(id, m.userId, { classId: e.target.value || null }),
                          "已更新学生班级",
                        )
                      }
                    >
                      <option value="">未分班</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {!removed && m.role === "student" && archived && (
                    <span className="text-xs text-slate-400">{COURSE_ARCHIVED_NOTICE}</span>
                  )}
                  {!removed && m.role === "student" && (
                    <button
                      type="button"
                      className="inline-flex h-9 items-center rounded-lg border border-rose-200 bg-white px-3 text-xs font-medium text-rose-600 hover:bg-rose-50"
                      onClick={() =>
                        void act(() => removeMember(id, m.userId), "已移出该学生")
                      }
                    >
                      移出
                    </button>
                  )}
                  {removed && !archived && (
                    <button
                      type="button"
                      className="inline-flex h-9 items-center rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700"
                      onClick={() =>
                        void act(() => restoreMember(id, m.userId), "已恢复成员身份")
                      }
                    >
                      恢复成员
                    </button>
                  )}
                  {removed && archived && (
                    <span className="text-xs text-slate-400">{COURSE_ARCHIVED_NOTICE}</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* 删除课程（危险区） */}
      {isOwner && (
        <section className="mt-5 rounded-2xl border border-rose-200/90 bg-rose-50/30 p-5">
          <h2 className="font-semibold text-rose-900">危险操作：删除课程</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            删除后学生将无法再通过邀请码加入。请输入课程名称「
            <strong className="font-semibold text-slate-900">{course.name}</strong>」以二次确认。
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="输入完整课程名称"
              className="h-10 min-w-0 flex-1 rounded-xl border border-rose-200 bg-white px-3.5 text-sm"
            />
            <button
              type="button"
              disabled={deleteConfirm !== course.name}
              className="inline-flex h-10 items-center justify-center rounded-xl bg-rose-600 px-4 text-sm font-medium text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
              onClick={() => {
                if (deleteConfirm !== course.name) return;
                setConfirmState({
                  title: "永久删除课程",
                  message: `确认删除课程「${course.name}」吗？此操作不可撤销。`,
                  confirmLabel: "确认删除",
                  onConfirm: async () => {
                    setError(null);
                    try {
                      await deleteCourse(id);
                      toast.success("课程已删除");
                      router.push("/teacher");
                    } catch (e) {
                      setError(errorMessage(e));
                    }
                  },
                });
              }}
            >
              删除课程
            </button>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={!!confirmState}
        title={confirmState?.title}
        message={confirmState?.message ?? ""}
        confirmLabel={confirmState?.confirmLabel}
        tone={confirmState?.tone ?? "danger"}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          const fn = confirmState?.onConfirm;
          setConfirmState(null);
          void fn?.();
        }}
      />
    </div>
  );
}
