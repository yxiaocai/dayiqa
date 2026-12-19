"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Notification } from "@/lib/types";
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/api";
import { RoleGuard } from "@/components/RoleGuard";
import { ListRowSkeleton } from "@/components/Skeleton";
import { BellIcon, CheckIcon, TrashIcon } from "@/components/Icons";
import { useNotifications } from "@/context/NotificationContext";
import { useToast } from "@/context/ToastContext";
import {
  cn,
  formatRelativeTime,
  NOTIFICATION_LABEL,
  notificationHref,
  notificationSummary,
} from "@/lib/utils";

export function NotificationsPage() {
  return (
    <RoleGuard roles={["student", "teacher", "admin"]} hint="登录后查看通知。">
      <List />
    </RoleGuard>
  );
}

function List() {
  const { unreadCount, setUnreadCount, version, bumpVersion } = useNotifications();
  const toast = useToast();
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void listNotifications(unreadOnly)
      .then((r) => {
        if (cancelled) return;
        setItems(r.data);
        if (typeof r.meta?.unreadCount === "number") {
          setUnreadCount(r.meta.unreadCount);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [unreadOnly, version, setUnreadCount]);

  return (
    <div className="mx-auto w-full max-w-3xl min-w-0 px-4 py-6 sm:px-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">消息通知</h1>
            {unreadCount > 0 && (
              <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                {unreadCount} 条未读
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">回答、追问、采纳与课程变更都会在此提醒。</p>
        </div>

        <button
          type="button"
          disabled={unreadCount === 0}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-indigo-600 shadow-2xs transition-colors hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-45"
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
          <CheckIcon size={15} />
          全部已读
        </button>
      </div>

      <div className="mt-4 inline-flex rounded-xl bg-slate-200/60 p-1 text-xs">
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setUnreadOnly(false);
          }}
          className={cn(
            "h-8 rounded-lg px-3.5 font-medium transition-colors",
            !unreadOnly ? "bg-white text-indigo-700 shadow-2xs" : "text-slate-600 hover:text-slate-900",
          )}
        >
          全部
        </button>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setUnreadOnly(true);
          }}
          className={cn(
            "h-8 rounded-lg px-3.5 font-medium transition-colors",
            unreadOnly ? "bg-white text-indigo-700 shadow-2xs" : "text-slate-600 hover:text-slate-900",
          )}
        >
          仅看未读
        </button>
      </div>

      <div className="mt-4">
        {loading ? (
          <ListRowSkeleton rows={4} />
        ) : items.length === 0 ? (
          <div className="qa-card flex flex-col items-center border-dashed px-6 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <BellIcon size={22} />
            </span>
            <p className="mt-3 text-sm text-slate-500">
              {unreadOnly ? "没有未读通知了。" : "暂无通知。"}
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {items.map((n) => {
              const href = notificationHref(n);
              const unread = !n.readAt;
              const markOneRead = async () => {
                if (!unread) return;
                await markNotificationRead(n.id);
                setItems((prev) =>
                  unreadOnly
                    ? prev.filter((x) => x.id !== n.id)
                    : prev.map((x) =>
                        x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x,
                      ),
                );
                setUnreadCount((c) => Math.max(0, c - 1));
                bumpVersion();
              };

              const content = (
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-600" />}
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                      {NOTIFICATION_LABEL[n.type] ?? n.type}
                    </span>
                    <span className="text-xs text-slate-400">
                      {formatRelativeTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 break-words text-sm font-medium text-slate-800">
                    {notificationSummary(n)}
                  </p>
                </div>
              );

              return (
                <li
                  key={n.id}
                  className={cn(
                    "qa-card flex items-start gap-3 p-4 transition-colors",
                    unread ? "border-indigo-200/80 bg-indigo-50/25" : "opacity-85",
                  )}
                >
                  {href ? (
                    <Link
                      href={href}
                      className="min-w-0 flex-1"
                      onClick={() => void markOneRead()}
                    >
                      {content}
                    </Link>
                  ) : (
                    <div className="min-w-0 flex-1" onClick={() => void markOneRead()}>
                      {content}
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
    </div>
  );
}
