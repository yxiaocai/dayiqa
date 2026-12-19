"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { AdminStats, Course, Question, TemporaryPasswordResult, User } from "@/lib/types";
import {
  addAdminCourseTeacher,
  adminRestoreQuestion,
  adminSearch,
  adminTransferOwner,
  createAdminAccount,
  createAdminCourse,
  createTeacherAccount,
  deleteAdminCourse,
  getAdminQuestionQueue,
  getAdminStats,
  listAdminContent,
  listAdminCourses,
  listAdminUsers,
  removeAdminCourseTeacher,
  resetUserPassword,
  updateAdminCourse,
} from "@/lib/api";
import { useCourseClasses } from "@/hooks/useCourseClasses";
import { ArchivedNotice } from "@/components/ArchivedNotice";
import { RoleGuard } from "@/components/RoleGuard";
import { CourseSelector } from "@/components/CourseSelector";
import { QuestionCard } from "@/components/QuestionCard";
import { CharCounter } from "@/components/CharCounter";
import { Avatar } from "@/components/Avatar";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { QuestionCardSkeleton } from "@/components/Skeleton";
import {
  BookOpenIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  KeyIcon,
  MessageSquareIcon,
  RotateCcwIcon,
  SearchIcon,
  ShieldIcon,
  UsersIcon,
  XIcon,
} from "@/components/Icons";
import { useToast } from "@/context/ToastContext";
import {
  allowedCourseStatusOptions,
  cn,
  COURSE_ARCHIVED_NOTICE,
  COURSE_DESCRIPTION_MAX,
  COURSE_STATUS_TRANSITION_NOTICE,
  COURSE_TERM_MAX,
  courseFieldClientErrors,
  errorMessage,
  fieldErrors,
  firstFieldError,
  rejectExternalImages,
  ROLE_LABEL,
  STATUS_LABEL,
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
  const [queueLoading, setQueueLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 全站检索状态（GET /admin/search）
  const [activeTab, setActiveTab] = useState<"queue" | "search">("queue");
  const [searchInput, setSearchInput] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [searchPage, setSearchPage] = useState(1);
  const [searchResults, setSearchResults] = useState<Question[]>([]);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searchLoading, setSearchLoading] = useState(false);

  useEffect(() => {
    void getAdminStats()
      .then((r) => setStats(r.data))
      .catch((e: Error) => setError(errorMessage(e)));
    void listAdminCourses()
      .then((r) => setCourses(r.data))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getAdminQuestionQueue({ courseId: courseId || undefined, classId: classId || undefined })
      .then((r) => {
        if (!cancelled) setQueue(r.data);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(errorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setQueueLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [courseId, classId]);

  useEffect(() => {
    if (activeTab !== "search" || !searchQ) return;
    let cancelled = false;
    void adminSearch({
      q: searchQ,
      courseId: courseId || undefined,
      classId: classId || undefined,
      includeDeleted,
      page: searchPage,
      pageSize: 20,
    })
      .then((r) => {
        if (cancelled) return;
        setError(null);
        setSearchResults(r.data);
        setSearchTotal(r.meta?.total ?? r.data.length);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(errorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setSearchLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, searchQ, courseId, classId, includeDeleted, searchPage]);

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6 sm:px-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <ShieldIcon size={22} className="text-indigo-600" />
            管理后台
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            全站汇总、未解决队列监控、全站内容检索、账号与课程管理。
          </p>
        </div>
        <nav className="flex flex-wrap gap-2 text-sm">
          <Link
            href="/admin/users"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 font-medium text-slate-700 shadow-2xs transition-colors hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700"
          >
            <UsersIcon size={15} />
            用户管理
          </Link>
          <Link
            href="/admin/courses"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 font-medium text-slate-700 shadow-2xs transition-colors hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700"
          >
            <BookOpenIcon size={15} />
            课程管理
          </Link>
          <Link
            href="/admin/content"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 font-medium text-slate-700 shadow-2xs transition-colors hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700"
          >
            <RotateCcwIcon size={15} />
            内容恢复
          </Link>
        </nav>
      </div>

      {error && (
        <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      )}

      {/* 统计指标卡片 */}
      {stats && (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "用户总数", value: stats.userCount, icon: <UsersIcon size={17} />, tone: "bg-indigo-50 text-indigo-600" },
            { label: "课程总数", value: stats.courseCount, icon: <BookOpenIcon size={17} />, tone: "bg-sky-50 text-sky-600" },
            { label: "问题总数", value: stats.questionCount, icon: <MessageSquareIcon size={17} />, tone: "bg-amber-50 text-amber-600" },
            { label: "回答总数", value: stats.answerCount, icon: <CheckIcon size={17} />, tone: "bg-emerald-50 text-emerald-600" },
          ].map((item) => (
            <div key={item.label} className="qa-card p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">{item.label}</p>
                <span className={cn("flex h-8 w-8 items-center justify-center rounded-xl", item.tone)}>
                  {item.icon}
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{item.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* 队列 / 全站检索 切换 */}
      <div className="mt-7 inline-flex rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
        <button
          type="button"
          onClick={() => setActiveTab("queue")}
          className={cn(
            "inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-medium transition-all",
            activeTab === "queue"
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100",
          )}
        >
          <MessageSquareIcon size={15} />
          全站未解决队列
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("search")}
          className={cn(
            "inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-medium transition-all",
            activeTab === "search"
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100",
          )}
        >
          <SearchIcon size={15} />
          全站内容检索
        </button>
      </div>

      {/* 筛选面板 */}
      <div className="qa-card mt-4 space-y-3.5 p-4 sm:p-5">
        <CourseSelector
          courses={courses}
          classes={classes}
          courseId={courseId}
          classId={classId}
          onCourseChange={(id) => {
            setCourseId(id);
            setClassId("");
            setSearchPage(1);
            if (activeTab === "queue") setQueueLoading(true);
            else if (searchQ) setSearchLoading(true);
          }}
          onClassChange={(id) => {
            setClassId(id);
            setSearchPage(1);
            if (activeTab === "queue") setQueueLoading(true);
            else if (searchQ) setSearchLoading(true);
          }}
        />

        {activeTab === "search" && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const kw = searchInput.trim();
              if (!kw) return;
              setSearchLoading(true);
              setSearchPage(1);
              setSearchQ(kw);
            }}
          >
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <SearchIcon
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="全站搜索标题与正文（可见隐藏内容与作者真名）…"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-10 text-sm focus:border-indigo-400 focus:bg-white"
                />
                {searchInput && (
                  <button
                    type="button"
                    aria-label="清空关键词"
                    onClick={() => {
                      setSearchInput("");
                      setSearchQ("");
                      setSearchResults([]);
                      setSearchTotal(0);
                    }}
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                  >
                    <XIcon size={15} />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={!searchInput.trim()}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white shadow-xs hover:bg-indigo-700 disabled:opacity-45"
              >
                <SearchIcon size={15} />
                检索
              </button>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
              <input
                type="checkbox"
                checked={includeDeleted}
                onChange={(e) => {
                  setIncludeDeleted(e.target.checked);
                  setSearchPage(1);
                  if (searchQ) setSearchLoading(true);
                }}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              包含已软删的问题
            </label>
          </form>
        )}
      </div>

      {/* 列表结果 */}
      {activeTab === "queue" ? (
        <div className="mt-4 space-y-3">
          {queueLoading ? (
            <>
              <QuestionCardSkeleton />
              <QuestionCardSkeleton />
            </>
          ) : queue.length === 0 ? (
            <div className="qa-card border-dashed px-6 py-14 text-center text-sm text-slate-500">
              当前筛选下没有未解决问题。
            </div>
          ) : (
            queue.map((q) => <QuestionCard key={q.id} question={q} />)
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {!searchQ ? (
            <div className="qa-card border-dashed px-6 py-14 text-center text-sm text-slate-500">
              输入关键词后点击「检索」，支持跨课程查找包含隐藏和软删的问题。
            </div>
          ) : searchLoading ? (
            <>
              <QuestionCardSkeleton />
              <QuestionCardSkeleton />
            </>
          ) : (
            <>
              <p className="text-xs font-medium text-slate-500">
                关键词「{searchQ}」共匹配 {searchTotal} 条
              </p>
              {searchResults.length === 0 ? (
                <div className="qa-card border-dashed px-6 py-14 text-center text-sm text-slate-500">
                  没有匹配的内容。
                </div>
              ) : (
                searchResults.map((q) => <QuestionCard key={q.id} question={q} />)
              )}
              {searchTotal > 20 && (
                <div className="flex items-center justify-center gap-2 pt-2 text-sm">
                  <button
                    type="button"
                    disabled={searchPage <= 1}
                    onClick={() => {
                      setSearchLoading(true);
                      setSearchPage((p) => Math.max(1, p - 1));
                    }}
                    className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 text-slate-700 disabled:opacity-45"
                  >
                    <ChevronLeftIcon size={15} />
                    上一页
                  </button>
                  <span className="text-xs text-slate-500">
                    第 {searchPage} / {Math.max(1, Math.ceil(searchTotal / 20))} 页
                  </span>
                  <button
                    type="button"
                    disabled={searchPage >= Math.ceil(searchTotal / 20)}
                    onClick={() => {
                      setSearchLoading(true);
                      setSearchPage((p) => p + 1);
                    }}
                    className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 text-slate-700 disabled:opacity-45"
                  >
                    下一页
                    <ChevronRightIcon size={15} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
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

function TempPasswordModal({
  result,
  onClose,
}: {
  result: TemporaryPasswordResult;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-4 backdrop-blur-[2px] sm:items-center">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <KeyIcon size={19} />
          </span>
          <h3 className="text-base font-bold text-slate-900">临时密码（仅显示一次）</h3>
        </div>
        <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
          关闭后将无法再次查看，请立即复制并安全交给{" "}
          <strong className="font-semibold text-slate-900">{result.user.displayName}</strong>（
          {result.user.email}）。
        </p>
        <p className="mt-3 break-all rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-base font-semibold tracking-wider text-slate-900">
          {result.temporaryPassword}
        </p>
        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 text-sm font-medium text-white hover:bg-indigo-700"
            onClick={async () => {
              await navigator.clipboard.writeText(result.temporaryPassword);
              setCopied(true);
            }}
          >
            {copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
            {copied ? "已复制" : "复制临时密码"}
          </button>
          <button
            type="button"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
            onClick={onClose}
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}

function AdminUsers() {
  const toast = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [kind, setKind] = useState<"teacher" | "admin">("teacher");
  const [temp, setTemp] = useState<TemporaryPasswordResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = (nextRole = roleFilter, nextQ = q) =>
    void listAdminUsers({ q: nextQ || undefined, role: nextRole || undefined }).then((r) =>
      setUsers(r.data),
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, []);

  return (
    <div className="mx-auto w-full max-w-5xl min-w-0 px-4 py-6 sm:px-5">
      <Link
        href="/admin"
        className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-white hover:text-indigo-700"
      >
        <ChevronLeftIcon size={15} />
        返回管理后台
      </Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">用户管理</h1>
      <p className="mt-1 text-sm text-slate-500">搜索全站用户、开通老师或管理员账号、重置临时密码。</p>

      {error && (
        <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      )}

      <div className="mt-5 grid gap-6 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <form
            className="qa-card flex flex-col gap-2.5 p-4 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              reload();
            }}
          >
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索邮箱或姓名…"
              className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3.5 text-sm"
            />
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                reload(e.target.value, q);
              }}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700"
            >
              <option value="">全部角色</option>
              <option value="student">学生</option>
              <option value="teacher">老师</option>
              <option value="admin">管理员</option>
            </select>
            <button
              type="submit"
              className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              搜索
            </button>
          </form>

          <ul className="space-y-2.5">
            {users.map((u) => (
              <li
                key={u.id}
                className="qa-card flex min-w-0 flex-col gap-3 p-4 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={u.displayName} src={u.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="break-words font-semibold text-slate-900">{u.displayName}</p>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-medium",
                          u.role === "admin"
                            ? "bg-amber-50 text-amber-700"
                            : u.role === "teacher"
                              ? "bg-indigo-50 text-indigo-700"
                              : "bg-slate-100 text-slate-600",
                        )}
                      >
                        {ROLE_LABEL[u.role]}
                      </span>
                      {u.mustChangePassword && (
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                          须改密
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 break-all text-xs text-slate-500">{u.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  onClick={async () => {
                    setError(null);
                    try {
                      setTemp((await resetUserPassword(u.id)).data);
                      toast.success("已生成新的临时密码");
                      reload();
                    } catch (e) {
                      setError(errorMessage(e));
                    }
                  }}
                >
                  重置密码
                </button>
              </li>
            ))}
          </ul>
        </div>

        <form
          className="qa-card h-fit space-y-4 p-5 lg:col-span-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            try {
              const res =
                kind === "teacher"
                  ? await createTeacherAccount({ email, displayName })
                  : await createAdminAccount({ email, displayName });
              setTemp(res.data);
              setEmail("");
              setDisplayName("");
              toast.success("账号已开通");
              reload();
            } catch (err) {
              setError(errorMessage(err));
            }
          }}
        >
          <h2 className="font-semibold text-slate-900">开通新账号</h2>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              className={cn(
                "h-9 rounded-lg text-sm font-medium transition-all",
                kind === "teacher" ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600",
              )}
              onClick={() => setKind("teacher")}
            >
              老师
            </button>
            <button
              type="button"
              className={cn(
                "h-9 rounded-lg text-sm font-medium transition-all",
                kind === "admin" ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600",
              )}
              onClick={() => setKind("admin")}
            >
              管理员
            </button>
          </div>
          <label className="block text-xs font-medium text-slate-600">
            邮箱
            <input
              required
              type="email"
              placeholder="teacher@school.edu.cn"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            显示名
            <input
              required
              placeholder="例如：张老师"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm"
            />
          </label>
          <button
            type="submit"
            className="h-11 w-full rounded-xl bg-indigo-600 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
          >
            创建并生成临时密码
          </button>
        </form>
      </div>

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
  const toast = useToast();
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
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);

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
    <div className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6 sm:px-5">
      <Link
        href="/admin"
        className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-white hover:text-indigo-700"
      >
        <ChevronLeftIcon size={15} />
        返回管理后台
      </Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">全站课程</h1>
      <p className="mt-1 text-sm text-slate-500">
        管理员后台开课须指定一位已有老师为课程负责人，管理员本人不能成为课内老师。
      </p>

      {error && (
        <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      )}

      <form
        className="qa-card mt-5 space-y-3.5 p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!ownerId) {
            setError("必须指定课程负责人");
            return;
          }
          const client = courseFieldClientErrors({ name, description, term });
          setFields(client);
          if (Object.keys(client).length) {
            setError(Object.values(client)[0]);
            return;
          }
          try {
            await createAdminCourse({ name, term, description, ownerId });
            setName("");
            setDescription("");
            setFields({});
            toast.success("已创建课程");
            reload();
          } catch (err) {
            setFields(fieldErrors(err));
            setError(firstFieldError(err, "name", "description", "term") || errorMessage(err));
          }
        }}
      >
        <h2 className="font-semibold text-slate-900">后台开课</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-slate-600">
            课程名称
            <input
              required
              placeholder="例如：线性代数 2026 秋"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm"
            />
            {fields.name && <p className="mt-1 text-xs text-rose-600">{fields.name}</p>}
          </label>
          <label className="block text-xs font-medium text-slate-600">
            <span className="flex items-center justify-between">
              学期 <CharCounter value={term} max={COURSE_TERM_MAX} />
            </span>
            <input
              placeholder="例如：2026-秋"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm"
            />
            {fields.term && <p className="mt-1 text-xs text-rose-600">{fields.term}</p>}
          </label>
        </div>
        <label className="block text-xs font-medium text-slate-600">
          <span className="flex items-center justify-between">
            简介 <CharCounter value={description} max={COURSE_DESCRIPTION_MAX} />
          </span>
          <textarea
            placeholder="课程简介"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            rows={2}
          />
          {fields.description && <p className="mt-1 text-xs text-rose-600">{fields.description}</p>}
        </label>
        <label className="block text-xs font-medium text-slate-600">
          负责人（全局老师）
          <select
            required
            value={ownerId}
            onChange={(e) => setOwnerId(e.target.value)}
            className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm"
          >
            <option value="">请选择老师</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.displayName}（{t.email}）
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="h-11 rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
        >
          创建课程
        </button>
      </form>

      <ul className="mt-5 space-y-3.5">
        {courses.map((c) => (
          <li key={c.id} className="qa-card p-5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-semibold break-words text-slate-900">
                {c.name}
                {c.deletedAt ? "（已删除）" : ""}
              </p>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-medium",
                  c.status === "active"
                    ? "bg-emerald-50 text-emerald-700"
                    : c.status === "archived"
                      ? "bg-slate-200 text-slate-700"
                      : "bg-amber-50 text-amber-700",
                )}
              >
                {STATUS_LABEL[c.status] ?? c.status}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              负责人 {c.ownerId ?? "—"} · {c.term ?? "无学期"} · 在籍学生 {c.studentCount ?? "—"} ·
              成员 {c.memberCount ?? "—"}
            </p>

            <AdminCourseEditForm course={c} onSaved={reload} onError={setError} />

            <form
              className="mt-3 flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                const email = (addEmails[c.id] ?? "").trim().toLowerCase();
                if (!email) return;
                setError(null);
                void addAdminCourseTeacher(c.id, { email })
                  .then(() => {
                    setAddEmails((prev) => ({ ...prev, [c.id]: "" }));
                    toast.success("已添加共同授课老师");
                    reload();
                  })
                  .catch((err: Error) => setError(errorMessage(err)));
              }}
            >
              <input
                type="email"
                value={addEmails[c.id] ?? ""}
                onChange={(e) => setAddEmails((prev) => ({ ...prev, [c.id]: e.target.value }))}
                placeholder="添加共同授课老师（输入邮箱）"
                className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3.5 text-sm"
              />
              <button
                type="submit"
                className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                添加老师
              </button>
            </form>

            {(c.teachers ?? []).length > 0 && (
              <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3">
                <p className="text-xs font-medium text-slate-700">共同授课老师</p>
                <ul className="space-y-2">
                  {(c.teachers ?? []).map((t) => (
                    <li
                      key={t.id}
                      className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center"
                    >
                      <span className="min-w-0 flex-1 break-words text-sm text-slate-800">
                        {t.displayName}
                        {t.email ? ` · ${t.email}` : ""}
                      </span>
                      <button
                        type="button"
                        className="inline-flex h-9 items-center rounded-lg border border-rose-200 bg-white px-3 text-xs font-medium text-rose-600 hover:bg-rose-50"
                        onClick={() =>
                          setConfirmAction({
                            title: "移除共同授课老师",
                            message: `确认移除共同授课老师「${t.displayName}」吗？`,
                            confirmLabel: "确认移除",
                            onConfirm: async () => {
                              setError(null);
                              try {
                                await removeAdminCourseTeacher(c.id, t.id);
                                toast.success("已移除共同授课老师");
                                reload();
                              } catch (err) {
                                setError(errorMessage(err));
                              }
                            },
                          })
                        }
                      >
                        移除共同授课老师
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {c.ownerId &&
              teachers.filter((t) => t.id !== c.ownerId && t.role === "teacher").length > 0 && (
                <label className="mt-3 block text-xs font-medium text-slate-600">
                  转让给共同授课老师（须已是本课教师，失败时会提示）
                  <select
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    defaultValue=""
                    onChange={(e) => {
                      const uid = e.target.value;
                      if (uid) {
                        void adminTransferOwner(c.id, uid)
                          .then(() => {
                            toast.success("已转让负责权");
                            reload();
                          })
                          .catch((err: Error) => setError(errorMessage(err)));
                      }
                    }}
                  >
                    <option value="">选择老师</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.displayName}
                      </option>
                    ))}
                  </select>
                </label>
              )}

            {!c.deletedAt && (
              <div className="mt-4 space-y-2 rounded-xl border border-rose-200/80 bg-rose-50/30 p-3.5">
                <p className="text-xs text-slate-600">
                  删除课程须二次确认：请输入课程名称「<strong className="text-slate-900">{c.name}</strong>」。
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={deleteConfirms[c.id] ?? ""}
                    onChange={(e) =>
                      setDeleteConfirms((prev) => ({ ...prev, [c.id]: e.target.value }))
                    }
                    placeholder="输入课程名称以确认"
                    className="h-10 min-w-0 flex-1 rounded-xl border border-rose-200 bg-white px-3 text-sm"
                  />
                  <button
                    type="button"
                    disabled={(deleteConfirms[c.id] ?? "") !== c.name}
                    className="inline-flex h-10 items-center justify-center rounded-xl bg-rose-600 px-4 text-xs font-medium text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
                    onClick={() => {
                      if ((deleteConfirms[c.id] ?? "") !== c.name) return;
                      setConfirmAction({
                        title: "删除课程",
                        message: `确认删除课程「${c.name}」吗？此操作不可撤销。`,
                        confirmLabel: "确认删除",
                        onConfirm: async () => {
                          setError(null);
                          try {
                            await deleteAdminCourse(c.id);
                            setDeleteConfirms((prev) => ({ ...prev, [c.id]: "" }));
                            toast.success("已删除课程");
                            reload();
                          } catch (err) {
                            setError(errorMessage(err));
                          }
                        },
                      });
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

      <ConfirmDialog
        open={!!confirmAction}
        title={confirmAction?.title}
        message={confirmAction?.message ?? ""}
        confirmLabel={confirmAction?.confirmLabel}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          const fn = confirmAction?.onConfirm;
          setConfirmAction(null);
          void fn?.();
        }}
      />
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
  const toast = useToast();
  const [items, setItems] = useState<Question[]>([]);
  const [error, setError] = useState<string | null>(null);
  const reload = () =>
    void listAdminContent()
      .then((r) => setItems(r.data))
      .catch((e: Error) => setError(errorMessage(e)));
  useEffect(() => {
    reload();
  }, []);
  return (
    <div className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6 sm:px-5">
      <Link
        href="/admin"
        className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-white hover:text-indigo-700"
      >
        <ChevronLeftIcon size={15} />
        返回管理后台
      </Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">内容恢复</h1>
      <p className="mt-1 text-sm text-slate-500">恢复全站被隐藏或软删除的问题内容。</p>
      {error && (
        <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      <div className="mt-5 space-y-3">
        {items.length === 0 && (
          <div className="qa-card border-dashed px-6 py-14 text-center text-sm text-slate-500">
            没有已隐藏或已软删的问题。
          </div>
        )}
        {items.map((q) => (
          <div key={q.id} className="space-y-2">
            <QuestionCard question={q} />
            <button
              type="button"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-4 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
              onClick={() =>
                void adminRestoreQuestion(q.id)
                  .then(() => {
                    toast.success("已恢复问题");
                    reload();
                  })
                  .catch((e: Error) => setError(errorMessage(e)))
              }
            >
              <RotateCcwIcon size={13} />
              恢复问题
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
  const toast = useToast();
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
    <div className="mt-3">
      <button
        type="button"
        className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        onClick={() => {
          if (!open) sync();
          setOpen((v) => !v);
        }}
      >
        {open ? "收起编辑" : "编辑课程"}
      </button>
      {open && (
        <form
          className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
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
              toast.success("课程修改已保存");
              onSaved();
            } catch (err) {
              const mapped = fieldErrors(err);
              setFields(mapped);
              const msg =
                firstFieldError(err, "name", "description", "term") ||
                errorMessage(
                  err,
                  status !== course.status ? COURSE_STATUS_TRANSITION_NOTICE : COURSE_ARCHIVED_NOTICE,
                );
              setLocalError(msg);
              onError(msg);
            } finally {
              setPending(false);
            }
          }}
        >
          <label className="block text-xs font-medium text-slate-600">
            名称
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              disabled={locked}
              className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm disabled:bg-slate-100"
            />
          </label>
          {fields.name && <p className="text-xs text-rose-600">{fields.name}</p>}
          <label className="block text-xs font-medium text-slate-600">
            <span className="flex items-center justify-between">
              简介（Markdown，不允许外链图片）{" "}
              <CharCounter value={description} max={COURSE_DESCRIPTION_MAX} />
            </span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              disabled={locked}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            />
          </label>
          {fields.description && <p className="text-xs text-rose-600">{fields.description}</p>}
          <label className="block text-xs font-medium text-slate-600">
            <span className="flex items-center justify-between">
              学期 <CharCounter value={term} max={COURSE_TERM_MAX} />
            </span>
            <input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              disabled={locked}
              className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm disabled:bg-slate-100"
            />
          </label>
          {fields.term && <p className="text-xs text-rose-600">{fields.term}</p>}
          <label className="block text-xs font-medium text-slate-600">
            状态
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as Course["status"])}
              disabled={locked}
              className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm disabled:bg-slate-100"
            >
              {allowedCourseStatusOptions(course.status).map((st) => (
                <option key={st} value={st}>
                  {STATUS_LABEL[st] ?? st}
                </option>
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
                className="inline-flex h-10 items-center rounded-xl bg-indigo-600 px-4 text-xs font-medium text-white disabled:opacity-50"
                onClick={async () => {
                  setLocalError(null);
                  setFields({});
                  onError(null);
                  setPending(true);
                  try {
                    await updateAdminCourse(course.id, { status: "active" });
                    setOpen(false);
                    toast.success("已取消归档");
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
            <button
              type="submit"
              disabled={pending || locked}
              className="inline-flex h-10 items-center rounded-xl bg-indigo-600 px-4 text-xs font-medium text-white disabled:opacity-50"
            >
              {pending ? "保存中…" : "保存"}
            </button>
            <button
              type="button"
              className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-medium text-slate-600"
              onClick={() => {
                sync();
                setOpen(false);
              }}
            >
              取消
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
