"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { AdminStats, Course, Question, TemporaryPasswordResult, User } from "@/lib/types";
import {
  addAdminCourseTeacher,
  adminRestoreQuestion,
  adminTransferOwner,
  createAdminAccount,
  createAdminCourse,
  deleteAdminCourse,
  removeAdminCourseTeacher,
  updateAdminCourse,
  createTeacherAccount,
  getAdminQuestionQueue,
  getAdminStats,
  listAdminContent,
  listAdminCourses,
  listAdminUsers,
  resetUserPassword,
} from "@/lib/api";
import { useCourseClasses } from "@/hooks/useCourseClasses";
import { ArchivedNotice } from "@/components/ArchivedNotice";
import { RoleGuard } from "@/components/RoleGuard";
import { CourseSelector } from "@/components/CourseSelector";
import { QuestionCard } from "@/components/QuestionCard";
import { CharCounter } from "@/components/CharCounter";
import {
  COURSE_ARCHIVED_NOTICE,
  COURSE_DESCRIPTION_MAX,
  COURSE_STATUS_TRANSITION_NOTICE,
  COURSE_TERM_MAX,
  ROLE_LABEL,
  STATUS_LABEL,
  allowedCourseStatusOptions,
  courseFieldClientErrors,
  errorMessage,
  fieldErrors,
  firstFieldError,
  rejectExternalImages,
} from "@/lib/utils";

export function AdminHomePage() {
  return (
    <RoleGuard roles={["admin"]} hint="管理后台仅对管理员开放。">
      <AdminHome />
    </RoleGuard>
  );
}

function AdminHome() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState("");
  const [classId, setClassId] = useState("");
  const classes = useCourseClasses(courseId);
  const [queue, setQueue] = useState<Question[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getAdminStats().then((r) => setStats(r.data)).catch((e: Error) => setError(errorMessage(e)));
    void listAdminCourses().then((r) => setCourses(r.data)).catch(() => undefined);
  }, []);
  useEffect(() => {
    void getAdminQuestionQueue({ courseId: courseId || undefined, classId: classId || undefined })
      .then((r) => setQueue(r.data))
      .catch((e: Error) => setError(errorMessage(e)));
  }, [courseId, classId]);

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6">
      <h1 className="text-2xl font-semibold text-slate-900">管理后台</h1>
      <p className="mt-1 text-sm text-slate-500">全站汇总不含正文。队列走 /admin/question-queue，不调用老师工作台接口。</p>
      <nav className="mt-4 flex flex-wrap gap-2 text-sm">
        <Link href="/admin/users" className="inline-flex h-11 items-center rounded-lg border px-3">用户</Link>
        <Link href="/admin/courses" className="inline-flex h-11 items-center rounded-lg border px-3">课程</Link>
        <Link href="/admin/content" className="inline-flex h-11 items-center rounded-lg border px-3">内容恢复</Link>
      </nav>
      {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
      {stats && (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["用户", stats.userCount],
            ["课程", stats.courseCount],
            ["问题", stats.questionCount],
            ["回答", stats.answerCount],
          ].map(([k, v]) => (
            <div key={String(k)} className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">{k}</p>
              <p className="mt-1 text-2xl font-semibold">{v}</p>
            </div>
          ))}
        </div>
      )}
      <h2 className="mt-8 text-lg font-semibold">全站未解决队列</h2>
      <div className="mt-3 rounded-xl border bg-white p-3">
        <CourseSelector courses={courses} classes={classes} courseId={courseId} classId={classId} onCourseChange={(id) => { setCourseId(id); setClassId(""); }} onClassChange={setClassId} />
      </div>
      <div className="mt-3 space-y-3">
        {queue.length === 0 && <p className="text-sm text-slate-500">没有未解决问题。</p>}
        {queue.map((q) => <QuestionCard key={q.id} question={q} />)}
      </div>
    </div>
  );
}

export function AdminUsersPage() {
  return (
    <RoleGuard roles={["admin"]} hint="仅管理员可管理用户。">
      <AdminUsers />
    </RoleGuard>
  );
}

