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
          "relative flex h-9 w-9 items-center justify-center rounded-md transition-colors",
          open ? "bg-slate-100 text-slate-900" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900",
        )}
      >
        <BellIcon size={19} />
        {unreadCount > 0 && (
          <span aria-hidden="true" className="absolute right-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="通知列表"
          // 移动端相对视口定位，限高在顶部栏与底部导航之间，避免超出屏幕或被裁切。
          className="fixed left-2 right-2 top-[calc(var(--header-height)+0.375rem)] z-50 mx-auto flex max-h-[calc(100dvh-var(--header-height)-var(--bottom-nav-height)-env(safe-area-inset-bottom)-1rem)] max-w-sm flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-white shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:max-h-[min(32rem,calc(100dvh-5rem))] sm:w-96"
        >
          <div className="flex shrink-0 items-center justify-between border-b border-[var(--divider)] px-4 py-2.5">
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-semibold text-slate-900">通知</span>
              {unreadCount > 0 && <span className="text-xs text-slate-500">{unreadCount} 条未读</span>}
            </div>
            <button
              type="button"
              disabled={unreadCount === 0}
              className="ui-btn ui-btn-ghost ui-btn-sm -mr-1.5 text-indigo-700"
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

          <ul className="min-h-0 flex-1 divide-y divide-[var(--divider)] overflow-y-auto overscroll-contain">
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
                    {unread && <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-600" />}
                    {unread && <span className="sr-only">未读：</span>}
                    <span className={cn("text-xs font-medium", unread ? "text-slate-900" : "text-slate-500")}>
                      {NOTIFICATION_LABEL[n.type] ?? n.type}
                    </span>
                    <span className="ml-auto shrink-0 text-[11px] text-slate-400">
                      {formatRelativeTime(n.createdAt)}
                    </span>
                  </div>
                  <p className={cn("mt-0.5 line-clamp-2 text-[13px] leading-snug", unread ? "text-slate-700" : "text-slate-500")}>{summary}</p>
                </div>
              );

              return (
                <li
                  key={n.id}
                  className={cn(
                    "group flex items-start gap-2 px-4 py-2.5 transition-colors hover:bg-slate-50",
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
                    className="-mr-1.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:text-slate-500 group-hover:text-slate-400"
                  >
                    <TrashIcon size={14} />
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="shrink-0 border-t border-[var(--divider)] px-3 py-1.5 text-center">
            <Link
              href="/notifications"
              className="inline-flex min-h-9 items-center rounded-md px-2 text-xs font-medium text-slate-600 hover:text-indigo-700"
              onClick={() => setOpen(false)}
            >
              查看全部通知
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
