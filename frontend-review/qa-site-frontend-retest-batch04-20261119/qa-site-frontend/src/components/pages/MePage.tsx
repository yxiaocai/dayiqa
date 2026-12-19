"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { Answer, Course, Notification, Question } from "@/lib/types";
import {
  deleteNotification,
  leaveCourse,
  listCourses,
  listMyAnswers,
  listMyQuestions,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateMe,
} from "@/lib/api";
import { RoleGuard } from "@/components/RoleGuard";
import { QuestionCard } from "@/components/QuestionCard";
import { Avatar } from "@/components/Avatar";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ListRowSkeleton, QuestionCardSkeleton } from "@/components/Skeleton";
import {
  BellIcon,
  BookOpenIcon,
  CheckCircleIcon,
  CheckIcon,
  KeyIcon,
  LogOutIcon,
  MessageSquareIcon,
  PlusIcon,
  TrashIcon,
  UserIcon,
} from "@/components/Icons";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/context/NotificationContext";
import { useToast } from "@/context/ToastContext";
import {
  cn,
  COURSE_ROLE_LABEL,
  errorMessage,
  formatRelativeTime,
  NOTIFICATION_LABEL,
  notificationHref,
  notificationSummary,
  ROLE_LABEL,
  STATUS_LABEL,
} from "@/lib/utils";

type Tab = "questions" | "answers" | "courses" | "notifications" | "profile";

export function MePage() {
  return (
    <RoleGuard roles={["student", "teacher", "admin"]} hint="登录后查看个人中心。">
      <MeContent />
    </RoleGuard>
  );
}

function MeContent() {
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const search = useSearchParams();
  const router = useRouter();
  const rawTab = search.get("tab") as Tab | null;
  const validTabs: Tab[] =
    user?.role === "admin"
      ? ["notifications", "profile"]
      : ["questions", "answers", "courses", "notifications", "profile"];
  const initial: Tab = rawTab && validTabs.includes(rawTab) ? rawTab : validTabs[0];
  const [tab, setTab] = useState<Tab>(initial);

  const tabs: { id: Tab; label: string; icon: React.ReactNode; badge?: number }[] =
    user?.role === "admin"
      ? [
          { id: "notifications", label: "通知", icon: <BellIcon size={15} />, badge: unreadCount },
          { id: "profile", label: "资料设置", icon: <UserIcon size={15} /> },
        ]
      : [
          { id: "questions", label: "我的提问", icon: <MessageSquareIcon size={15} /> },
          { id: "answers", label: "我的回答", icon: <CheckCircleIcon size={15} /> },
          { id: "courses", label: "我的课程", icon: <BookOpenIcon size={15} /> },
          { id: "notifications", label: "通知", icon: <BellIcon size={15} />, badge: unreadCount },
          { id: "profile", label: "资料设置", icon: <UserIcon size={15} /> },
        ];

  return (
    <div className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6 sm:px-5">
      {/* 个人头部概览卡 */}
      {user && (
        <div className="qa-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <Avatar name={user.displayName} src={user.avatarUrl} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-xl font-bold tracking-tight text-slate-900">
                  {user.displayName}
                </h1>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-medium",
                    user.role === "admin"
                      ? "bg-amber-50 text-amber-700"
                      : user.role === "teacher"
                        ? "bg-indigo-50 text-indigo-700"
                        : "bg-slate-100 text-slate-600",
                  )}
                >
                  {ROLE_LABEL[user.role]}
                </span>
              </div>
              <p className="mt-0.5 truncate text-sm text-slate-500">{user.email}</p>
              {user.bio && (
                <p className="mt-1 line-clamp-2 text-xs text-slate-500">{user.bio}</p>
              )}
            </div>
          </div>
          {user.role === "student" && (
            <Link
              href="/join"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-100/70"
            >
              <KeyIcon size={15} />
              加入新课程
            </Link>
          )}
        </div>
      )}

      {/* 标签栏 */}
      <div className="no-scrollbar mt-5 flex gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              router.replace(`/me?tab=${t.id}`, { scroll: false });
            }}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium transition-all",
              tab === t.id
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
            )}
          >
            {t.icon}
            <span>{t.label}</span>
            {t.badge && t.badge > 0 ? (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none",
                  tab === t.id ? "bg-white/20 text-white" : "bg-rose-500 text-white",
                )}
              >
                {t.badge > 99 ? "99+" : t.badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {tab === "questions" && <MyQuestions />}
        {tab === "answers" && <MyAnswers />}
        {tab === "courses" && <MyCourses />}
        {tab === "notifications" && <MyNotifications />}
        {tab === "profile" && <MyProfile />}
      </div>
    </div>
  );
}

