"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Notification } from "@/lib/types";
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/context/NotificationContext";
import { BellIcon, CheckIcon, TrashIcon } from "@/components/Icons";
import {
  NOTIFICATION_LABEL,
  cn,
  formatRelativeTime,
  notificationHref,
  notificationSummary,
} from "@/lib/utils";

export function NotificationBell() {
  const { user } = useAuth();
  const { unreadCount, setUnreadCount, version, bumpVersion } = useNotifications();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<{ userId: string; items: Notification[] }>({
    userId: "",
    items: [],
  });
  const mine = user && data.userId === user.id ? data : null;
  const items = mine?.items ?? [];
  const userId = user?.id;
  const setItems = (updater: (prev: Notification[]) => Notification[]) =>
    setData((d) => (d.userId === userId ? { ...d, items: updater(d.items) } : d));
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user || !open) return;
    let cancelled = false;
    void listNotifications()
      .then((res) => {
        if (cancelled) return;
        setData({ userId: user.id, items: res.data });
        const count = res.meta?.unreadCount ?? res.data.filter((n) => !n.readAt).length;
        setUnreadCount(count);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, open, version, setUnreadCount]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onClick);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        aria-label={unreadCount > 0 ? `通知（${unreadCount} 条未读）` : "通知"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen((v) => {
            const next = !v;
            if (next) setLoading(true);
            return next;
          });
        }}
        className={cn(
          "relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors",
          open
            ? "bg-indigo-50 text-indigo-700"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
        )}
      >
        <BellIcon size={19} />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="通知列表"
          className="fixed inset-x-3 top-[3.75rem] z-50 mx-auto max-w-sm overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xl ring-1 ring-slate-900/5 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 sm:max-w-[calc(100vw-1.5rem)]"
        >
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-900">通知</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                  {unreadCount} 未读
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={unreadCount === 0}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-indigo-600 transition-colors hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-40"
              onClick={async () => {
                await markAllNotificationsRead();
                setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
                setUnreadCount(0);
                bumpVersion();
              }}
            >
              <CheckIcon size={13} />
              全部已读
            </button>
          </div>

          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {loading && items.length === 0 && (
              <li className="px-4 py-8 text-center text-sm text-slate-400">加载通知中…</li>
            )}
            {!loading && items.length === 0 && (
              <li className="px-4 py-8 text-center text-sm text-slate-400">暂无通知</li>
            )}
            {items.slice(0, 12).map((n) => {
              const href = notificationHref(n);
              const summary = notificationSummary(n);
              const unread = !n.readAt;
              const inner = (
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {unread && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-600" />}
                    <span className="text-xs font-medium text-indigo-700">
                      {NOTIFICATION_LABEL[n.type] ?? n.type}
                    </span>
                    <span className="ml-auto shrink-0 text-[11px] text-slate-400">
                      {formatRelativeTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm leading-snug text-slate-800">{summary}</p>
                </div>
              );

              return (
                <li
                  key={n.id}
                  className={cn(
                    "group flex items-start gap-2 px-3.5 py-2.5 transition-colors hover:bg-slate-50",
                    unread && "bg-indigo-50/40",
                  )}
                >
                  {href ? (
                    <Link
                      href={href}
                      className="min-w-0 flex-1"
                      onClick={async () => {
                        if (unread) {
                          await markNotificationRead(n.id);
                          setItems((prev) =>
                            prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)),
                          );
                          setUnreadCount((c) => Math.max(0, c - 1));
                          bumpVersion();
                        }
                        setOpen(false);
                      }}
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div
                      className="min-w-0 flex-1"
                      onClick={async () => {
                        if (unread) {
                          await markNotificationRead(n.id);
                          setItems((prev) =>
                            prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)),
                          );
                          setUnreadCount((c) => Math.max(0, c - 1));
                          bumpVersion();
                        }
                      }}
                    >
                      {inner}
                    </div>
                  )}
                  <button
                    type="button"
                    aria-label="删除通知"
                    title="删除通知"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await deleteNotification(n.id);
                      setItems((prev) => prev.filter((x) => x.id !== n.id));
                      if (unread) setUnreadCount((c) => Math.max(0, c - 1));
                      bumpVersion();
                    }}
                    className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-rose-50 hover:text-rose-600 group-hover:text-slate-400"
                  >
                    <TrashIcon size={14} />
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="border-t border-slate-100 bg-slate-50/50 px-3 py-2 text-center">
            <Link
              href="/notifications"
              className="inline-flex min-h-8 items-center text-xs font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
              onClick={() => setOpen(false)}
            >
              查看全部通知 →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