function TempPasswordModal({ result, onClose }: { result: TemporaryPasswordResult; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div className="w-full max-w-md rounded-xl bg-white p-5">
        <h3 className="font-semibold text-slate-900">临时密码（只显示一次）</h3>
        <p className="mt-2 text-sm text-slate-600">关闭后将无法再次查看，请立即复制并交给 {result.user.displayName}（{result.user.email}）。</p>
        <p className="mt-3 break-all rounded-lg bg-slate-100 px-3 py-2 font-mono text-sm">{result.temporaryPassword}</p>
        <div className="mt-4 flex gap-2">
          <button type="button" className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-indigo-600 text-sm text-white" onClick={async () => { await navigator.clipboard.writeText(result.temporaryPassword); setCopied(true); }}>
            {copied ? "已复制" : "复制"}
          </button>
          <button type="button" className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border text-sm" onClick={onClose}>
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}

function AdminUsers() {
  const [users, setUsers] = useState<User[]>([]);
  const [q, setQ] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [kind, setKind] = useState<"teacher" | "admin">("teacher");
  const [temp, setTemp] = useState<TemporaryPasswordResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = () => void listAdminUsers({ q: q || undefined }).then((r) => setUsers(r.data));
  // 仅在挂载时加载一次；搜索由表单提交触发 reload
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, []);

  return (
    <div className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6">
      <Link href="/admin" className="inline-flex h-11 items-center text-xs text-slate-500">← 管理后台</Link>
      <h1 className="mt-3 text-2xl font-semibold">用户</h1>
      {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
      <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); reload(); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索邮箱或姓名" className="h-11 min-w-0 flex-1 rounded-lg border px-3 text-sm" />
        <button type="submit" className="h-11 rounded-lg border px-3 text-sm">搜索</button>
      </form>
      <form className="mt-4 space-y-2 rounded-xl border bg-white p-4" onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        try {
          const res = kind === "teacher" ? await createTeacherAccount({ email, displayName }) : await createAdminAccount({ email, displayName });
          setTemp(res.data);
          setEmail("");
          setDisplayName("");
          reload();
        } catch (err) { setError(errorMessage(err)); }
      }}>
        <h2 className="font-semibold">开通账号</h2>
        <div className="flex gap-2">
          <button type="button" className={`h-11 rounded-lg px-3 text-sm ${kind === "teacher" ? "bg-indigo-600 text-white" : "border"}`} onClick={() => setKind("teacher")}>老师</button>
          <button type="button" className={`h-11 rounded-lg px-3 text-sm ${kind === "admin" ? "bg-indigo-600 text-white" : "border"}`} onClick={() => setKind("admin")}>管理员</button>
        </div>
        <input required type="email" placeholder="邮箱" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 w-full rounded-lg border px-3 text-sm" />
        <input required placeholder="显示名" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="h-11 w-full rounded-lg border px-3 text-sm" />
        <button type="submit" className="h-11 rounded-lg bg-indigo-600 px-3 text-sm text-white">创建并生成临时密码</button>
      </form>
      <ul className="mt-4 space-y-2">
        {users.map((u) => (
          <li key={u.id} className="flex min-w-0 flex-col gap-2 rounded-xl border bg-white p-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="break-words font-medium">{u.displayName}</p>
              <p className="break-all text-xs text-slate-500">{u.email} · {ROLE_LABEL[u.role]}{u.mustChangePassword ? " · 须改密" : ""}</p>
            </div>
            <button type="button" className="inline-flex h-11 items-center rounded-lg border px-3 text-sm" onClick={async () => {
              setError(null);
              try { setTemp((await resetUserPassword(u.id)).data); reload(); } catch (e) { setError(errorMessage(e)); }
            }}>
              重置密码
            </button>
          </li>
        ))}
      </ul>
      {temp && <TempPasswordModal result={temp} onClose={() => setTemp(null)} />}
    </div>
  );
}

export function AdminCoursesPage() {
  return (
    <RoleGuard roles={["admin"]} hint="仅管理员可管理全站课程。">
      <AdminCourses />
    </RoleGuard>
  );
}