function MyQuestions() {
  const [items, setItems] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    void listMyQuestions()
      .then((res) => setItems(res.data))
      .finally(() => setLoading(false));
  }, []);
  if (loading) {
    return (
      <div className="space-y-3">
        <QuestionCardSkeleton />
        <QuestionCardSkeleton />
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="qa-card border-dashed px-6 py-14 text-center text-sm text-slate-500">
        <p>还没有提出过问题。</p>
        <Link
          href="/ask"
          className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <PlusIcon size={15} />
          去提问
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {items.map((q) => (
        <QuestionCard key={q.id} question={q} />
      ))}
    </div>
  );
}

function MyAnswers() {
  const [items, setItems] = useState<Answer[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    void listMyAnswers()
      .then((res) => setItems(res.data))
      .finally(() => setLoading(false));
  }, []);
  if (loading) return <ListRowSkeleton rows={3} />;
  if (items.length === 0) {
    return (
      <div className="qa-card border-dashed px-6 py-14 text-center text-sm text-slate-500">
        还没有回答过问题，去问题广场帮助同学吧。
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {items.map((a) => (
        <article key={a.id} className="qa-card qa-card-hover p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            {a.isAccepted && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200/80">
                <CheckCircleIcon size={11} />
                已采纳
              </span>
            )}
            {a.question?.courseName && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600">
                {a.question.courseName}
              </span>
            )}
          </div>
          <Link
            href={`/q/${a.questionId}`}
            className="mt-2 block text-base font-semibold text-slate-900 hover:text-indigo-700"
          >
            {a.question?.title ?? "查看原问题"}
          </Link>
          <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-slate-600">
            {a.body.replace(/[#$*`]/g, "").slice(0, 160)}
          </p>
          <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-400">
            {a.voteCount} 赞 · {formatRelativeTime(a.createdAt)}
          </p>
        </article>
      ))}
    </div>
  );
}

