"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { Answer, Notification, Question } from "@/lib/types";
import {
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
import { useAuth } from "@/context/AuthContext";
import { NOTIFICATION_LABEL, ROLE_LABEL, cn, formatRelativeTime, notificationHref, notificationSummary } from "@/lib/utils";

type Tab = "questions" | "answers" | "notifications" | "profile";

export function MePage() {
  return (
    <RoleGuard roles={["student", "teacher", "admin"]} hint="登录后查看个人中心。">
      <MeContent />
    </RoleGuard>
  );
}

function MeContent() {
  const search = useSearchParams();
  const router = useRouter();
  const initial = (search.get("tab") as Tab) || "questions";
  const [tab, setTab] = useState<Tab>(initial);
  const tabs: { id: Tab; label: string }[] = [
    { id: "questions", label: "我的提问" },
    { id: "answers", label: "我的回答" },
    { id: "notifications", label: "通知" },
    { id: "profile", label: "资料设置" },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <h1 className="text-2xl font-semibold text-slate-900">个人中心</h1>
      <div className="mt-5 flex gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              router.replace(`/me?tab=${t.id}`, { scroll: false });
            }}
            className={cn(
              "shrink-0 rounded-md px-3 py-1.5 text-sm font-medium",
              tab === t.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-600",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-5">
        {tab === "questions" && <MyQuestions />}
        {tab === "answers" && <MyAnswers />}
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
  if (loading) return <p className="text-sm text-slate-400">加载中…</p>;
  if (items.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        还没有提问。
        <Link href="/ask" className="ml-1 text-indigo-600 hover:underline">
          去提问
        </Link>
      </p>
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
  if (loading) return <p className="text-sm text-slate-400">加载中…</p>;
  if (items.length === 0) return <p className="text-sm text-slate-500">还没有回答。</p>;
  return (
    <div className="space-y-3">
      {items.map((a) => (
        <article key={a.id} className="rounded-xl border border-slate-200 bg-white p-4">
          <Link href={`/q/${a.questionId}`} className="font-medium text-slate-900 hover:text-indigo-700">
            {a.question?.title ?? "查看原问题"}
          </Link>
          <p className="mt-2 line-clamp-3 text-sm text-slate-600">{a.body.replace(/[#$*`]/g, "").slice(0, 140)}</p>
          <p className="mt-2 text-xs text-slate-400">
            {a.isAccepted ? "已采纳 · " : ""}
            {a.voteCount} 赞 · {formatRelativeTime(a.createdAt)}
          </p>
        </article>
      ))}
    </div>
  );
}

function MyNotifications() {
  const [items, setItems] = useState<Notification[]>([]);
  useEffect(() => {
    void listNotifications().then((res) => setItems(res.data));
  }, []);
  return (
    <div>
      <div className="mb-3 flex justify-end">
        <button
          type="button"
          className="text-xs text-indigo-600 hover:underline"
          onClick={async () => {
            await markAllNotificationsRead();
            setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
          }}
        >
          全部已读
        </button>
      </div>
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {items.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-400">暂无通知</li>}
        {items.map((n) => {
          const href = notificationHref(n);
          const inner = (
            <>
              <p className="text-xs font-medium text-indigo-700">{NOTIFICATION_LABEL[n.type] ?? n.type}</p>
              <p className="text-sm text-slate-800">{notificationSummary(n)}</p>
              <p className="mt-1 text-xs text-slate-400">{formatRelativeTime(n.createdAt)}</p>
            </>
          );
          return (
            <li key={n.id}>
              {href ? (
                <Link
                  href={href}
                  className={`block px-4 py-3 hover:bg-slate-50 ${n.readAt ? "" : "bg-indigo-50/40"}`}
                  onClick={() => {
                    if (!n.readAt) void markNotificationRead(n.id);
                  }}
                >
                  {inner}
                </Link>
              ) : (
                <div className={`px-4 py-3 ${n.readAt ? "" : "bg-indigo-50/40"}`}>{inner}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function MyProfile() {
  const { user, logout } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [saved, setSaved] = useState(false);
  const router = useRouter();

  if (!user) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center gap-3">
        <Avatar name={user.displayName} src={user.avatarUrl} size="lg" />
        <div>
          <p className="font-semibold text-slate-900">{user.displayName}</p>
          <p className="text-sm text-slate-500">
            {user.email} · {ROLE_LABEL[user.role]}
          </p>
        </div>
      </div>
      <form
        className="mt-5 space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          await updateMe({ displayName, bio });
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
        }}
      >
        <label className="block text-xs text-slate-600">
          显示名
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={80}
            className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
          />
        </label>
        <label className="block text-xs text-slate-600">
          简介
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={500}
            rows={4}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <p className="text-xs text-slate-400">邮箱与角色需由管理员在后台调整，不能在此修改。</p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="inline-flex h-11 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white">
            保存资料
          </button>
          {saved && <span className="text-sm text-emerald-600">已保存</span>}
          <Link href="/account/password" className="inline-flex h-11 items-center text-sm text-indigo-600">
            修改密码
          </Link>
          {user.role === "student" && (
            <Link href="/join" className="inline-flex h-11 items-center text-sm text-indigo-600">
              加入课程
            </Link>
          )}
          <button
            type="button"
            className="inline-flex h-11 items-center text-sm text-slate-500"
            onClick={async () => {
              await logout();
              router.push("/login");
            }}
          >
            退出登录
          </button>
        </div>
      </form>
    </div>
  );
}