function AdminCourses() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [teachers, setTeachers] = useState<User[]>([]);
  const [name, setName] = useState("");
  const [term, setTerm] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [addEmails, setAddEmails] = useState<Record<string, string>>({});
  const [deleteConfirms, setDeleteConfirms] = useState<Record<string, string>>({});
  const [fields, setFields] = useState<Record<string, string>>({});

  const reload = () => void listAdminCourses().then((r) => setCourses(r.data));
  useEffect(() => {
    reload();
    void listAdminUsers({ role: "teacher" }).then((r) => {
      const onlyTeachers = r.data.filter((u) => u.role === "teacher");
      setTeachers(onlyTeachers);
      if (onlyTeachers[0]) setOwnerId(onlyTeachers[0].id);
    });
  }, []);

  return (
    <div className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6">
      <Link href="/admin" className="inline-flex h-11 items-center text-xs text-slate-500">← 管理后台</Link>
      <h1 className="mt-3 text-2xl font-semibold">全站课程</h1>
      <p className="mt-1 text-sm text-slate-500">管理员通过 POST /admin/courses 开课，必须指定一位已有老师为负责人，不能把自己设为课内老师。</p>
      {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
      <form className="mt-4 space-y-2 rounded-xl border bg-white p-4" onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (!ownerId) { setError("必须指定课程负责人"); return; }
        const client = courseFieldClientErrors({ name, description, term });
        setFields(client);
        if (Object.keys(client).length) {
          setError(Object.values(client)[0]);
          return;
        }
        try {
          await createAdminCourse({ name, term, description, ownerId });
          setName(""); setDescription("");
          setFields({});
          reload();
        } catch (err) {
          setFields(fieldErrors(err));
          setError(firstFieldError(err, "name", "description", "term") || errorMessage(err));
        }
      }}>
        <h2 className="font-semibold">后台开课</h2>
        <input required placeholder="课程名称" value={name} onChange={(e) => setName(e.target.value)} className="h-11 w-full rounded-lg border px-3 text-sm" />
        {fields.name && <p className="text-xs text-rose-600">{fields.name}</p>}
        <label className="block text-xs text-slate-600">
          <span className="flex items-center justify-between">学期 <CharCounter value={term} max={COURSE_TERM_MAX} /></span>
          <input placeholder="学期" value={term} onChange={(e) => setTerm(e.target.value)} className="mt-1 h-11 w-full rounded-lg border px-3 text-sm" />
        </label>
        {fields.term && <p className="text-xs text-rose-600">{fields.term}</p>}
        <label className="block text-xs text-slate-600">
          <span className="flex items-center justify-between">简介 <CharCounter value={description} max={COURSE_DESCRIPTION_MAX} /></span>
          <textarea placeholder="简介" value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" rows={2} />
        </label>
        {fields.description && <p className="text-xs text-rose-600">{fields.description}</p>}
        <label className="block text-xs text-slate-600">
          负责人（全局老师）
          <select required value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="mt-1 h-11 w-full rounded-lg border px-3 text-sm">
            <option value="">请选择老师</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.displayName}（{t.email}）</option>)}
          </select>
        </label>
        <button type="submit" className="h-11 rounded-lg bg-indigo-600 px-3 text-sm text-white">创建课程</button>
      </form>
      <ul className="mt-4 space-y-2">
        {courses.map((c) => (
          <li key={c.id} className="rounded-xl border bg-white p-3">
            <p className="font-medium break-words">{c.name}{c.deletedAt ? "（已删除）" : ""}</p>
            <p className="text-xs text-slate-500">负责人 {c.ownerId ?? "—"} · {c.term ?? "无学期"} · {STATUS_LABEL[c.status] ?? c.status} · 在籍学生 {c.studentCount ?? "—"} · 成员 {c.memberCount ?? "—"}</p>
            <AdminCourseEditForm course={c} onSaved={reload} onError={setError} />
            <form className="mt-2 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => {
              e.preventDefault();
              const email = (addEmails[c.id] ?? "").trim().toLowerCase();
              if (!email) return;
              setError(null);
              void addAdminCourseTeacher(c.id, { email })
                .then(() => {
                  setAddEmails((prev) => ({ ...prev, [c.id]: "" }));
                  reload();
                })
                .catch((err: Error) => setError(errorMessage(err)));
            }}>
              <input
                type="email"
                value={addEmails[c.id] ?? ""}
                onChange={(e) => setAddEmails((prev) => ({ ...prev, [c.id]: e.target.value }))}
                placeholder="添加共同授课老师（邮箱）"
                className="h-11 min-w-0 flex-1 rounded-lg border px-3 text-sm"
              />
              <button type="submit" className="inline-flex h-11 items-center rounded-lg border px-3 text-sm">添加</button>
            </form>
            {(c.teachers ?? []).length > 0 && (
              <div className="mt-3 space-y-2">
                <p className="text-xs font-medium text-slate-700">共同授课老师</p>
                <ul className="space-y-2">
                  {(c.teachers ?? []).map((t) => (
                    <li key={t.id} className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
                      <span className="min-w-0 flex-1 break-words text-sm">{t.displayName}{t.email ? ` · ${t.email}` : ""}</span>
                      <button
                        type="button"
                        className="inline-flex h-11 items-center rounded-lg border px-3 text-sm text-rose-600"
                        onClick={() => {
                          if (!window.confirm(`确认移除共同授课老师「${t.displayName}」？`)) return;
                          setError(null);
                          void removeAdminCourseTeacher(c.id, t.id).then(reload).catch((err: Error) => setError(errorMessage(err)));
                        }}
                      >
                        移除共同授课老师
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {c.ownerId && teachers.filter((t) => t.id !== c.ownerId && t.role === "teacher").length > 0 && (
              <label className="mt-2 block text-xs text-slate-600">
                转让给共同授课老师（须已是本课教师，失败时会提示）
                <select className="mt-1 h-11 w-full rounded-lg border px-3 text-sm" defaultValue="" onChange={(e) => {
                  const uid = e.target.value;
                  if (uid) void adminTransferOwner(c.id, uid).then(reload).catch((err: Error) => setError(errorMessage(err)));
                }}>
                  <option value="">选择老师</option>
                  {teachers.map((t) => <option key={t.id} value={t.id}>{t.displayName}</option>)}
                </select>
              </label>
            )}
            {!c.deletedAt && (
              <div className="mt-3 space-y-2 rounded-lg border border-rose-200 p-3">
                <p className="text-xs text-slate-600">删除课程须二次确认：请输入课程名称「{c.name}」。</p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={deleteConfirms[c.id] ?? ""}
                    onChange={(e) => setDeleteConfirms((prev) => ({ ...prev, [c.id]: e.target.value }))}
                    placeholder="输入课程名称以确认"
                    className="h-11 min-w-0 flex-1 rounded-lg border px-3 text-sm"
                  />
                  <button
                    type="button"
                    disabled={(deleteConfirms[c.id] ?? "") !== c.name}
                    className="inline-flex h-11 items-center rounded-lg bg-rose-600 px-3 text-sm text-white disabled:opacity-40"
                    onClick={() => {
                      if ((deleteConfirms[c.id] ?? "") !== c.name) return;
                      if (!window.confirm(`确认删除课程「${c.name}」？此操作不可撤销。`)) return;
                      setError(null);
                      void deleteAdminCourse(c.id)
                        .then(() => {
                          setDeleteConfirms((prev) => ({ ...prev, [c.id]: "" }));
                          reload();
                        })
                        .catch((err: Error) => setError(errorMessage(err)));
                    }}
                  >
                    删除课程
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AdminContentPage() {
  return (
    <RoleGuard roles={["admin"]} hint="仅管理员可恢复全站内容。">
      <AdminContent />
    </RoleGuard>
  );
}

function AdminContent() {
  const [items, setItems] = useState<Question[]>([]);
  const [error, setError] = useState<string | null>(null);
  const reload = () => void listAdminContent().then((r) => setItems(r.data)).catch((e: Error) => setError(errorMessage(e)));
  useEffect(() => { reload(); }, []);
  return (
    <div className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6">
      <Link href="/admin" className="inline-flex h-11 items-center text-xs text-slate-500">← 管理后台</Link>
      <h1 className="mt-3 text-2xl font-semibold">内容恢复</h1>
      {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
      <div className="mt-4 space-y-3">
        {items.length === 0 && <p className="text-sm text-slate-500">没有已隐藏或已软删的问题。</p>}
        {items.map((q) => (
          <div key={q.id} className="space-y-2">
            <QuestionCard question={q} />
            <button type="button" className="inline-flex h-11 items-center rounded-lg border px-3 text-sm" onClick={() => void adminRestoreQuestion(q.id).then(reload).catch((e: Error) => setError(errorMessage(e)))}>
              恢复
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}


function AdminCourseEditForm({
  course,
  onSaved,
  onError,
}: {
  course: Course;
  onSaved: () => void;
  onError: (msg: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(course.name);
  const [description, setDescription] = useState(course.description ?? "");
  const [term, setTerm] = useState(course.term ?? "");
  const [status, setStatus] = useState(course.status);
  const [localError, setLocalError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const locked = course.status === "archived";

  const sync = () => {
    setName(course.name);
    setDescription(course.description ?? "");
    setTerm(course.term ?? "");
    setStatus(course.status);
    setLocalError(null);
    setFields({});
  };

  return (
    <div className="mt-2">
      <button
        type="button"
        className="inline-flex h-11 items-center rounded-lg border px-3 text-sm"
        onClick={() => {
          if (!open) sync();
          setOpen((v) => !v);
        }}
      >
        {open ? "收起编辑" : "编辑课程"}
      </button>
      {open && (
        <form
          className="mt-2 space-y-2 rounded-lg border bg-slate-50 p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setLocalError(null);
            setFields({});
            onError(null);
            if (locked) {
              setLocalError(COURSE_ARCHIVED_NOTICE);
              return;
            }
            const client = courseFieldClientErrors({ name, description, term });
            if (Object.keys(client).length) {
              setFields(client);
              setLocalError(Object.values(client)[0]);
              return;
            }
            const imageErr = rejectExternalImages(description);
            if (imageErr) {
              setLocalError(imageErr);
              return;
            }
            if (status === "archived" && !locked) {
              if (!window.confirm("确认将课程归档？归档后该课程在前台只读。")) return;
            }
            setPending(true);
            try {
              await updateAdminCourse(course.id, {
                name,
                description,
                term: term.trim() ? term.trim() : null,
                status,
              });
              setOpen(false);
              onSaved();
            } catch (err) {
              const mapped = fieldErrors(err);
              setFields(mapped);
              const msg = firstFieldError(err, "name", "description", "term") || errorMessage(err, status !== course.status ? COURSE_STATUS_TRANSITION_NOTICE : COURSE_ARCHIVED_NOTICE);
              setLocalError(msg);
              onError(msg);
            } finally {
              setPending(false);
            }
          }}
        >
          <label className="block text-xs text-slate-600">
            名称
            <input value={name} onChange={(e) => setName(e.target.value)} required disabled={locked} className="mt-1 h-11 w-full rounded-lg border px-3 text-sm disabled:bg-slate-100" />
          </label>
          {fields.name && <p className="text-xs text-rose-600">{fields.name}</p>}
          <label className="block text-xs text-slate-600">
            <span className="flex items-center justify-between">简介（Markdown，不允许外链图片） <CharCounter value={description} max={COURSE_DESCRIPTION_MAX} /></span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} disabled={locked} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm disabled:bg-slate-100" />
          </label>
          {fields.description && <p className="text-xs text-rose-600">{fields.description}</p>}
          <label className="block text-xs text-slate-600">
            <span className="flex items-center justify-between">学期 <CharCounter value={term} max={COURSE_TERM_MAX} /></span>
            <input value={term} onChange={(e) => setTerm(e.target.value)} disabled={locked} className="mt-1 h-11 w-full rounded-lg border px-3 text-sm disabled:bg-slate-100" />
          </label>
          {fields.term && <p className="text-xs text-rose-600">{fields.term}</p>}
          <label className="block text-xs text-slate-600">
            状态
            <select value={status} onChange={(e) => setStatus(e.target.value as Course["status"])} disabled={locked} className="mt-1 h-11 w-full rounded-lg border px-3 text-sm disabled:bg-slate-100">
              {allowedCourseStatusOptions(course.status).map((st) => (
                <option key={st} value={st}>{STATUS_LABEL[st] ?? st}</option>
              ))}
            </select>
          </label>
          {locked && (
            <>
              <ArchivedNotice />
              <p className="text-xs text-slate-500">取消归档须单独提交，不会同时修改名称或简介。</p>
              <button
                type="button"
                disabled={pending}
                className="inline-flex h-11 items-center rounded-lg bg-indigo-600 px-3 text-sm text-white disabled:opacity-50"
                onClick={async () => {
                  setLocalError(null);
                  setFields({});
                  onError(null);
                  setPending(true);
                  try {
                    await updateAdminCourse(course.id, { status: "active" });
                    setOpen(false);
                    onSaved();
                  } catch (err) {
                    const msg = errorMessage(err, COURSE_STATUS_TRANSITION_NOTICE);
                    setLocalError(msg);
                    onError(msg);
                  } finally {
                    setPending(false);
                  }
                }}
              >
                {pending ? "提交中…" : "取消归档"}
              </button>
            </>
          )}
          {localError && <p className="break-words text-sm text-rose-600">{localError}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending || locked} className="inline-flex h-11 items-center rounded-lg bg-indigo-600 px-3 text-sm text-white disabled:opacity-50">
              {pending ? "保存中…" : "保存"}
            </button>
            <button type="button" className="inline-flex h-11 items-center rounded-lg border px-3 text-sm" onClick={() => { sync(); setOpen(false); }}>
              取消
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
