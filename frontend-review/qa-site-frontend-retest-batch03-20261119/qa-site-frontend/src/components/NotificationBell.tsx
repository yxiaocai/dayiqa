"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Notification } from "@/lib/types";
import { listNotifications, markAllNotificationsRead, markNotificationRead } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { NOTIFICATION_LABEL, formatRelativeTime, notificationHref, notificationSummary } from "@/lib/utils";

export function NotificationBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ userId: string; items: Notification[]; unread: number }>({ userId: "", items: [], unread: 0 });
  // 只展示当前登录用户的通知（登出或换号后不显示上一个账号的数据，由 user 推导，不在 effect 里重置）
  const mine = user && data.userId === user.id ? data : null;
  const items = mine?.items ?? [];
  const unread = mine?.unread ?? 0;
  const userId = user?.id;
  const setItems = (updater: (prev: Notification[]) => Notification[]) =>
    setData((d) => (d.userId === userId ? { ...d, items: updater(d.items) } : d));
  const setUnread = (next: number | ((prev: number) => number)) =>
    setData((d) => (d.userId === userId ? { ...d, unread: typeof next === "function" ? next(d.unread) : next } : d));
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void listNotifications().then((res) => {
      if (cancelled) return;
      setData({
        userId: user.id,
        items: res.data,
        unread: res.meta?.unreadCount ?? res.data.filter((n) => !n.readAt).length,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [user, open]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, []);

  if (!user) return null;

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        aria-label="通知"
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
      >
        <BellIcon />
        {unread > 0 && (
          <span className="absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <span className="text-sm font-semibold text-slate-800">通知</span>
            <button
              type="button"
              className="text-xs text-indigo-600 hover:underline"
              onClick={async () => {
                await markAllNotificationsRead();
                setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
                setUnread(0);
              }}
            >
              全部已读
            </button>
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-400">暂无通知</li>}
            {items.map((n) => {
              const href = notificationHref(n);
              const summary = notificationSummary(n);
              const inner = (
                <>
                  <p className="text-xs font-medium text-indigo-700">{NOTIFICATION_LABEL[n.type] ?? n.type}</p>
                  <p className="mt-0.5 truncate text-sm text-slate-800">{summary}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{formatRelativeTime(n.createdAt)}</p>
                </>
              );
              return (
                <li key={n.id}>
                  {href ? (
                    <Link
                      href={href}
                      className={`block px-3 py-2 hover:bg-slate-50 ${n.readAt ? "" : "bg-indigo-50/50"}`}
                      onClick={async () => {
                        if (!n.readAt) {
                          await markNotificationRead(n.id);
                          setUnread((c) => Math.max(0, c - 1));
                        }
                        setOpen(false);
                      }}
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div className={`px-3 py-2 ${n.readAt ? "" : "bg-indigo-50/50"}`}>{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="border-t border-slate-100 px-3 py-2 text-center">
            <Link href="/me?tab=notifications" className="text-xs text-indigo-600 hover:underline" onClick={() => setOpen(false)}>
              查看全部
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0a3 3 0 1 1-6 0m6 0H9" />
    </svg>
  );
}