function MyCourses() {
  const { user } = useAuth();
  const toast = useToast();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<Course | null>(null);

  useEffect(() => {
    let cancelled = false;
    void listCourses()
      .then((res) => {
        if (!cancelled) setCourses(res.data);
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
  }, []);

  if (loading) return <ListRowSkeleton rows={3} />;

  return (
    <div className="space-y-3">
      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      {courses.length === 0 ? (
        <div className="qa-card border-dashed px-6 py-14 text-center text-sm text-slate-500">
          <p>暂未加入任何课程。</p>
          {user?.role === "student" && (
            <Link
              href="/join"
              className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <KeyIcon size={15} />
              输入邀请码加入课程
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {courses.map((c) => {
            const isStudentRole = c.myRole === "student";
            return (
              <div key={c.id} className="qa-card flex flex-col justify-between p-4 sm:p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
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
                      {STATUS_LABEL[c.status]}
                    </span>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                      {COURSE_ROLE_LABEL[c.myRole]}
                    </span>
                    {c.term && (
                      <span className="text-xs text-slate-400">{c.term}</span>
                    )}
                  </div>
                  <h3 className="mt-2.5 text-base font-semibold text-slate-900">{c.name}</h3>
                  {c.description && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                      {c.description}
                    </p>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  <span className="text-slate-400">{c.questionCount ?? 0} 个问题</span>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/?courseId=${encodeURIComponent(c.id)}`}
                      className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700"
                    >
                      查看问答
                    </Link>
                    {(c.myRole === "owner" || c.myRole === "teacher") && (
                      <Link
                        href={`/teacher/courses/${c.id}`}
                        className="inline-flex h-9 items-center rounded-lg bg-indigo-600 px-3 font-medium text-white hover:bg-indigo-700"
                      >
                        管理课程
                      </Link>
                    )}
                    {isStudentRole && (
                      <button
                        type="button"
                        onClick={() => setLeaving(c)}
                        className="inline-flex h-9 items-center rounded-lg border border-rose-200 bg-white px-3 font-medium text-rose-600 hover:bg-rose-50"
                      >
                        退出课程
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={!!leaving}
        title="退出课程"
        message={
          leaving
            ? `确认退出「${leaving.name}」吗？退出后将无法查看该课程的问题和旧通知内容，如需重新加入请再次输入邀请码。`
            : ""
        }
        confirmLabel="确认退出"
        onCancel={() => setLeaving(null)}
        onConfirm={async () => {
          const target = leaving;
          setLeaving(null);
          if (!target) return;
          setError(null);
          try {
            await leaveCourse(target.id);
            setCourses((prev) => prev.filter((x) => x.id !== target.id));
            toast.success(`已退出「${target.name}」`);
          } catch (e) {
            setError(errorMessage(e));
          }
        }}
      />
    </div>
  );
}

function MyNotifications() {
  const { setUnreadCount, version, bumpVersion } = useNotifications();
  const toast = useToast();
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void listNotifications(unreadOnly)
      .then((res) => {
        if (cancelled) return;
        setItems(res.data);
        if (typeof res.meta?.unreadCount === "number") {
          setUnreadCount(res.meta.unreadCount);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [unreadOnly, version, setUnreadCount]);

  const unreadInList = items.filter((n) => !n.readAt).length;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-slate-200/60 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setUnreadOnly(false);
            }}
            className={cn(
              "h-8 rounded-lg px-3 font-medium transition-colors",
              !unreadOnly ? "bg-white text-indigo-700 shadow-2xs" : "text-slate-600",
            )}
          >
            全部通知
          </button>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setUnreadOnly(true);
            }}
            className={cn(
              "h-8 rounded-lg px-3 font-medium transition-colors",
              unreadOnly ? "bg-white text-indigo-700 shadow-2xs" : "text-slate-600",
            )}
          >
            仅看未读
          </button>
        </div>

        <button
          type="button"
          disabled={unreadInList === 0}
          className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-indigo-600 transition-colors hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-45"
          onClick={async () => {
            await markAllNotificationsRead();
            setItems((prev) =>
              unreadOnly
                ? []
                : prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })),
            );
            setUnreadCount(0);
            bumpVersion();
            toast.success("已全部标记为已读");
          }}
        >
          <CheckIcon size={14} />
          全部已读
        </button>
      </div>

      {loading ? (
        <ListRowSkeleton rows={3} />
      ) : (
        <ul className="qa-card divide-y divide-slate-100 overflow-hidden">
          {items.length === 0 && (
            <li className="px-4 py-12 text-center text-sm text-slate-400">
              {unreadOnly ? "没有未读通知" : "暂无通知"}
            </li>
          )}
          {items.map((n) => {
            const href = notificationHref(n);
            const unread = !n.readAt;
            const markOneRead = async () => {
              if (!unread) return;
              await markNotificationRead(n.id);
              setItems((prev) =>
                unreadOnly
                  ? prev.filter((x) => x.id !== n.id)
                  : prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)),
              );
              setUnreadCount((c) => Math.max(0, c - 1));
              bumpVersion();
            };

            const inner = (
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-600" />}
                  <span className="text-xs font-semibold text-indigo-700">
                    {NOTIFICATION_LABEL[n.type] ?? n.type}
                  </span>
                  <span className="text-xs text-slate-400">{formatRelativeTime(n.createdAt)}</span>
                </div>
                <p className="mt-1 break-words text-sm text-slate-800">{notificationSummary(n)}</p>
              </div>
            );

            return (
              <li
                key={n.id}
                className={cn(
                  "flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50",
                  unread && "bg-indigo-50/35",
                )}
              >
                {href ? (
                  <Link href={href} className="min-w-0 flex-1" onClick={() => void markOneRead()}>
                    {inner}
                  </Link>
                ) : (
                  <div className="min-w-0 flex-1" onClick={() => void markOneRead()}>
                    {inner}
                  </div>
                )}
                <button
                  type="button"
                  aria-label="删除通知"
                  title="删除通知"
                  onClick={async () => {
                    await deleteNotification(n.id);
                    setItems((prev) => prev.filter((x) => x.id !== n.id));
                    if (unread) setUnreadCount((c) => Math.max(0, c - 1));
                    bumpVersion();
                    toast.success("已删除通知");
                  }}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                >
                  <TrashIcon size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function MyProfile() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  if (!user) return null;
  return (
    <div className="qa-card p-5 sm:p-6">
      <h2 className="text-base font-semibold text-slate-900">个人资料</h2>
      <p className="mt-1 text-xs text-slate-500">邮箱与角色由管理员在后台维护，不可自助修改。</p>

      <form
        className="mt-5 space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          setPending(true);
          try {
            await updateMe({ displayName, bio });
            toast.success("资料已保存");
          } catch (err) {
            setError(errorMessage(err));
          } finally {
            setPending(false);
          }
        }}
      >
        <label className="block text-xs font-medium text-slate-600">
          显示名
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={80}
            required
            className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
          />
        </label>
        <label className="block text-xs font-medium text-slate-600">
          个人简介
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={500}
            rows={4}
            placeholder="介绍一下你的专业、年级或研究方向…"
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
          />
        </label>
        {error && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-11 items-center rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-50"
          >
            {pending ? "保存中…" : "保存资料"}
          </button>
          <Link
            href="/account/password"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <KeyIcon size={15} />
            修改密码
          </Link>
          <button
            type="button"
            className="ml-auto inline-flex h-11 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 text-sm font-medium text-rose-600 hover:bg-rose-50"
            onClick={async () => {
              await logout();
              router.push("/login");
            }}
          >
            <LogOutIcon size={15} />
            退出登录
          </button>
        </div>
      </form>
    </div>
  );
}
